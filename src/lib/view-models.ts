import type { ComponentType } from 'react';
import {
  type OptionsActionSchema,
  type OptionsFormRowSchema,
  type OptionsFormSection,
  logLevelLabels,
  optionsSectionSchemas,
  optionsFeedbackText,
  optionsAiFormSchema,
  optionsCloudFormSchema,
  optionsBackupMeta,
  optionsLogsMeta,
  popupQuickActions,
  reviewLayoutMeta,
  reviewStageCardMeta,
  reviewWorkflowSteps,
  reviewStageOrder,
  reviewWorkflowSummaryMeta,
  syncStatusMeta,
} from '@/lib/app-config';
import { getActiveAiProvider, switchAiProvider, updateAiProfile } from '@/lib/ai-settings';
import type { DashboardData, SettingsData } from '@/lib/dashboard-types';
import { formatClock, formatClockSeconds, formatDayStamp, formatRelative } from '@/lib/utils';
import { formatToastText } from '@/lib/toast-queue';
import { defaultSettings } from '@/lib/dashboard-defaults';

export const getLastSavedSettingsBaseline = ({
  persisted,
  lastSavedDraft,
}: {
  persisted: SettingsData;
  lastSavedDraft?: SettingsData | null;
}) => lastSavedDraft ?? persisted;

// 与默认值深合并：旧版本存下的 settings 缺少后来新增的字段时，
// 直接比较会让 draft（含默认值）与 persisted（缺键）永远不相等，保存按钮一直显示可保存。
const withDefaultSettings = (settings: SettingsData): SettingsData => ({
  ...defaultSettings,
  ...settings,
  general: { ...defaultSettings.general, ...settings.general },
  webdav: { ...defaultSettings.webdav, ...settings.webdav },
  ai: { ...defaultSettings.ai, ...settings.ai },
});

const normalizeSettingsForDirtyCheck = (settings: SettingsData, options?: { isAndroid?: boolean }) => {
  const merged = withDefaultSettings(settings);
  if (!options?.isAndroid) {
    return merged;
  }

  return {
    ...merged,
    ai: {
      ...merged.ai,
      enableInbox: merged.ai.enableInbox ?? true,
    },
  };
};

export const shouldHydrateAndroidInboxDefault = ({
  isAndroid,
  persistedEnableInbox,
  draftEnableInbox,
}: {
  isAndroid: boolean;
  persistedEnableInbox: SettingsData['ai']['enableInbox'];
  draftEnableInbox: SettingsData['ai']['enableInbox'];
}) => isAndroid && persistedEnableInbox === undefined && draftEnableInbox === undefined;

export const getSettingsDirtyState = (
  draft: SettingsData,
  persisted: SettingsData,
  options?: { isAndroid?: boolean }
) => {
  const normalizedDraft = normalizeSettingsForDirtyCheck(draft, options);
  const normalizedPersisted = normalizeSettingsForDirtyCheck(persisted, options);
  return JSON.stringify(normalizedDraft) !== JSON.stringify(normalizedPersisted);
};

export const resolveNextSaveState = ({
  previousSaveState,
  isDirty,
}: {
  previousSaveState: 'idle' | 'saving' | 'saved' | 'saved_partial' | 'error';
  isDirty: boolean;
}) => {
  if (isDirty && previousSaveState !== 'saving') {
    return 'idle' as const;
  }

  return previousSaveState;
};

export const isWebdavConfigurationComplete = (settings?: SettingsData) => {
  if (!settings?.webdav?.enabled || !settings.webdav.baseUrl || !settings.webdav.password) {
    return false;
  }

  if (settings.webdav.authType === 'bearer') {
    return true;
  }

  return Boolean(settings.webdav.username);
};

const getOptionsSaveFeedback = ({
  saveState,
  isDirty,
  variant = 'default',
}: {
  saveState: 'idle' | 'saving' | 'saved' | 'saved_partial' | 'error';
  isDirty: boolean;
  variant?: 'default' | 'ai';
}) => {
  if (saveState === 'saving') return optionsFeedbackText.saveState.saving;
  if (saveState === 'saved') return optionsFeedbackText.saveState.saved;
  if (saveState === 'saved_partial') return optionsFeedbackText.saveState.savedPartial;
  if (saveState === 'error') return optionsFeedbackText.saveState.error;
  if (isDirty) return optionsFeedbackText.saveState.dirty;
  return variant === 'ai' ? optionsFeedbackText.saveState.aiReady : optionsFeedbackText.saveState.synced;
};

/** 命中关键词后切开的一段文字：hit 为真的片段在界面上高亮 */
export type LogTextSegment = { text: string; hit: boolean };

export type OptionsLogPresentation = {
  id: string;
  level: DashboardData['logs'][number]['level'];
  timestamp: string;
  /** 列表里显示的那一行：首行全文，或关键词附近的一段窗口 */
  title: string;
  /** 展开后显示的剩余内容：首行已在列表里显示过就不再重复 */
  detail: string;
  /** 按命中关键词切开的 title，界面按它渲染高亮 */
  segments: LogTextSegment[];
  rawMessage: string;
  /** 固定「时:分:秒」，日期由分组头给出 */
  absoluteTime: string;
  levelLabel: string;
};

/** 按天分组后的一组日志 */
export type LogDayGroup = {
  /** 本地日期 YYYY-MM-DD，用作 React key */
  key: string;
  /** 今天 · 12-04 / 昨天 · 12-03 / 12-02 / 2025-12-31 */
  label: string;
  errorCount: number;
  warningCount: number;
  items: OptionsLogPresentation[];
};

const truncateText = (value: string, limit: number) => (value.length > limit ? `${value.slice(0, limit - 1).trimEnd()}…` : value);

/** 列表行的显示宽度上限（字符数），超出省略 */
const LOG_TITLE_LIMIT = 60;
/** 关键词只在首行之外命中时，显示命中位置前后这么多字符 */
const LOG_SNIPPET_PAD = 18;

