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
  popupActivityBadges,
  popupQuickActions,
  popupViewMeta,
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

export const getPopupStatus = (status: DashboardData['compare']['status']) => {
  const meta = syncStatusMeta[status];
  return { label: meta.label, color: meta.color, dot: meta.dot };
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

export const getPopupStats = (data: DashboardData, localChange?: { change: number; period: string }) => {
  const isCloudConfigured = isWebdavConfigurationComplete(data.settings);
  const remoteBookmarkValue =
    data.compare.remoteManifest?.bookmarkCount !== undefined
      ? data.compare.remoteManifest.bookmarkCount.toLocaleString()
      : data.compare.status === 'not_configured'
        ? '未配置'
        : data.compare.status === 'remote_missing'
          ? '未初始化'
          : data.compare.status === 'remote_error'
            ? '读取失败'
            : '未知';
  const remoteBookmarkHelper = data.compare.remoteManifest !== undefined
    ? data.syncState.lastSyncedAt
      ? `${popupViewMeta.remoteBookmarksHelperPrefix}${formatClock(data.syncState.lastSyncedAt)}`
      : '未同步'
    : data.compare.status === 'remote_missing'
        ? '云端还没有书签快照'
        : data.compare.status === 'remote_error'
          ? '云端状态暂时不可读'
          : '暂无可用状态';
  
  return {
    localBookmarks: {
      value: data.snapshot.counts.bookmarks.toLocaleString(),
      helper: localChange && localChange.change > 0
        ? formatToastText(popupViewMeta.localBookmarksHelper, { change: localChange.change })
        : '',
    },
    remoteBookmarks: {
      value: remoteBookmarkValue,
      helper: remoteBookmarkHelper,
      isConfigured: isCloudConfigured,
    },
  };
};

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
  compareStatus?: DashboardData['compare']['status']
) => {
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
        loading: loadingKey === actionKey,
        disabled: blockedByCloud || Boolean(loadingKey && loadingKey !== actionKey),
        title: blockedByCloud
          ? requiresConfiguredCloud
            ? refreshDisabledTitle
            : syncDisabledTitle
          : undefined,
      };
    });
};

export const getPopupActivityBadge = (log: DashboardData['logs'][number]) => {
  if (log.level === 'error') {
    return popupActivityBadges.error;
  }

  if (log.level === 'warning') {
    return popupActivityBadges.warning;
  }

  const syncMessages = ['已上传本地变更到云端', '已从云端下载最新书签', '同步完成，本地与云端完全一致'];
  return syncMessages.some((message) => log.message.includes(message))
    ? { ...popupActivityBadges.secondaryInfo, label: '完成' }
    : popupActivityBadges.info;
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

export const getPopupRecentActivity = (
  logs: DashboardData['logs'],
  limit: number = popupViewMeta.recentActivityLimit
) => {
  const collapsed = logs.reduce<DashboardData['logs']>((items, log) => {
    const previous = items[items.length - 1];
    if (previous && previous.level === log.level && previous.message === log.message) {
      return items;
    }

    items.push(log);
    return items;
  }, []);

  // limit 传 Infinity 时返回全部折叠后的记录，用于「查看全部」在本页内展开
  return collapsed.slice(0, limit);
};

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
  /** 842 项；旧备份没有条目数时为占位符 */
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
 */
export const getBackupRows = (
  files: ReadonlyArray<{
    filename: string;
    createdAt?: string;
    size?: number;
    permanent?: boolean;
    bookmarkCount?: number;
  }>,
  options: { restoredFilename?: string | null; now?: number } = {}
): BackupRowView[] => {
  const now = options.now ?? Date.now();

  return files.map((file, index) => ({
    filename: file.filename,
    stamp: formatDayStamp(file.createdAt ?? null, now),
    relative: file.createdAt ? formatRelative(file.createdAt) : '',
    itemCountLabel: typeof file.bookmarkCount === 'number'
      ? formatToastText(optionsBackupMeta.itemCountTemplate, { count: file.bookmarkCount })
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
