import type { SyncDirectionChanges } from '@/core/types/sync';

export type ExtensionLogLevel = 'info' | 'warning' | 'error';

/** 同步类日志的结构化描述：message 给系统日志页看，meta 给同步中心的时间线看 */
export type ExtensionLogMeta = {
  action: 'push' | 'pull' | 'merge';
  /** 写到云端的改动构成 */
  uploaded?: SyncDirectionChanges;
  /** 落到本地的改动构成 */
  downloaded?: SyncDirectionChanges;
  count?: number;
};

export type ExtensionLogEntry = {
  id: string;
  at: string;
  message: string;
  level: ExtensionLogLevel;
  meta?: ExtensionLogMeta;
};

/**
 * 把 catch 到的 unknown 变成一句能读的原因。
 *
 * 直接把 unknown 插进模板里，抛出的若不是 Error（字符串、普通对象、undefined）
 * 就会印成 `[object Object]` 或 `undefined`，翻日志时完全看不出失败原因。
 */
export const describeError = (error: unknown): string => {
  if (error instanceof Error) return error.message || error.name || '未知错误';
  if (typeof error === 'string') return error || '未知错误';
  if (typeof error === 'number' || typeof error === 'boolean') return String(error);
  if (error && typeof error === 'object') {
    // 只取 message：任意对象可能带 password / apiKey / Authorization，
    // 整对象 stringify 会把凭据写进日志。Error 已在上面处理，这里只兜底普通对象。
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message) return message;
  }
  return '未知错误';
};

export const LOG_RETENTION_DAYS = 14;
export const MAX_LOG_COUNT = 100;

const LOG_RETENTION_MS = LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000;

const toTimestamp = (value: string) => {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
};

/**
 * 把重复的日志 id 改成唯一值（`原 id~序号`）。
 *
 * 旧实现用内存计数器生成 id（`log-100`、`log-101`…），扩展上下文重启后计数器归零，
 * 新日志会与已存日志撞号。撞号的 id 会作为 React 列表 key 重复出现，
 * 导致列表切换时残留旧节点、界面出现重复行。读取与写入时统一在此处修正。
 */
export const dedupeLogIds = (logs: ExtensionLogEntry[]): ExtensionLogEntry[] => {
  const seen = new Map<string, number>();

  return logs.map((log) => {
    const count = seen.get(log.id) ?? 0;
    seen.set(log.id, count + 1);
    return count === 0 ? log : { ...log, id: `${log.id}~${count}` };
  });
};

export const pruneLogs = (logs: ExtensionLogEntry[], now = Date.now()): ExtensionLogEntry[] => {
  const cutoff = now - LOG_RETENTION_MS;

  const kept = logs
    .filter((log) => {
      const timestamp = toTimestamp(log.at);
      return timestamp !== null && timestamp >= cutoff;
    })
    .sort((a, b) => (toTimestamp(b.at) ?? 0) - (toTimestamp(a.at) ?? 0))
    .slice(0, MAX_LOG_COUNT);

  return dedupeLogIds(kept);
};

export const appendLogEntry = (logs: ExtensionLogEntry[], entry: ExtensionLogEntry, now = Date.now()): ExtensionLogEntry[] => {
  return pruneLogs([entry, ...logs], now);
};