/**
 * 取列表行显示的文字。
 *
 * 原文首行直接显示（不再按冒号截断——截断后「同步完成：新增 12」只剩「同步完成」，
 * 搜索「新增」时命中词整条不可见）。关键词不在可见范围内时，改成命中处附近的窗口，
 * 保证搜索出来的每一行都能看到自己为什么命中。
 */
const getLogDisplayText = (message: string, keyword: string) => {
  const firstLine = message.split('\n').map((line) => line.trim()).find(Boolean) ?? message.replace(/\s+/g, ' ').trim();
  const kw = keyword.trim();
  if (!kw) return truncateText(firstLine, LOG_TITLE_LIMIT);

  const hitAt = firstLine.toLowerCase().indexOf(kw.toLowerCase());
  if (hitAt >= 0 && hitAt < LOG_TITLE_LIMIT) return truncateText(firstLine, LOG_TITLE_LIMIT);

  // 首行没命中：在整条消息里找，取命中处前后一段
  const wholeHitAt = message.toLowerCase().indexOf(kw.toLowerCase());
  if (wholeHitAt < 0) return truncateText(firstLine, LOG_TITLE_LIMIT);

  const start = Math.max(0, wholeHitAt - LOG_SNIPPET_PAD);
  const snippet = message.slice(start, start + LOG_TITLE_LIMIT).replace(/\s+/g, ' ').trim();
  return `${start > 0 ? '…' : ''}${snippet}${start + LOG_TITLE_LIMIT < message.length ? '…' : ''}`;
};

/** 把文字按关键词切段，供界面渲染 <mark>；关键词为空时整段返回 */
const splitByKeyword = (text: string, keyword: string): LogTextSegment[] => {
  const kw = keyword.trim();
  if (!kw) return [{ text, hit: false }];

  const segments: LogTextSegment[] = [];
  const lower = text.toLowerCase();
  const needle = kw.toLowerCase();
  let cursor = 0;
  let at = lower.indexOf(needle);
  while (at >= 0) {
    if (at > cursor) segments.push({ text: text.slice(cursor, at), hit: false });
    segments.push({ text: text.slice(at, at + kw.length), hit: true });
    cursor = at + kw.length;
    at = lower.indexOf(needle, cursor);
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), hit: false });
  return segments;
};

/** 展开区的内容：列表里已显示的那一行不再重复 */
const getLogDetail = (message: string, title: string) => {
  const trimmedMessage = message.trimStart();
  if (!trimmedMessage.startsWith(title)) return trimmedMessage;
  return trimmedMessage.slice(title.length).trimStart();
};

export const getOptionsLogPresentation = (
  log: DashboardData['logs'][number],
  keyword = ''
): OptionsLogPresentation => {
  const title = getLogDisplayText(log.message, keyword);
  return {
    id: log.id,
    level: log.level,
    timestamp: log.at,
    title,
    detail: getLogDetail(log.message, title),
    segments: splitByKeyword(title, keyword),
    rawMessage: log.message,
    absoluteTime: formatClockSeconds(log.at),
    levelLabel: logLevelLabels[log.level],
  };
};

/** 本地日期键：用年月日直接拼，避免 toISOString 的时区偏移把夜里 00:20 的日志算到前一天 */
const toDayKey = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'invalid';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const getLogDayLabel = (value: string, now: number) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '未知日期';
  const nowDate = new Date(now);
  const startOfDay = (input: Date) => new Date(input.getFullYear(), input.getMonth(), input.getDate()).getTime();
  const dayDiff = Math.round((startOfDay(nowDate) - startOfDay(date)) / 86400000);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const dateLabel = `${month}-${day}`;

  if (dayDiff === 0) return formatToastText(optionsLogsMeta.dayGroupTodayTemplate, { date: dateLabel });
  if (dayDiff === 1) return formatToastText(optionsLogsMeta.dayGroupYesterdayTemplate, { date: dateLabel });
  // 跨年的日期补全年，否则「12-31」看着像今年
  if (date.getFullYear() !== nowDate.getFullYear()) return `${date.getFullYear()}-${dateLabel}`;
  return dateLabel;
};

/**
 * 按天把日志切成组：日期只在组头出现一次，行内只留时分。
 * 列表本身按时间倒序，所以分组顺序跟着首次出现的顺序走。
 */
export const getLogDayGroups = (items: OptionsLogPresentation[], now: number = Date.now()): LogDayGroup[] => {
  const groups: LogDayGroup[] = [];
  const index = new Map<string, LogDayGroup>();

  items.forEach((item) => {
    const key = toDayKey(item.timestamp);
    let group = index.get(key);
    if (!group) {
      group = { key, label: getLogDayLabel(item.timestamp, now), errorCount: 0, warningCount: 0, items: [] };
      index.set(key, group);
      groups.push(group);
    }
    group.items.push(item);
    if (item.level === 'error') group.errorCount += 1;
    if (item.level === 'warning') group.warningCount += 1;
  });

  return groups;
};

/**
 * 列表上方那一行的内容：没筛选时给全量概览，筛选后给条件与命中数。
 * 计数只在这里出现一次，底部只留保留期与上限，不再出现第二套数字。
 */
export const getLogSummaryLine = ({
  overview,
  filteredCount,
  hasFilters,
}: {
  overview: { totalCount: number; errorCount: number; warningCount: number };
  filteredCount: number;
  hasFilters: boolean;
}): { text: string; action: { label: string; kind: 'toggleError' | 'resetFilters' } | null } | null => {
  if (overview.totalCount === 0) return null;

  if (hasFilters) {
    // 一条都没命中时摘要行不出现：空态自己会说「未命中」，两处重复只是噪音
    if (filteredCount === 0) return null;
    return {
      text: formatToastText(optionsLogsMeta.filteredSummaryTemplate, { count: filteredCount }),
      action: { label: optionsLogsMeta.clearFilterLabel, kind: 'resetFilters' },
    };
  }

  const parts = [
    formatToastText(optionsLogsMeta.groupErrorCountTemplate, { count: overview.errorCount }),
    formatToastText(optionsLogsMeta.groupWarningCountTemplate, { count: overview.warningCount }),
    formatToastText(optionsLogsMeta.totalCountTemplate, { count: overview.totalCount }),
  ];

  return {
    text: parts.join(' · '),
    // 一条错误都没有时，「只看错误」点了也是空列表，没意义
    action: overview.errorCount > 0 ? { label: optionsLogsMeta.onlyErrorsLabel, kind: 'toggleError' } : null,
  };
};

