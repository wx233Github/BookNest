import {
  logLevelLabels,
  optionsSectionSchemas,
  optionsDashboardMeta,
  optionsDashboardCardMeta,
  optionsFeedbackText,
  optionsAiFormSchema,
  optionsCloudFormSchema,
  optionsLogsMeta,
  popupMenuItems,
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
import { formatClock, formatRelative, formatTime } from '@/lib/utils';

export const getLastSavedSettingsBaseline = ({
  persisted,
  lastSavedDraft,
}: {
  persisted: SettingsData;
  lastSavedDraft?: SettingsData | null;
}) => lastSavedDraft ?? persisted;

const normalizeSettingsForDirtyCheck = (settings: SettingsData, options?: { isAndroid?: boolean }) => {
  if (!options?.isAndroid) {
    return settings;
  }

  return {
    ...settings,
    ai: {
      ...settings.ai,
      enableInbox: settings.ai.enableInbox ?? true,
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

export const getOptionsStatusMeta = (status: DashboardData['compare']['status']) => syncStatusMeta[status];

export const getOptionsDashboardStats = (data: DashboardData) => {
  const statusInfo = getOptionsStatusMeta(data.compare.status);
  const remoteBookmarkValue =
    data.compare.remoteManifest?.bookmarkCount !== undefined
      ? data.compare.remoteManifest.bookmarkCount
      : data.compare.status === 'not_configured'
        ? '未配置'
        : data.compare.status === 'remote_missing'
          ? '未初始化'
          : data.compare.status === 'remote_error'
            ? '读取失败'
            : '未知';
  const lastSyncedLabel = data.syncState.lastSyncedAt
    ? formatTime(data.syncState.lastSyncedAt)
    : data.compare.status === 'not_configured'
      ? '未开始'
      : data.compare.status === 'remote_missing'
        ? '尚未同步'
        : data.compare.status === 'remote_error'
          ? '状态异常'
          : '未记录';

  return optionsDashboardCardMeta.map((item) => {
    switch (item.key) {
      case 'localBookmarks':
        return { label: item.label, value: data.snapshot.counts.bookmarks, icon: item.icon };
      case 'remoteBookmarks':
        return {
          label: item.label,
          value: remoteBookmarkValue,
          icon: item.icon,
        };
      case 'syncStatus':
        return { label: item.label, value: statusInfo.label, icon: item.icon, color: statusInfo.color, dot: statusInfo.dot };
      default:
        return { label: item.label, value: lastSyncedLabel, icon: item.icon, small: item.small };
    }
  });
};

export const getOptionsSaveFeedback = ({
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

export type OptionsLogPresentation = {
  id: string;
  level: DashboardData['logs'][number]['level'];
  timestamp: string;
  latestTimestamp: string;
  earliestTimestamp: string;
  title: string;
  excerpt: string;
  rawMessage: string;
  relativeTime: string;
  absoluteTime: string;
  count: number;
  badge: {
    label: string;
    variant: 'default' | 'warning' | 'destructive';
    className?: string;
  };
};

export type OptionsLogGroup = {
  key: string;
  label: string;
  items: OptionsLogPresentation[];
};

const truncateText = (value: string, limit: number) => (value.length > limit ? `${value.slice(0, limit - 1).trimEnd()}…` : value);

const splitLogMessage = (message: string) => {
  const firstLine = message
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean) ?? '';
  const normalized = firstLine || message.replace(/\s+/g, ' ').trim();

  const colonMatch = normalized.match(/^([^：:]{1,18})[：:]+\s*(.+)$/);
  if (colonMatch) {
    return {
      title: colonMatch[1].trim(),
      excerpt: truncateText(colonMatch[2].trim(), 84),
    };
  }

  return {
    title: truncateText(normalized, 44),
    excerpt: normalized.length > 44 ? truncateText(normalized.slice(44).trim(), 84) : '',
  };
};

export const getOptionsLogPresentation = (log: DashboardData['logs'][number]): OptionsLogPresentation => {
  const content = splitLogMessage(log.message);
  const badge =
    log.level === 'error'
      ? { label: logLevelLabels.error, variant: 'destructive' as const, className: 'bg-destructive text-destructive-foreground' }
      : log.level === 'warning'
        ? { label: logLevelLabels.warning, variant: 'warning' as const }
        : {
            label: logLevelLabels.info,
            variant: 'default' as const,
            className: 'bg-muted text-foreground/70',
          };

  return {
    id: log.id,
    level: log.level,
    timestamp: log.at,
    latestTimestamp: log.at,
    earliestTimestamp: log.at,
    title: content.title,
    excerpt: content.excerpt,
    rawMessage: log.message,
    relativeTime: formatRelative(log.at),
    absoluteTime: formatTime(log.at),
    count: 1,
    badge,
  };
};

export const collapseOptionsLogPresentations = (items: OptionsLogPresentation[]) => {
  const collapsed: OptionsLogPresentation[] = [];

  for (const item of items) {
    const previous = collapsed[collapsed.length - 1];

    if (previous && previous.level === item.level && previous.rawMessage === item.rawMessage) {
      const latestTimestamp = previous.latestTimestamp;
      const earliestTimestamp = item.timestamp;
      collapsed[collapsed.length - 1] = {
        ...previous,
        count: previous.count + 1,
        earliestTimestamp,
        relativeTime: formatRelative(latestTimestamp),
        absoluteTime:
          latestTimestamp === earliestTimestamp
            ? formatTime(latestTimestamp)
            : `${formatTime(earliestTimestamp)} - ${formatTime(latestTimestamp)}`,
      };
      continue;
    }

    collapsed.push(item);
  }

  return collapsed;
};

export const getOptionsLogsOverview = (logs: DashboardData['logs'], filteredCount: number) => {
  const errorCount = logs.filter((log) => log.level === 'error').length;
  const warningCount = logs.filter((log) => log.level === 'warning').length;
  const latestError = logs.find((log) => log.level === 'error');

  return {
    totalCount: logs.length,
    filteredCount,
    errorCount,
    warningCount,
    latestErrorTime: latestError ? formatRelative(latestError.at) : '暂无',
  };
};

const getDayBucketLabel = (value: string) => {
  const target = new Date(value);
  const now = new Date();

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const targetDay = new Date(target.getFullYear(), target.getMonth(), target.getDate());

  if (targetDay.getTime() === today.getTime()) {
    return '今天';
  }

  if (targetDay.getTime() === yesterday.getTime()) {
    return '昨天';
  }

  return target.toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  });
};

export const getOptionsLogGroups = (items: OptionsLogPresentation[]): OptionsLogGroup[] => {
  const groups: OptionsLogGroup[] = [];

  for (const item of items) {
    const date = new Date(item.timestamp);
    const key = Number.isNaN(date.getTime())
      ? item.timestamp
      : `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
    const label = Number.isNaN(date.getTime()) ? '更早' : getDayBucketLabel(item.timestamp);
    const currentGroup = groups[groups.length - 1];

    if (!currentGroup || currentGroup.key !== key) {
      groups.push({ key, label, items: [item] });
      continue;
    }

    currentGroup.items.push(item);
  }

  return groups;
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
}) => (keyword || level !== 'all' ? optionsLogsMeta.noResultsMessage : '暂无运行日志');

export const getOptionsLogSummary = ({
  count,
  keyword,
  level,
}: {
  count: number;
  keyword: string;
  level: 'all' | 'info' | 'warning' | 'error';
}) => `共 ${count} 条日志${keyword ? `，关键词：${keyword}` : ''}${level !== 'all' ? `，级别：${logLevelLabels[level]}` : ''}`;

export const getPopupStatus = (status: DashboardData['compare']['status']) => {
  const meta = syncStatusMeta[status];
  return { label: meta.label, color: meta.color, dot: meta.dot };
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
      ? formatClock(data.syncState.lastSyncedAt)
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
        ? `${localChange.period} +${localChange.change}`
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
    onSyncPush: () => void;
    onSyncPull: () => void;
    onRefresh: () => void;
    onCreateBackup: () => void;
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

export const getOptionsDialogState = ({
  dialogAction,
  pendingTabTitle,
}: {
  dialogAction: 'idle' | 'saving';
  pendingTabTitle?: string;
}) => ({
  targetLabel: pendingTabTitle ?? optionsFeedbackText.unsavedDialog.defaultTargetLabel,
  hint: dialogAction === 'saving' ? optionsFeedbackText.unsavedDialog.savingHint : optionsFeedbackText.unsavedDialog.idleHint,
  confirmLabel:
    dialogAction === 'saving'
      ? optionsFeedbackText.unsavedDialog.confirmingButtonLabel
      : optionsFeedbackText.unsavedDialog.confirmButtonLabel,
});

export const getOptionsDashboardActions = () => optionsDashboardMeta;

export const getOptionsLogLevelOptions = () => optionsLogsMeta.levelOptions;

export const getOptionsTestFeedbackTone = (state: 'idle' | 'testing' | 'success' | 'error' | 'stale') =>
  state === 'success'
    ? 'text-success'
    : state === 'error'
      ? 'text-destructive'
      : state === 'stale'
        ? 'text-warning'
        : 'text-muted-foreground';

export const getOptionsSaveFeedbackTone = (saveState: 'idle' | 'saving' | 'saved' | 'saved_partial' | 'error') =>
  saveState === 'saved' ? 'text-success' : saveState === 'saved_partial' ? 'text-warning' : saveState === 'error' ? 'text-destructive' : 'text-muted-foreground';

export const getPopupRecentActivity = (logs: DashboardData['logs']) => {
  const collapsed = logs.reduce<DashboardData['logs']>((items, log) => {
    const previous = items[items.length - 1];
    if (previous && previous.level === log.level && previous.message === log.message) {
      return items;
    }

    items.push(log);
    return items;
  }, []);

  return collapsed.slice(0, popupViewMeta.recentActivityLimit);
};

export const getPopupMenuAction = (key: Exclude<(typeof import('@/lib/app-config').popupMenuItems)[number]['key'], 'shortcuts'>) =>
  key === 'settings' ? 'settings' : 'logs';

export const getPopupMenuItemsWithAction = () =>
  popupMenuItems.map((item) => ({
    ...item,
    action: item.key === 'shortcuts' ? null : getPopupMenuAction(item.key),
  }));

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
    const activeProvider = getActiveAiProvider(settings);
    return updateAiProfile(settings, activeProvider, (profile) => ({
      ...profile,
      ...(path === 'ai.baseUrl' ? { baseUrl: String(nextValue) } : {}),
      ...(path === 'ai.model' ? { model: String(nextValue) } : {}),
      ...(path === 'ai.apiKey' ? { apiKey: String(nextValue) } : {}),
      ...(path === 'ai.openaiApiMode' ? { openaiApiMode: String(nextValue) as NonNullable<SettingsData['ai']['openaiApiMode']> } : {}),
    }));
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
