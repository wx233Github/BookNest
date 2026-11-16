/**
 * 全局 toast 的队列与时长策略（纯函数，便于单测）。
 *
 * 规则：
 * - 成功提示自动消失（默认 3 秒），失败/信息常驻，需手动关闭；
 * - 最多同时展示 {@link TOAST_MAX_VISIBLE} 条，新的在上，超出丢最旧；
 * - 同一 dedupeKey 的提示合并为一条并累加计数，避免重复刷屏。
 */

export type ToastTone = 'success' | 'error' | 'info';

export type ToastAction = {
  label: string;
  onClick: () => void;
};

export type ToastInput = {
  title: string;
  description?: string;
  tone?: ToastTone;
  /** 显式指定停留时长；0 表示常驻。省略时按 {@link resolveToastDurationMs} 的默认值。 */
  durationMs?: number;
  /** 合并键，默认取 title。 */
  dedupeKey?: string;
  action?: ToastAction;
};

export type ToastEntry = ToastInput & {
  id: string;
  tone: ToastTone;
  dedupeKey: string;
  count: number;
};

export const TOAST_MAX_VISIBLE = 3;
export const TOAST_SUCCESS_DURATION_MS = 3000;

/** 成功提示 3 秒后自动消失；失败与信息常驻，等用户处理。 */
export const resolveToastDurationMs = (entry: Pick<ToastEntry, 'tone' | 'durationMs'>) => {
  if (typeof entry.durationMs === 'number') return entry.durationMs;
  return entry.tone === 'success' ? TOAST_SUCCESS_DURATION_MS : 0;
};

export const createToastEntry = (input: ToastInput, id: string): ToastEntry => {
  const tone = input.tone ?? 'info';
  return {
    ...input,
    id,
    tone,
    dedupeKey: input.dedupeKey ?? input.title,
    count: 1,
  };
};

/**
 * 把新提示并入队列：同 dedupeKey 的已存在条目合并计数并置顶，否则插入队首。
 * @returns 新队列（长度不超过 {@link TOAST_MAX_VISIBLE}）
 */
export const enqueueToast = (queue: ToastEntry[], entry: ToastEntry): ToastEntry[] => {
  const existingIndex = queue.findIndex((item) => item.dedupeKey === entry.dedupeKey);
  if (existingIndex === -1) {
    return [entry, ...queue].slice(0, TOAST_MAX_VISIBLE);
  }

  const existing = queue[existingIndex];
  const merged: ToastEntry = {
    ...existing,
    ...entry,
    id: existing.id,
    count: existing.count + 1,
    action: entry.action ?? existing.action,
  };
  const rest = queue.filter((_, index) => index !== existingIndex);
  return [merged, ...rest].slice(0, TOAST_MAX_VISIBLE);
};

/** 填充 `{name}` 形式的占位符；缺失的占位符原样保留，便于发现文案缺口。 */
export const formatToastText = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