export const getOptionsLogsOverview = (logs: DashboardData['logs']) => {
  const errorCount = logs.filter((log) => log.level === 'error').length;
  const warningCount = logs.filter((log) => log.level === 'warning').length;

  return {
    totalCount: logs.length,
    errorCount,
    warningCount,
  };
};

export const filterOptionsLogs = ({
  logs,
  level,
  keyword,
}: {
  logs: DashboardData['logs'];
  level: 'all' | 'info' | 'warning' | 'error';
  keyword: string;
}) => {
  const kw = keyword.trim().toLowerCase();
  return logs.filter((log) => {
    const matchesLevel = level === 'all' || log.level === level;
    if (!matchesLevel) return false;
    return !kw || log.message.toLowerCase().includes(kw);
  });
};

export const getOptionsLogsEmptyMessage = ({
  keyword,
  level,
}: {
  keyword: string;
  level: 'all' | 'info' | 'warning' | 'error';
}) => (keyword.trim() || level !== 'all' ? optionsLogsMeta.noResultsMessage : optionsLogsMeta.noLogsMessage);

/** popup 主体两套布局的形态标识 */
export type PopupLayoutKind = 'ring' | 'queue';

export type PopupSyncMode =
  | 'in_sync'
  | 'local_ahead'
  | 'remote_ahead'
  | 'conflict'
  | 'remote_missing'
  | 'not_configured'
  | 'remote_error';

export type PopupTone = 'ok' | 'warn' | 'info' | 'danger' | 'muted';

export interface PopupSyncPresentation {
  mode: PopupSyncMode;
  tone: PopupTone;
  /** 大标题，如「同步正常」「本地有更新待上传」 */
  title: string;
  /** 队列卡用的一句话，如「16 项待上传」 */
  queueLabel: string;
  /** 待处理项的计量单位，如「项待上传」「个文件夹待下载」；环心与队列卡共用同一措辞 */
  pendingUnit: string;
  /** 状态徽标文案，如「已同步」「待上传」 */
  pill: string;
  metaLocal: number;
  metaRemote: number | null;
  /** 环/条的填充百分比（已同步程度） */
  percent: number;
  /** 待处理项数（只用于「N 项」措辞，不渲染「差额」字样） */
  pending: number;
  action: 'none' | 'push' | 'pull' | 'merge' | 'retry' | 'configure';
  actionLabel: string;
  /** 错误/未配置时环用虚线表达 */
  dashed: boolean;
  lastSyncedAt: string | null;
}

/**
 * popup 两套布局（环盘 ring / 同步概览 queue）共用的状态展示模型。
 * 只输出「待处理项数」与「两端条数」，不输出「差额」字样。
 */
export const getPopupSyncPresentation = (data: DashboardData): PopupSyncPresentation => {
  const status = data.compare.status;
  const local = data.snapshot.counts.bookmarks;
  // 与同步中心主卡同一份数字（见 getCompareBookmarkCounts）：仅在有可比对结果的状态下用同源推导，
  // 避免 popup 与设置页显示不一致（同一份数据一个 145、一个 150）。
  const hasCompare = status === 'in_sync' || status === 'local_ahead' || status === 'remote_ahead' || status === 'conflict';
  const remote = hasCompare
    ? getCompareBookmarkCounts(data.compare, local).remote
    : (data.compare.remoteManifest?.bookmarkCount ?? data.compare.remoteBookmarkCount ?? null);
  // 待处理项按「差异条目」计，而不是两端条数差：文件夹差异、或两边各改一条（条数相同）时，
  // 计数差会算出 0，界面就会冒出「0 项待上传」这种自相矛盾的说法。同步中心也是同一口径。
  const bookmarkDiffs = data.compare.differences.filter((diff) => diff.bookmark.type !== 'folder').length;
  const folderDiffs = data.compare.differences.length - bookmarkDiffs;
  const diffCount = bookmarkDiffs > 0 ? bookmarkDiffs : folderDiffs;
  const diffUnit = bookmarkDiffs > 0 ? '项' : '个文件夹';
  // 引擎已按「哪一侧改动（side）」判定方向；这里优先用 side，只有旧缓存数据没有 side 时
  // 才退回按类型推断（typed fallback），避免「本地已删除 / 本地修改」被误说成「待下载」。
  const leafDiffs = data.compare.differences.filter((diff) => diff.bookmark.type !== 'folder');
  const hasSideInfo = leafDiffs.some((diff) => diff.side !== undefined);
  const leafWith = (pred: (diff: DashboardData['compare']['differences'][number]) => boolean) =>
    leafDiffs.filter(pred).length;
  const hasLocalChange = hasSideInfo
    ? leafDiffs.some((diff) => diff.side === 'local' || diff.side === 'both')
    : leafWith((d) => d.type === 'added' || d.type === 'modified' || (d.type === 'deleted' && d.deletedLocally === true)) > 0;
  const hasRemoteChange = hasSideInfo
    ? leafDiffs.some((diff) => diff.side === 'remote' || diff.side === 'both')
    : leafWith((d) => d.type === 'modified' || (d.type === 'deleted' && d.deletedLocally !== true)) > 0;
  const effectiveStatus: DashboardData['compare']['status'] = bookmarkDiffs === 0
    ? status
    : hasLocalChange && hasRemoteChange
      ? 'conflict'
      : hasLocalChange
        ? 'local_ahead'
        : hasRemoteChange
          ? 'remote_ahead'
          : status;
  const max = remote !== null ? Math.max(local, remote) : local;
  const countsPercent = max > 0
    ? Math.min(100, Math.max(0, Math.round((Math.min(local, remote ?? local) / max) * 100)))
    : status === 'in_sync' ? 100 : 0;
  // 还有差异就最多画到 99%：满环的语义是「没有待处理项」，否则会和按钮上的「N 项待下载」打架
  const percent = data.compare.differences.length > 0 ? Math.min(99, countsPercent) : countsPercent;
  const base = { metaLocal: local, metaRemote: remote, lastSyncedAt: data.syncState.lastSyncedAt };
  // 状态→大标题复用同步中心那一份，避免同一个状态在两处各写一句、改文案时漏改
  const { headline } = getSyncCenterPresentation({
    status: effectiveStatus,
    hasDifferences: data.compare.differences.length > 0,
    localBookmarkCount: local,
    remoteBookmarkCount: remote ?? undefined,
  });

  switch (effectiveStatus) {
    case 'in_sync':
      return { ...base, mode: 'in_sync', tone: 'ok', title: headline, queueLabel: headline, pendingUnit: '', pending: 0, pill: '已同步', percent: 100, action: 'none', actionLabel: '', dashed: false };
    case 'local_ahead':
      return { ...base, mode: 'local_ahead', tone: 'warn', title: '本地有更新待上传', queueLabel: `${diffCount} ${diffUnit}待上传`, pendingUnit: `${diffUnit}待上传`, pending: diffCount, pill: '待上传', percent, action: 'push', actionLabel: '同步 · 上传', dashed: false };
    case 'remote_ahead':
      return { ...base, mode: 'remote_ahead', tone: 'info', title: '云端有更新待下载', queueLabel: `${diffCount} ${diffUnit}待下载`, pendingUnit: `${diffUnit}待下载`, pending: diffCount, pill: '待下载', percent, action: 'pull', actionLabel: '同步 · 下载', dashed: false };
    case 'conflict':
      return { ...base, mode: 'conflict', tone: 'danger', title: '两侧均有改动', queueLabel: `${diffCount} ${diffUnit}待处理`, pendingUnit: `${diffUnit}待处理`, pending: diffCount, pill: '冲突', percent, action: 'merge', actionLabel: '合并冲突', dashed: false };
    case 'remote_missing':
      return { ...base, mode: 'remote_missing', tone: 'warn', title: headline, queueLabel: `${local} 项待上传`, pendingUnit: '项待上传', pending: local, pill: '待上传', percent: 0, action: 'push', actionLabel: '上传到云端', dashed: false };
    case 'not_configured':
      return { ...base, mode: 'not_configured', tone: 'muted', title: headline, queueLabel: '尚未配置', pendingUnit: '', pending: local, pill: '未配置', percent: 0, action: 'configure', actionLabel: '前往云端同步设置', dashed: true };
    case 'remote_error':
    default:
      return { ...base, mode: 'remote_error', tone: 'danger', title: headline, queueLabel: headline, pendingUnit: '', pending: 0, pill: '错误', percent: 0, action: 'retry', actionLabel: '重试连接', dashed: true };
  }
};

/** 同步中心的布局形态，决定数字区、操作区与提示的展示方式 */
export type SyncCenterLayout =
  | 'remote_missing'
  | 'not_configured'
  | 'connection_error'
  | 'differences'
  | 'in_sync';

export interface SyncCenterPresentation {
  layout: SyncCenterLayout;
  headline: string;
  /** 本地与云端数字一致时合并成一行展示，避免并排两个相同数字 */
  countsAligned: boolean;
  /** 两卡形态下云端数字的展示文案 */
  cloudValueText: string;
  /** 未配置时在操作区上方显示「前往云端同步设置」引导 */
  showConfigureHint: boolean;
  /** 「更多同步操作」下方的提示文案，null 表示不显示（避免与上方引导重复） */
  cloudActionHintText: string | null;
}

/**
 * 由比对结果推导「本地 / 云端」两个纯书签数字，供同步中心主卡与 popup「同步概览」共用，
 * 保证两个界面永远显示同一份数字、且数字差 == 纯书签差异净额。
 *
 * 不直接用 compare.remoteBookmarkCount / remoteManifest.bookmarkCount：这两个字段可能来自
 * 旧口径缓存（含文件夹）或与差异条目不同源，导致「150 vs 143 差 7」却只有「2 项差异」。
 * 云端 = 本地实时纯书签数 − 本地独有 + 云端独有（纯书签）。
 */
export const getCompareBookmarkCounts = (
  compare: DashboardData['compare'],
  localBookmarkCount: number
): { local: number; remote: number } => {
  const bookmarkCountOf = (type: 'added' | 'deleted') =>
    compare.differences.filter((diff) => diff.type === type && diff.bookmark.type !== 'folder').length;
  const added = bookmarkCountOf('added');
  const deleted = bookmarkCountOf('deleted');
  return { local: localBookmarkCount, remote: Math.max(0, localBookmarkCount - added + deleted) };
};

/**
 * 把同步状态映射为同步中心的展示文案与布局形态。
 * 关键：remote_error（已配置但读不到云端）必须与 not_configured 分开，
 * 否则会误把「连接异常」当成「尚未配置」而给出错误的处置指引。
 */
export const getSyncCenterPresentation = ({
  status,
  hasDifferences,
  localBookmarkCount,
  remoteBookmarkCount,
}: {
  status: DashboardData['compare']['status'];
  hasDifferences: boolean;
  localBookmarkCount: number;
  remoteBookmarkCount?: number;
}): SyncCenterPresentation => {
  const layout: SyncCenterLayout =
    status === 'remote_missing'
      ? 'remote_missing'
      : status === 'not_configured'
        ? 'not_configured'
        : status === 'remote_error'
          ? 'connection_error'
          : hasDifferences
            ? 'differences'
            : 'in_sync';

  const countsAligned =
    layout === 'in_sync' && remoteBookmarkCount !== undefined && remoteBookmarkCount === localBookmarkCount;

  const copyByLayout: Record<SyncCenterLayout, { headline: string }> = {
    remote_missing: { headline: '尚未上传到云端' },
    not_configured: { headline: '尚未配置云同步' },
    connection_error: { headline: syncStatusMeta.remote_error.label },
    differences: { headline: '同步需要处理' },
    in_sync: { headline: '同步正常' },
  };

  const cloudValueText =
    layout === 'connection_error'
      ? '读取失败'
      : remoteBookmarkCount !== undefined
        ? String(remoteBookmarkCount)
        : layout === 'not_configured'
          ? '未配置'
          : '未上传';

  const cloudActionHintText =
    layout === 'not_configured'
      ? null
      : layout === 'connection_error'
        ? '云端连接异常，请检查「云端同步设置」中的 WebDAV 连接后重试。'
        : '「上传到云端」会用本地覆盖云端，点击后需二次确认。';

  return {
    layout,
    ...copyByLayout[layout],
    countsAligned,
    cloudValueText,
    showConfigureHint: layout === 'not_configured',
    cloudActionHintText,
  };
};

/** popup 四宫格里的一格：由 {@link getPopupQuickActions} 产出，布局层只负责渲染 */
export interface PopupQuickActionItem {
  label: string;
  icon: ComponentType<{ className?: string }>;
  action: 'syncPush' | 'syncPull' | 'refresh' | 'createBackup';
  /** 接收触发按钮作为锚点，需要二次确认的动作贴着按钮弹窗 */
  onClick: (anchor?: HTMLElement) => void;
  disabled: boolean;
  loading: boolean;
  /** 「检查同步」的四态反馈：checking 转圈，success/error 出结果图标 */
  status?: 'idle' | 'checking' | 'success' | 'error';
  title?: string;
}

export const getPopupQuickActions = (
  handlers: {
    // 都接收触发按钮作为可选锚点，便于需要二次确认的动作（如上传）贴着按钮弹窗
    onSyncPush: (anchor?: HTMLElement) => void;
    onSyncPull: (anchor?: HTMLElement) => void;
    onRefresh: (anchor?: HTMLElement) => void;
    onCreateBackup: (anchor?: HTMLElement) => void;
  },
  settings?: SettingsData,
  loadingKey?: string | null,
  compareStatus?: DashboardData['compare']['status'],
  /** 「检查同步」的四态反馈（由 useSyncCheckFeedback 提供）：checking 才转圈、success/error 出结果图标 */
  refreshState?: 'idle' | 'checking' | 'success' | 'error'
): PopupQuickActionItem[] => {
  const isCloudEnabled = isWebdavConfigurationComplete(settings);
  const syncActionsAvailable = isCloudEnabled && compareStatus !== 'remote_error';
  const syncDisabledTitle = !isCloudEnabled
    ? '请先完成 WebDAV 配置后再使用同步与备份功能'
    : '当前云端连接异常，请先修复 WebDAV 连接后再执行此操作';
  const refreshDisabledTitle = !isCloudEnabled
    ? '请先完成 WebDAV 配置后再检查同步状态'
    : undefined;
  
  return popupQuickActions
    .map((item) => {
      const actionKey = item.action === 'syncPush' ? 'syncPush' 
        : item.action === 'syncPull' ? 'syncPull'
        : item.action === 'refresh' ? 'refresh'
        : 'createBackup';
      const requiresHealthySync = item.action === 'syncPush' || item.action === 'syncPull' || item.action === 'createBackup';
      const requiresConfiguredCloud = item.action === 'refresh';
      const blockedByCloud = (requiresHealthySync && !syncActionsAvailable) || (requiresConfiguredCloud && !isCloudEnabled);
      
      return {
        label: item.label,
        icon: item.icon,
        action: item.action,
        onClick:
          item.action === 'syncPush'
            ? handlers.onSyncPush
            : item.action === 'syncPull'
              ? handlers.onSyncPull
              : item.action === 'refresh'
                ? handlers.onRefresh
                : handlers.onCreateBackup,
        // 「检查同步」优先用四态反馈里的 checking；没有传入时退回全局 loading。
        loading: item.action === 'refresh' && refreshState !== undefined
          ? refreshState === 'checking'
          : loadingKey === actionKey,
        // 成功/失败时给动作块出结果图标（转圈 → 对勾 / 感叹号），避免转圈被打断后直接跳走。
        status: item.action === 'refresh' ? refreshState : undefined,
        // 「检查同步」是只读刷新，进行中不阻塞其它按钮：否则整片置灰再恢复会闪一下。
        // 其余写操作（上传/下载/合并/备份）仍在进行中阻塞同类动作。
        disabled: blockedByCloud || Boolean(loadingKey && loadingKey !== 'refresh' && loadingKey !== actionKey),
        title: blockedByCloud
          ? requiresConfiguredCloud
            ? refreshDisabledTitle
            : syncDisabledTitle
          : undefined,
      };
    });
};

export const getReviewStageActions = (handlers: {
  onStartFolderReview: () => void;
  onStartGlobalReview: () => void;
  onGenerateSuggestions: () => void;
}) =>
  reviewWorkflowSteps.map((item) => ({
    ...item,
    onAction:
      item.key === 'folder_review'
        ? handlers.onStartFolderReview
        : item.key === 'global_dedupe'
          ? handlers.onStartGlobalReview
          : handlers.onGenerateSuggestions,
  }));

export const getReviewStageState = (workflow: DashboardData['reviewWorkflow']) => {
  const activeIndex = reviewStageOrder[workflow.stage];
  const currentStage = activeIndex >= 0 ? reviewWorkflowSteps[activeIndex] : null;
  const workflowSummary = reviewWorkflowSummaryMeta[workflow.stage];
  const canGenerateSuggestions = workflow.stage === 'global_dedupe' || workflow.stage === 'suggestions_ready';
  const completedCount = reviewWorkflowSteps.filter((item, index) => activeIndex > index || workflow.stage === item.key).length;

  return {
    activeIndex,
    currentStage,
    workflowSummary,
    canGenerateSuggestions,
    completedCount,
  };
};

export const getReviewStagePresentation = ({
  workflow,
  index,
  title,
}: {
  workflow: DashboardData['reviewWorkflow'];
  index: number;
  title: string;
}) => {
  const activeIndex = reviewStageOrder[workflow.stage];
  const done = activeIndex > index;
  const current = activeIndex === index || (workflow.stage === 'idle' && index === 0);

  return {
    done,
    current,
    upcoming: workflow.stage === 'idle' ? index > 0 : activeIndex < index,
    badgeLabel: done
      ? reviewLayoutMeta.stageBadgeLabels.done
      : current
        ? reviewLayoutMeta.stageBadgeLabels.current
        : reviewLayoutMeta.stageBadgeLabels.upcoming,
    hint: done ? reviewLayoutMeta.actionHints.done : current ? reviewLayoutMeta.actionHints.current : reviewLayoutMeta.actionHints.upcoming,
    buttonTitle: done
      ? reviewLayoutMeta.stageButtonTitles.done
      : current
        ? `${reviewLayoutMeta.stageButtonTitles.currentPrefix}${title}`
        : reviewLayoutMeta.stageButtonTitles.upcoming,
  };
};

export const getOptionsLogLevelOptions = () => optionsLogsMeta.levelOptions;

const getOptionsTestFeedbackTone = (state: 'idle' | 'testing' | 'success' | 'error' | 'stale') =>
  state === 'success'
    ? 'text-success'
    : state === 'error'
      ? 'text-destructive'
      : state === 'stale'
        ? 'text-warning'
        : 'text-muted-foreground';

const getOptionsSaveFeedbackTone = (saveState: 'idle' | 'saving' | 'saved' | 'saved_partial' | 'error') =>
  saveState === 'saved' ? 'text-success' : saveState === 'saved_partial' ? 'text-warning' : saveState === 'error' ? 'text-destructive' : 'text-muted-foreground';

export type OptionsActionFeedback = { message: string; toneClassName: string };

/**
 * 汇总设置页按钮下方反馈行的文案与色调。
 * 优先级：临时提示（override，如 AI 保存/撤销结果）> 连接测试结果 > 保存状态。
 * 返回空 message 时表示无需展示，调用方据此跳过渲染。
 */
export const getOptionsActionFeedback = ({
  testState = 'idle',
  testMessage = '',
  saveState = 'idle',
  isDirty = false,
  saveVariant = 'default',
  override = null,
}: {
  testState?: 'idle' | 'testing' | 'success' | 'error' | 'stale';
  testMessage?: string;
  saveState?: 'idle' | 'saving' | 'saved' | 'saved_partial' | 'error';
  isDirty?: boolean;
  saveVariant?: 'default' | 'ai';
  override?: { message: string; tone: 'success' | 'error' | 'info' } | null;
}): OptionsActionFeedback => {
  if (override?.message) {
    return {
      message: override.message,
      toneClassName: override.tone === 'success' ? 'text-success' : override.tone === 'error' ? 'text-destructive' : 'text-muted-foreground',
    };
  }

  if (testMessage) {
    return { message: testMessage, toneClassName: getOptionsTestFeedbackTone(testState) };
  }

  return {
    message: getOptionsSaveFeedback({ saveState, isDirty, variant: saveVariant }),
    toneClassName: getOptionsSaveFeedbackTone(saveState),
  };
};

/**
 * 分区操作按钮的绑定规则：把「保存中/已保存/出错」与「测试中/可测试」翻译成
 * 每个按钮的 loading / status / disabled。
 *
 * 云备份、AI、备份三个分区此前各自内联同一段三元表达式，规则一致但容易改漏一处；
 * 这里收成一份纯函数，页面只提供状态与处理器映射。
 */
export type SectionActionBinding = {
  /** 测试连接动作：其状态与「当前是否可测试」 */
  test?: { key: string; state: 'idle' | 'testing' | 'success' | 'error' | 'stale'; ready: boolean };
  /** 按 key 覆盖按钮点击行为 */
  handlers?: Record<string, (() => void) | undefined>;
};

export type BoundSectionAction = OptionsActionSchema & {
  onClick?: () => void;
  loading?: boolean;
  disabled?: boolean;
};

/**
 * 分区内按钮的绑定规则：目前只剩「测试连接」需要由状态驱动加载与禁用。
 * 保存已提升为页头动作（见 getPageSaveAction），分区不再各管一个保存按钮。
 */
export const bindSectionActions = (
  actions: ReadonlyArray<OptionsActionSchema & { onClick?: () => void }>,
  binding: SectionActionBinding,
): BoundSectionAction[] =>
  actions.map((action) => {
    const isTest = binding.test?.key === action.key;
    const busy = isTest && binding.test?.state === 'testing';

    return {
      ...action,
      onClick: binding.handlers?.[action.key] ?? action.onClick,
      loading: busy,
      disabled: isTest ? busy || !binding.test?.ready : false,
    };
  });

/**
 * 同步中心「检查同步状态」按钮的状态外观。
 * 结果直接写在按钮上（方案 A）：按钮文案与配色随状态变化，失败时按钮下方补一行说明。
 */
export type SyncCheckFeedback = {
  label: string;
  /** 叠加到按钮上的配色类；空闲与进行中沿用默认外观 */
  buttonClassName: string;
  /** 按钮下方的补充说明，仅失败态非空 */
  detail: string;
};

export const getSyncCheckFeedback = (state: 'idle' | 'checking' | 'success' | 'error'): SyncCheckFeedback =>
  state === 'checking'
    ? { label: optionsFeedbackText.syncCheck.checking, buttonClassName: '', detail: '' }
    : state === 'success'
      ? {
          label: optionsFeedbackText.syncCheck.success,
          buttonClassName: 'border-success/40 bg-success/10 text-success hover:bg-success/15 hover:text-success',
          detail: '',
        }
      : state === 'error'
        ? {
            label: optionsFeedbackText.syncCheck.errorLabel,
            buttonClassName:
              'border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/15 hover:text-destructive',
            detail: optionsFeedbackText.syncCheck.errorDetail,
          }
        : { label: optionsFeedbackText.syncCheck.idle, buttonClassName: '', detail: '' };

export const getReviewTimelineItems = (workflow: DashboardData['reviewWorkflow']) => {
  const activeIndex = reviewStageOrder[workflow.stage];

  return reviewWorkflowSteps.map((item, index) => {
    const done = activeIndex > index;
    const inProgress = activeIndex === index;

    return {
      ...item,
      done,
      inProgress,
      muted: !done && !inProgress,
      text: done
        ? `${item.doneText}${workflow.stages[item.key] ? ` · ${formatRelative(workflow.stages[item.key])}` : ''}`
        : inProgress
          ? `${reviewLayoutMeta.currentProgressText}${workflow.stages[item.key] ? ` · ${formatRelative(workflow.stages[item.key])}` : ''}`
          : item.pendingText,
      icon: item.timelineIcon,
    };
  });
};

const getSettingValue = (settings: SettingsData, path: import('@/lib/app-config').OptionsFieldPath) => {
  const [scope, key] = path.split('.') as [keyof SettingsData, string];
  return settings[scope][key as keyof (typeof settings)[typeof scope]];
};

export const getOptionsFieldValue = (settings: SettingsData, path: import('@/lib/app-config').OptionsFieldPath) => {
  const value = getSettingValue(settings, path);

  if (typeof value === 'boolean') {
    return value;
  }

  return value ?? '';
};

/**
 * 把单个 AI 字段写进指定 provider 的 profile。
 * 设置页的字段回调与渲染器的通用写入共用这一份补丁构造，避免两处各写一遍字段映射。
 */
export const updateAiProfileField = (
  settings: SettingsData,
  provider: SettingsData['ai']['provider'],
  path: 'ai.baseUrl' | 'ai.model' | 'ai.apiKey' | 'ai.openaiApiMode',
  rawValue: string | boolean
) =>
  updateAiProfile(settings, provider, (profile) => ({
    ...profile,
    ...(path === 'ai.baseUrl' ? { baseUrl: String(rawValue) } : {}),
    ...(path === 'ai.model' ? { model: String(rawValue) } : {}),
    ...(path === 'ai.apiKey' ? { apiKey: String(rawValue) } : {}),
    ...(path === 'ai.openaiApiMode' ? { openaiApiMode: String(rawValue) as NonNullable<SettingsData['ai']['openaiApiMode']> } : {}),
  }));

export const updateSettingsByPath = (settings: SettingsData, path: import('@/lib/app-config').OptionsFieldPath, rawValue: string | boolean) => {
  let nextValue: string | number | boolean = rawValue;

  if (path === 'ai.provider') {
    return switchAiProvider(settings, String(rawValue) as SettingsData['ai']['provider']);
  }

  if (path === 'general.syncStrategy') {
    nextValue = String(rawValue) as SettingsData['general']['syncStrategy'];
  } else if (path === 'ai.openaiApiMode') {
    nextValue = String(rawValue) as NonNullable<SettingsData['ai']['openaiApiMode']>;
  }

  if (path === 'ai.baseUrl' || path === 'ai.model' || path === 'ai.apiKey' || path === 'ai.openaiApiMode') {
    return updateAiProfileField(settings, getActiveAiProvider(settings), path, rawValue);
  }

  const [scope, key] = path.split('.') as [keyof SettingsData, string];
  const currentSection = settings[scope];
  const currentValue = currentSection[key as keyof typeof currentSection];

  if (typeof currentValue === 'number') {
    nextValue = Number(rawValue);
  } else if (typeof currentValue === 'boolean') {
    nextValue = typeof rawValue === 'boolean' ? rawValue : rawValue === 'true';
  }

  return {
    ...settings,
    [scope]: {
      ...currentSection,
      [key]: nextValue,
    },
  };
};

export const getOptionsFormSchema = (kind: 'cloud' | 'ai') => (kind === 'cloud' ? optionsCloudFormSchema : optionsAiFormSchema);

export const getOptionsSectionSchema = (tab: keyof typeof optionsSectionSchemas) => optionsSectionSchemas[tab];

/**
 * AI 字段的置灰规则：与云端页的 resolveCloudFieldDisabled 同一个思路——
 * 关闭总开关后整块失效（只有总开关本身可点），provider 不支持时接入字段再失效。
 * 提供商下拉只受总开关控制，否则选了不支持的 provider 就换不回来。
 */
export const resolveAiFieldDisabled = ({
  path,
  enabled,
  providerSupported,
}: {
  path: string;
  enabled: boolean;
  providerSupported: boolean;
}): boolean => {
  if (path === 'ai.enabled') {
    return false;
  }

  if (path === 'ai.provider') {
    return !enabled;
  }

  return !enabled || !providerSupported;
};

/** 备份条目在界面上的样子：时间戳、相对时间、条目数与体积各算一次 */
export type BackupRowView = {
  filename: string;
  /** 今天 14:22 / 昨天 09:30 / 12-03 14:22 */
  stamp: string;
  /** 2 小时前 */
  relative: string;
  /** 150 个书签（纯书签数，不含文件夹）；旧备份没有条目数时为占位符 */
  itemCountLabel: string;
  /** 148 KB */
  sizeLabel: string;
  permanent: boolean;
  restored: boolean;
  isLatest: boolean;
};

/**
 * 云端快照的策略行：保留条数 + 上次同步时刻。
 * 没同步过时整句换掉，避免出现「上次同步 尚未同步」这种拼接。
 */
export const getBackupPolicyText = (retention: number, lastSyncedAt: string | null | undefined): string =>
  lastSyncedAt
    ? formatToastText(optionsBackupMeta.policyTemplate, { count: retention, time: formatClock(lastSyncedAt) })
    : formatToastText(optionsBackupMeta.policyNeverSyncedTemplate, { count: retention });

/**
 * 云端备份列表的展示模型。
 * 列表本身已按时间倒序，所以第一条就是最新的一份；
 * 体积按 KB 取整（备份都在百 KB 量级，MB 级信息量不大）。
 * 条目数展示的是「纯书签数」：元数据里的 bookmarkCount 统计的是全部节点（含文件夹），
 * 减去 folderCount 才等于用户眼里的书签数；旧备份没有 folderCount 时按 0 计，视为已是书签数。
 */
export const getBackupRows = (
  files: ReadonlyArray<{
    filename: string;
    createdAt?: string;
    size?: number;
    permanent?: boolean;
    bookmarkCount?: number;
    folderCount?: number;
  }>,
  options: { restoredFilename?: string | null; now?: number } = {}
): BackupRowView[] => {
  const now = options.now ?? Date.now();

  return files.map((file, index) => ({
    filename: file.filename,
    stamp: formatDayStamp(file.createdAt ?? null, now),
    relative: file.createdAt ? formatRelative(file.createdAt) : '',
    itemCountLabel: typeof file.bookmarkCount === 'number'
      ? formatToastText(optionsBackupMeta.itemCountTemplate, {
          count: Math.max(0, file.bookmarkCount - (file.folderCount ?? 0)),
        })
      : optionsBackupMeta.itemCountPlaceholder,
    sizeLabel: typeof file.size === 'number'
      ? formatToastText(optionsBackupMeta.sizeTemplate, { size: Math.round(file.size / 1024) })
      : '',
    permanent: file.permanent === true,
    restored: file.filename === options.restoredFilename,
    isLatest: index === 0,
  }));
};

export const getOptionsSectionActions = (tab: keyof typeof optionsSectionSchemas, handlers: Record<string, () => void>) => {
  const schema = getOptionsSectionSchema(tab);
  const bindAction = (action: NonNullable<typeof schema.footerActions>[number]) => ({
    ...action,
    onClick: handlers[action.key],
  });

  return {
    ...schema,
    headerActions: schema.headerActions?.map(bindAction) ?? [],
    footerActions: schema.footerActions?.map(bindAction) ?? [],
  };
};

export const getReviewStageCards = (
  workflow: DashboardData['reviewWorkflow'],
  stageActions: ReturnType<typeof getReviewStageActions>
) => {
  return reviewWorkflowSteps.map((item, index) => {
    const presentation = getReviewStagePresentation({ workflow, index, title: item.title });
    const stateKey = presentation.done ? 'done' : presentation.current ? 'current' : 'upcoming';
    const action = stageActions.find((stageAction) => stageAction.key === item.key);
    const buttonVariant: 'secondary' | 'default' | 'outline' =
      presentation.done ? 'secondary' : presentation.current ? 'default' : 'outline';

    return {
      ...item,
      onAction: action?.onAction,
      ...presentation,
      cardClassName: `${reviewStageCardMeta.cardBaseClassName} ${reviewStageCardMeta.cardStateClassName[stateKey]}`,
      iconClassName: reviewStageCardMeta.iconStateClassName[stateKey],
      buttonVariant,
      icon: item.cardIcon,
    };
  });
};

/** 表单行按分区连续分组：同一分区的连续行放进同一张卡 */
export type OptionsFormRowGroup = {
  section: OptionsFormSection;
  rows: ReadonlyArray<OptionsFormRowSchema>;
};

/**
 * 把表单 schema 按 `section` 切成连续分组。
 *
 * 只合并相邻的同分区行：`dependent` 行必须夹在它依赖的开关后面，
 * 按集合归并会把依赖块整块挪到卡片末尾，与它依赖的开关隔开。
 */
export const groupOptionsFormRows = (rows: ReadonlyArray<OptionsFormRowSchema>): OptionsFormRowGroup[] => {
  const groups: { section: OptionsFormSection; rows: OptionsFormRowSchema[] }[] = [];
  for (const row of rows) {
    const section = row.section ?? 'connection';
    const last = groups[groups.length - 1];
    if (last && last.section === section) {
      last.rows.push(row);
    } else {
      groups.push({ section, rows: [row] });
    }
  }
  return groups;
};

/**
 * 云端设置里单个字段是否可编辑。
 *
 * 依赖关系必须在界面上表达出来，否则用户会在父开关关闭时继续填写，
 * 以为改动生效了。规则集中在这里，页面不再手写一长串 if。
 */
export const resolveCloudFieldDisabled = (
  path: string,
  state: { webdavEnabled: boolean; scheduledSyncEnabled: boolean; autoPushOnChange: boolean },
): boolean => {
  if (path === 'webdav.enabled') return false;
  if (!state.webdavEnabled) return true;
  // 间隔只对「基于时间的同步」有意义
  if (path === 'general.syncIntervalMinutes') return !state.scheduledSyncEnabled;
  // 延迟与只提示只对「变更时同步」有意义
  if (path === 'general.autoSyncDelaySeconds' || path === 'general.notifyOnlyMode') return !state.autoPushOnChange;
  return false;
};

/**
 * 底部浮动保存条：整页一个保存动作，各分区不再各挂一个。
 *
 * 只在有未保存改动时出现——没有改动就没有按钮可点，也就不存在「常驻的灰按钮」；
 * 保存成功后 isDirty 变 false，整条自动收起，不需要额外的计时器。
 */
export type PageSaveAction = {
  visible: boolean;
  label: string;
  loading: boolean;
  hint: string;
  hintToneClassName: string;
};

export const getPageSaveAction = ({
  saveState,
  isDirty,
}: {
  saveState: 'idle' | 'saving' | 'saved' | 'saved_partial' | 'error';
  isDirty: boolean;
}): PageSaveAction => {
  const loading = saveState === 'saving';
  const hint = saveState === 'error'
    ? { text: optionsFeedbackText.saveState.error, tone: 'text-destructive' }
    : saveState === 'saved_partial'
      ? { text: optionsFeedbackText.saveState.savedPartial, tone: 'text-[hsl(var(--warning))]' }
      : { text: optionsFeedbackText.saveState.dirtyHint, tone: 'text-[hsl(var(--warning))]' };

  return {
    // 保存中仍算「有改动」：条不能在中途消失，否则看不到进度也点不了重试
    visible: isDirty || loading,
    label: loading ? optionsFeedbackText.saveState.saving : '保存设置',
    loading,
    hint: hint.text,
    hintToneClassName: hint.tone,
  };
};
