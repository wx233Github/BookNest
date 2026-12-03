import { useEffect, useMemo, useRef, useState } from 'react';
import { defaultSettings } from '@/lib/dashboard-defaults';
import { getActiveAiProfile, getActiveAiProvider, normalizeAiSettings, switchAiProvider, updateAiProfile } from '@/lib/ai-settings';
import { getAiDraftState } from '@/lib/ai-draft-state';
import { optionsBackupMeta, aiProviderMeta, optionsCloudFieldMeta, optionsFeedbackText, optionsLogsMeta, optionsTabMeta, optionsToastText, optionsNavItems, type OptionsTabId } from '@/lib/app-config';
import { extensionApi, type ConnectionTestResult } from '@/lib/extension';
import type { DashboardData, SettingsData } from '@/lib/dashboard-types';
import type { AIProvider } from '@/core/types/settings';
import type { ConfigBackupScope } from '@/core/types/config-backup';
import type { ConfigBackupImportSummary } from '@/lib/config-backup-entry-actions';
import type { SyncProgress } from '@/core/types/sync';
import type { OptionsFieldPath, OptionsFormFieldSchema } from '@/lib/app-config';
import { getLastSavedSettingsBaseline, getOptionsSectionActions, getOptionsFormSchema, getOptionsLogLevelOptions, getOptionsLogPresentation, filterOptionsLogs, describeLogFilters, getOptionsLogsEmptyMessage, getOptionsLogsOverview, getOptionsActionFeedback, getSettingsDirtyState, getSyncCheckFeedback, getPageSaveAction, resolveCloudFieldDisabled, resolveNextSaveState, shouldHydrateAndroidInboxDefault, getOptionsFieldValue, isWebdavConfigurationComplete, updateAiProfileField, updateSettingsByPath } from '@/lib/view-models';
import { getSyncCenterDetailItems, getSyncCenterViewModel } from '@/lib/sync-center-view-model';
import { LOG_RETENTION_DAYS, MAX_LOG_COUNT } from '@/lib/logs';
import { BUILD_STAMP, getExtensionVersion } from '@/lib/build-stamp';
import { formatToastText } from '@/lib/toast-queue';
import { describeWebdavError } from '@/lib/webdav-error-messages';
import { useConfirmRequest } from '@/lib/use-confirm-request';
import { useToast } from '@/components/ui/toast';

type TabId = OptionsTabId;
type CloudBackupItem = { filename: string; createdAt: string; size?: number; permanent?: boolean; bookmarkCount?: number };

type BackupRefreshPhase = 'idle' | 'loading' | 'success' | 'error';

/** 「检查同步状态」成功反馈的停留时长：够读完一句，又不至于和绿色结论块永久叠在一起 */
const SYNC_CHECK_SUCCESS_HOLD_MS = 2000;
/** 检查按钮转圈的最短时长：请求常比一转还快，直接切成功会让图标在半圈处瞬断 */
const SYNC_CHECK_MIN_SPIN_MS = 700;
const BACKUP_REFRESH_MIN_SPIN_MS = 700;
const BACKUP_REFRESH_SUCCESS_HOLD_MS = 1400;

// 深合并各分区：旧版本存下的 settings 缺少新字段（如 general.syncSafetyEnabled）时，
// 若只做顶层展开，persisted 会缺该键、draft 有默认值，isDirty 永远为真（保存按钮一直可点）。
const normalizeSettings = (settings: SettingsData): SettingsData => ({
  ...defaultSettings,
  ...settings,
  general: { ...defaultSettings.general, ...settings.general },
  webdav: { ...defaultSettings.webdav, ...settings.webdav },
  ai: normalizeAiSettings({ ...defaultSettings.ai, ...settings.ai }),
});

const getEffectiveEnableInbox = (settings: SettingsData, isAndroid: boolean) =>
  isAndroid ? settings.ai.enableInbox !== false : settings.ai.enableInbox === true;
export type OptionsPageProps = {
  data: DashboardData;
  isBootstrapping?: boolean;
  draft: SettingsData;
  loading: string | null;
  onDraftChange: (value: SettingsData) => void;
  onSave: (value: SettingsData) => Promise<{ saved: boolean; serviceInitialized: boolean; error?: unknown }>;
  onSyncMerge: () => void;
  onSyncPush: () => void;
  onSyncPull: () => void;
  onRefresh: () => void;
  onCreateBackup: () => void;
  onRestoreBackup: (filename: string, onProgress?: (progress: SyncProgress) => void) => Promise<void>;
  onDeleteBackup: (filename: string) => Promise<void>;
  onExportConfigBackup: (scope: ConfigBackupScope, fallbackSettings?: SettingsData) => Promise<string>;
  onImportConfigBackupFile: (text: string) => Promise<ConfigBackupImportSummary | null>;
  /** 只读预览：解析并解密备份文件，返回范围与数量，不写存储 */
  onInspectConfigBackupFile: (text: string) => Promise<(ConfigBackupImportSummary & { scopeLabel: string }) | null>;
  onClearLocalBookmarks: () => Promise<{ removed: number } | null>;
  onClearLogs: () => void;
  onTestWebdav: (value: SettingsData) => Promise<ConnectionTestResult>;
  onTestAi: (value: SettingsData) => Promise<ConnectionTestResult>;
};

/**
 * options 页的全部状态、派生值与事件处理器。
 *
 * 页面壳只负责布局与 JSX；行为集中在这里，便于按 tab 拆分时共享同一份状态。
 */
export const useOptionsPageState = (props: OptionsPageProps) => {
  const {
    data,
    draft,
    onDraftChange,
    onSave,
    onSyncMerge,
    onSyncPush,
    onSyncPull,
    onRefresh,
    onClearLogs,
    onRestoreBackup,
    onDeleteBackup,
    onCreateBackup,
    onExportConfigBackup,
    onImportConfigBackupFile,
    onInspectConfigBackupFile,
    onClearLocalBookmarks,
    onTestWebdav,
    onTestAi,
  } = props;

  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'saved_partial' | 'error'>('idle');
  const [webdavTest, setWebdavTest] = useState<{ state: 'idle' | 'testing' | 'success' | 'error' | 'stale'; message: string }>(
    { state: 'idle', message: '' }
  );
  const [aiTest, setAiTest] = useState<{ state: 'idle' | 'testing' | 'success' | 'error' | 'stale'; message: string }>({
    state: 'idle',
    message: '',
  });
  const [aiFeedback, setAiFeedback] = useState<{ tone: 'success' | 'error' | 'info'; message: string } | null>(null);
  /** 关闭书签箱确认：锚点是 AI 分区容器 */
  const inboxDisableConfirm = useConfirmRequest();
  const aiSectionRef = useRef<HTMLDivElement | null>(null);
  /** 备份恢复/删除确认：负载是被操作的备份文件名与动作类型 */
  const backupConfirm = useConfirmRequest<{ type: 'restore' | 'delete'; filename: string }>();
  /** 清空日志确认：锚点是工具栏的清空按钮 */
  const clearLogsConfirm = useConfirmRequest();
  /** 上传到云端确认：会覆盖云端，需二次确认，锚点是触发按钮 */
  const syncPushConfirm = useConfirmRequest();
  /** 下载到本地确认：会按云端结构覆盖本地书签，需二次确认 */
  const syncPullConfirm = useConfirmRequest();
  const clearBookmarksConfirm = useConfirmRequest();
  const [backupSubmitting, setBackupSubmitting] = useState(false);
  /** 恢复备份时的分批落盘进度，用于把「处理中…」换成「已恢复 N / M」 */
  const [restoreProgress, setRestoreProgress] = useState<SyncProgress | null>(null);
  const [backupDialogError, setBackupDialogError] = useState('');
  const [backupFeedback, setBackupFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [latestBackupFilename, setLatestBackupFilename] = useState<string | null>(null);
  const [restoredBackupFilename, setRestoredBackupFilename] = useState<string | null>(null);
  const [removingBackupFilename, setRemovingBackupFilename] = useState<string | null>(null);
  const [configBackupScope, setConfigBackupScope] = useState<ConfigBackupScope>('settings');
  const [configBackupBusy, setConfigBackupBusy] = useState<'export' | 'import' | null>(null);
  const [clearBookmarksBusy, setClearBookmarksBusy] = useState(false);
  const [cloudBackups, setCloudBackups] = useState<CloudBackupItem[] | null>(null);
  const [cloudBackupsLoading, setCloudBackupsLoading] = useState(false);
  const [backupRefreshPhase, setBackupRefreshPhase] = useState<BackupRefreshPhase>('idle');
  const [backupLoadError, setBackupLoadError] = useState('');
  /** 最近一次成功读取备份列表的时间，用于头部「最后更新」 */
  const [backupLastUpdatedAt, setBackupLastUpdatedAt] = useState<Date | null>(null);
  /** 备份列表请求序号：只接受最后一次请求的结果，避免旧响应覆盖新列表 */
  const backupLoadSeq = useRef(0);
  const backupRefreshTimers = useRef<number[]>([]);
  const [showEncryptionPassword, setShowEncryptionPassword] = useState(false);
  const [syncCheckState, setSyncCheckState] = useState<'idle' | 'checking' | 'success' | 'error'>('idle');
  const [showSyncDetails, setShowSyncDetails] = useState(false);
  const [syncDetailFilter, setSyncDetailFilter] = useState<'all' | 'local' | 'remote' | 'locallyDeleted'>('all');
  const [syncDetailNodeType, setSyncDetailNodeType] = useState<'all' | 'bookmark' | 'folder'>('all');
  const [syncDetailLimit, setSyncDetailLimit] = useState(30);
  const [showScrollToTop, setShowScrollToTop] = useState(false);
  const [pinScrollToTopInline, setPinScrollToTopInline] = useState(false);
  const syncDetailsTopRef = useRef<HTMLDivElement>(null);
  const [runtimePlatform, setRuntimePlatform] = useState<{ os: string | null; isAndroid: boolean }>({ os: null, isAndroid: false });
  const [lastSavedDraft, setLastSavedDraft] = useState<SettingsData | null>(null);
  const { toast: pushToast, notify } = useToast();

  const resolveTabFromLocation = (): TabId => {
    if (typeof window === 'undefined') {
      return 'dashboard';
    }

    const searchTab = new URLSearchParams(window.location.search).get('tab');
    if (searchTab && optionsNavItems.some((item) => item.id === searchTab)) {
      return searchTab as TabId;
    }

    return 'dashboard';
  };

  const [activeTab, setActiveTab] = useState<TabId>(resolveTabFromLocation);
  const previousTabRef = useRef<TabId>(activeTab);
  const [logLevel, setLogLevel] = useState<'all' | 'info' | 'warning' | 'error'>('all');
  const [logKeyword, setLogKeyword] = useState('');
  const activeTabButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!showSyncDetails) {
      setShowScrollToTop(false);
      setPinScrollToTopInline(false);
      return;
    }

    const updateScrollState = () => {
      const scrollTop = window.scrollY;
      const remaining = document.documentElement.scrollHeight - window.innerHeight - scrollTop;
      const shouldShow = scrollTop > 480;
      const isNearBottom = remaining <= 160;
      setShowScrollToTop(shouldShow);
      setPinScrollToTopInline(shouldShow && isNearBottom);
    };
    updateScrollState();
    window.addEventListener('scroll', updateScrollState, { passive: true });
    return () => window.removeEventListener('scroll', updateScrollState);
  }, [showSyncDetails]);

  const normalizedPersistedSettings = useMemo(() => normalizeSettings(data.settings), [data.settings]);
  const persistedBaseline = useMemo(
    () => getLastSavedSettingsBaseline({ persisted: normalizedPersistedSettings, lastSavedDraft }),
    [normalizedPersistedSettings, lastSavedDraft]
  );
  const persistedAiProvider = getActiveAiProvider(persistedBaseline);
  const [selectedAiProvider, setSelectedAiProvider] = useState<AIProvider>(persistedAiProvider);
  const effectiveEnableInbox = getEffectiveEnableInbox(draft, runtimePlatform.isAndroid);
  const isDirty = useMemo(
    () => getSettingsDirtyState(draft, persistedBaseline, { isAndroid: runtimePlatform.isAndroid }),
    [draft, persistedBaseline, runtimePlatform.isAndroid]
  );
  const displayedAiSettings = useMemo(
    () => (selectedAiProvider === getActiveAiProvider(draft) ? draft : switchAiProvider(draft, selectedAiProvider)),
    [draft, selectedAiProvider]
  );
  const persistedDisplayedAiSettings = useMemo(
    () => (selectedAiProvider === persistedAiProvider ? persistedBaseline : switchAiProvider(persistedBaseline, selectedAiProvider)),
    [persistedBaseline, persistedAiProvider, selectedAiProvider]
  );
  const activeProvider = getActiveAiProvider(displayedAiSettings);
  const activeProfile = getActiveAiProfile(displayedAiSettings);
  const providerMeta = aiProviderMeta[activeProvider] ?? aiProviderMeta.openai;
  const {
    hasPendingChanges: hasAiPendingChanges,
    shouldShowUndo: shouldShowUndoAiChanges,
  } = useMemo(
    () =>
      getAiDraftState({
        draft,
        persisted: persistedBaseline,
        selectedProvider: selectedAiProvider,
      }),
    [draft, persistedBaseline, selectedAiProvider]
  );
  const isWebdavTestReady = useMemo(() => {
    if (!draft.webdav.enabled) return false;
    if (!draft.webdav.baseUrl?.trim()) return false;
    if (draft.webdav.authType === 'basic' && !draft.webdav.username?.trim()) return false;
    if (!draft.webdav.password?.trim()) return false;
    return true;
  }, [draft.webdav.enabled, draft.webdav.baseUrl, draft.webdav.username, draft.webdav.password, draft.webdav.authType]);

  const syncTabToUrl = (tab: TabId, mode: 'push' | 'replace') => {
    if (typeof window === 'undefined') {
      return;
    }

    const url = new URL(window.location.href);
    url.searchParams.set('tab', tab);
    if (mode === 'push') {
      window.history.pushState({ tab }, '', url);
      return;
    }
    window.history.replaceState({ tab }, '', url);
  };

  useEffect(() => {
    syncTabToUrl(activeTab, 'replace');
  }, [activeTab]);

  useEffect(() => {
    if (previousTabRef.current !== activeTab) {
      setWebdavTest({ state: 'idle', message: '' });
      setAiTest({ state: 'idle', message: '' });
      setAiFeedback(null);
      setSaveState('idle');
      setBackupFeedback(null);
      setBackupDialogError('');
      previousTabRef.current = activeTab;
    }
  }, [activeTab]);

  // 手机端 tab 栏为横向滚动条：切换后把当前项滚到中间，避免高亮胶囊留在视口外
  useEffect(() => {
    const button = activeTabButtonRef.current;
    if (!button || button.offsetParent === null) {
      return;
    }

    button.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [activeTab]);

  useEffect(() => {
    extensionApi.getRuntimePlatform().then(setRuntimePlatform).catch((error) => {
      console.error('[OptionsPage] 获取运行平台失败:', error);
    });
  }, []);

  useEffect(() => {
    setSelectedAiProvider(persistedAiProvider);
  }, [persistedAiProvider]);

  useEffect(() => {
    if (!runtimePlatform.isAndroid) {
      return;
    }

    if (shouldHydrateAndroidInboxDefault({
      isAndroid: runtimePlatform.isAndroid,
      persistedEnableInbox: data.settings.ai.enableInbox,
      draftEnableInbox: draft.ai.enableInbox,
    })) {
      onDraftChange({
        ...draft,
        ai: {
          ...draft.ai,
          enableInbox: true,
        },
      });
    }
  }, [data.settings.ai.enableInbox, draft, onDraftChange, runtimePlatform.isAndroid]);

  useEffect(() => {
    if (!lastSavedDraft) {
      return;
    }

    if (!getSettingsDirtyState(lastSavedDraft, normalizedPersistedSettings, { isAndroid: runtimePlatform.isAndroid })) {
      setLastSavedDraft(null);
    }
  }, [lastSavedDraft, normalizedPersistedSettings, runtimePlatform.isAndroid]);

  useEffect(() => {
    if (isDirty && saveState !== 'saving') {
      const nextSaveState = resolveNextSaveState({ previousSaveState: saveState, isDirty });
      if (nextSaveState !== saveState) {
        setSaveState(nextSaveState);
      }
    }
  }, [isDirty, saveState]);

  useEffect(() => {
    if (saveState !== 'saved') {
      return;
    }

    const timer = window.setTimeout(() => setSaveState('idle'), 1200);
    return () => window.clearTimeout(timer);
  }, [saveState]);

  useEffect(() => {
    if (!aiFeedback) {
      return;
    }

    const timer = window.setTimeout(() => setAiFeedback(null), 1600);
    return () => window.clearTimeout(timer);
  }, [aiFeedback]);

  useEffect(() => {
    if (webdavTest.state !== 'idle' || webdavTest.message) {
      setWebdavTest({ state: 'stale', message: optionsFeedbackText.testState.stale });
    }
  }, [draft.webdav.baseUrl, draft.webdav.username, draft.webdav.password, draft.webdav.authType, draft.webdav.enabled]);

  useEffect(() => {
    if (aiTest.state !== 'idle' || aiTest.message) {
      setAiTest({ state: 'stale', message: optionsFeedbackText.testState.stale });
    }
    setAiFeedback(null);
  }, [activeProfile.baseUrl, activeProfile.apiKey, activeProfile.model, activeProvider, draft.ai.enabled]);

  // 只有用户真正操作过页面后再挂 beforeunload，避免首次加载/刷新时
  // Chrome 报「Blocked attempt to show a 'beforeunload' confirmation panel
  // for a frame that never had a user gesture since its load」。
  const [hasUserInteracted, setHasUserInteracted] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const markInteracted = () => setHasUserInteracted(true);
    window.addEventListener('pointerdown', markInteracted, { once: true, capture: true });
    window.addEventListener('keydown', markInteracted, { once: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', markInteracted, { capture: true });
      window.removeEventListener('keydown', markInteracted, { capture: true });
    };
  }, []);

  useEffect(() => {
    if (!isDirty || !hasUserInteracted || typeof window === 'undefined') {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty, hasUserInteracted]);

  const getAiSavePayload = () => (selectedAiProvider === getActiveAiProvider(draft) ? draft : switchAiProvider(draft, selectedAiProvider));
  const getSavePayload = () => (activeTab === 'ai' ? getAiSavePayload() : draft);

  const handleUndoAiChanges = () => {
    const restoredProfile = getActiveAiProfile(persistedDisplayedAiSettings);
    handleAiSettingsChange(updateAiProfile(draft, selectedAiProvider, () => ({ ...restoredProfile })));
    setAiTest({ state: 'idle', message: '' });
    setAiFeedback({ tone: 'success', message: '已撤销当前供应商的修改。' });
  };

  const handleSave = async () => {
    try {
      setSaveState('saving');
      const nextSettings = getSavePayload();
      const result = await onSave(nextSettings);
      if (result.saved && result.serviceInitialized) {
        setLastSavedDraft(nextSettings);
        setSaveState('saved');
      } else if (result.saved && !result.serviceInitialized) {
        setLastSavedDraft(nextSettings);
        setSaveState('saved_partial');
        console.warn('[OptionsPage] 设置已保存，但服务初始化失败:', result.error);
      } else {
        console.error('[OptionsPage] 保存设置失败:', result.error);
        setSaveState('error');
      }
    } catch (error) {
      console.error('[OptionsPage] 保存设置失败:', error);
      setSaveState('error');
    }
  };

  const syncCheckTimer = useRef<number | null>(null);

  const clearTransientFeedback = () => {
    setWebdavTest({ state: 'idle', message: '' });
    setAiTest({ state: 'idle', message: '' });
    setSaveState('idle');
    setBackupFeedback(null);
    setBackupDialogError('');
    if (syncCheckTimer.current !== null) {
      window.clearTimeout(syncCheckTimer.current);
      syncCheckTimer.current = null;
    }
    setSyncCheckState('idle');
  };

  const handleRefreshStatus = async () => {
    try {
      setSyncCheckState('checking');
      const startedAt = Date.now();
      await onRefresh();
      // 请求可能比一转还快：不足的部分补齐再切成功态，否则看起来像「刚开始转就被打断」
      const remaining = SYNC_CHECK_MIN_SPIN_MS - (Date.now() - startedAt);
      if (remaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, remaining));
      }
      // 成功态停留 2 秒再回 idle：立即回退会看不清结果，永久驻留又会和绿色结论块叠成三层绿
      setSyncCheckState('success');
      if (syncCheckTimer.current !== null) {
        window.clearTimeout(syncCheckTimer.current);
      }
      syncCheckTimer.current = window.setTimeout(() => {
        syncCheckTimer.current = null;
        setSyncCheckState('idle');
      }, SYNC_CHECK_SUCCESS_HOLD_MS);
    } catch (error) {
      console.error('[OptionsPage] 刷新同步状态失败:', error);
      if (syncCheckTimer.current !== null) {
        window.clearTimeout(syncCheckTimer.current);
        syncCheckTimer.current = null;
      }
      setSyncCheckState('error');
    }
  };

  /**
   * 同步三操作共用同一条反馈策略：成功只报标题；失败统一带「见系统日志」与「重试」入口。
   * 具体文案由 app-config 提供，页面只负责把结果交给 notify。
   */
  /**
   * 同步三操作的反馈策略：成功不弹窗——同步中心自己的状态（标题、数字、完成卡、系统日志）
   * 已经把结果说完了，再弹一个「已合并」只是把用户的视线拽走。
   * 失败仍然弹窗，因为失败必须打断。
   */
  const runSyncAction = async (task: () => void | Promise<void>, messages: { failure: string }) => {
    try {
      await task();
    } catch (error) {
      console.error(`[OptionsPage] ${messages.failure}:`, error);
      const { message } = describeWebdavError(error);
      notify({
        ok: false,
        title: messages.failure,
        description: `${message}${optionsToastText.seeLogsHint ? ` ${optionsToastText.seeLogsHint}` : ''}`,
        retry: () => void runSyncAction(task, messages),
      });
    }
  };

  const handleSyncPush = () =>
    runSyncAction(onSyncPush, { failure: optionsToastText.syncPushFailed });

  /** 打开「上传到云端」二次确认 */
  const requestSyncPush = (anchor: HTMLElement) => syncPushConfirm.open(anchor);
  /** 确认后执行上传 */
  const confirmSyncPush = () => {
    syncPushConfirm.close();
    void handleSyncPush();
  };

  const handleSyncMerge = () =>
    runSyncAction(onSyncMerge, { failure: optionsToastText.syncMergeFailed });

  const handleSyncPull = () =>
    runSyncAction(onSyncPull, { failure: optionsToastText.syncPullFailed });

  /** 打开「下载到本地」二次确认 */
  const requestSyncPull = (anchor: HTMLElement) => syncPullConfirm.open(anchor);
  /** 确认后执行下载 */
  const confirmSyncPull = () => {
    syncPullConfirm.close();
    void handleSyncPull();
  };

  const requestTabChange = (nextTab: TabId) => {
    if (nextTab === activeTab) return;
    clearTransientFeedback();
    setActiveTab(nextTab);
    syncTabToUrl(nextTab, 'push');
  };

  const handleTestWebdav = async () => {
    try {
      setWebdavTest({ state: 'testing', message: optionsFeedbackText.testState.checking });
      const result = await onTestWebdav(draft);
      setWebdavTest({ state: result.ok ? 'success' : 'error', message: result.message });
    } catch (error) {
      console.error('[OptionsPage] 测试 WebDAV 连接失败:', error);
      setWebdavTest({ state: 'error', message: optionsFeedbackText.testState.genericError });
    }
  };

  const handleTestAi = async () => {
    try {
      setAiTest({ state: 'testing', message: optionsFeedbackText.testState.checking });
      const result = await onTestAi(getAiSavePayload());
      setAiTest({ state: result.ok ? 'success' : 'error', message: result.message });
    } catch (error) {
      console.error('[OptionsPage] 测试 AI 连接失败:', error);
      setAiTest({ state: 'error', message: optionsFeedbackText.testState.genericError });
    }
  };

  const handleAiSettingsChange = (nextSettings: SettingsData) => {
    const nextEnableInbox = getEffectiveEnableInbox(nextSettings, runtimePlatform.isAndroid);
    if (runtimePlatform.isAndroid && effectiveEnableInbox && !nextEnableInbox) {
      if (aiSectionRef.current) inboxDisableConfirm.open(aiSectionRef.current);
      return;
    }

    onDraftChange(nextSettings);
  };

  /** 撤销全部未保存改动：整页一份草稿，所以退回基线要整份还原 */
  const handleDiscardChanges = () => {
    onDraftChange(normalizedPersistedSettings);
    setWebdavTest({ state: 'idle', message: '' });
    setAiTest({ state: 'idle', message: '' });
    setAiFeedback({ tone: 'info', message: '' });
    setSaveState('idle');
  };

  const handleAiFieldChange = (path: OptionsFieldPath, rawValue: string | boolean) => {
    if (path === 'ai.provider') {
      setSelectedAiProvider(String(rawValue) as AIProvider);
      return;
    }

    if (path === 'ai.baseUrl' || path === 'ai.apiKey' || path === 'ai.model' || path === 'ai.openaiApiMode') {
      handleAiSettingsChange(updateAiProfileField(draft, selectedAiProvider, path, rawValue));
      return;
    }

    handleAiSettingsChange(updateSettingsByPath(draft, path, rawValue));
  };

  const getAiFieldValue = (_settings: SettingsData, path: OptionsFieldPath) => {
    if (path === 'ai.provider') {
      return selectedAiProvider;
    }

    return getOptionsFieldValue(displayedAiSettings, path);
  };

  const syncCenter = useMemo(() => getSyncCenterViewModel(data.compare), [data.compare]);
  const syncDetailItems = useMemo(() => getSyncCenterDetailItems(data.compare.differences, {
    direction: syncDetailFilter,
    nodeType: syncDetailNodeType,
    keyword: '',
    limit: syncDetailLimit,
  }), [data.compare.differences, syncDetailFilter, syncDetailNodeType, syncDetailLimit]);
  const syncDetailTotal = useMemo(() => getSyncCenterDetailItems(data.compare.differences, {
    direction: syncDetailFilter,
    nodeType: syncDetailNodeType,
    keyword: '',
    limit: Number.MAX_SAFE_INTEGER,
  }).length, [data.compare.differences, syncDetailFilter, syncDetailNodeType]);

  const filteredLogs = useMemo(() =>
    filterOptionsLogs({ logs: data.logs, level: logLevel, keyword: logKeyword }),
    [data.logs, logLevel, logKeyword]);
  const logTimelineItems = useMemo(() => filteredLogs.map(getOptionsLogPresentation), [filteredLogs]);
  const logOverview = useMemo(() => getOptionsLogsOverview(data.logs), [data.logs]);
  const logEmptyMessage = useMemo(() => getOptionsLogsEmptyMessage({ keyword: logKeyword, level: logLevel }), [logKeyword, logLevel]);
  const logFooterLabel = formatToastText(optionsLogsMeta.footerSummaryTemplate, {
    days: LOG_RETENTION_DAYS,
    count: MAX_LOG_COUNT,
    shown: logTimelineItems.length,
    total: logOverview.totalCount,
  });
  const logLevelOptions = getOptionsLogLevelOptions();
  const hasLogFilters = logKeyword.trim().length > 0 || logLevel !== 'all';
  const logLevelLabel = logLevel === 'all'
    ? null
    : logLevelOptions.find((option) => option.value === logLevel)?.label ?? null;
  // 筛选生效时在列表上方显示一行摘要，避免「类型变了但列表没变」时无法判断筛选是否生效
  const logFilterSummary = hasLogFilters
    ? formatToastText(optionsLogsMeta.filterSummaryTemplate, {
      filter: describeLogFilters({ levelLabel: logLevelLabel, keyword: logKeyword }),
      count: logTimelineItems.length,
    })
    : '';
  // 构建标记：界面上一眼确认当前页面运行的是哪一次构建
  const buildStampLabel = formatToastText(optionsLogsMeta.buildStampTemplate, {
    version: getExtensionVersion(),
    stamp: BUILD_STAMP,
  });
  const logFooterText = `${logFooterLabel} · ${buildStampLabel}`;
  const cloudFormSchema = getOptionsFormSchema('cloud');
  const aiFormSchema = getOptionsFormSchema('ai');
  const isAiTestReady = useMemo(() => {
    if (!providerMeta.supported) return false;
    if (activeProvider === 'azure' && !activeProfile.baseUrl?.trim()) return false;
    if (activeProvider !== 'ollama' && !activeProfile.apiKey?.trim()) return false;
    if (!activeProfile.model?.trim()) return false;
    return true;
  }, [activeProvider, activeProfile.baseUrl, activeProfile.apiKey, activeProfile.model, providerMeta.supported]);
  // 「变更时同步」关闭时，延迟与只提示两项必须置灰：改了对行为没有任何影响
  const cloudDisabledState = useMemo(
    () => ({
      webdavEnabled: draft.webdav.enabled,
      scheduledSyncEnabled: draft.general.scheduledSyncEnabled,
      autoPushOnChange: draft.general.autoPushOnChange,
    }),
    [draft.webdav.enabled, draft.general.scheduledSyncEnabled, draft.general.autoPushOnChange]
  );
  const computedCloudFormSchema = useMemo(() => {
    const bearer = draft.webdav.authType === 'bearer';
    const withState = (field: OptionsFormFieldSchema): OptionsFormFieldSchema => {
      const disabled = resolveCloudFieldDisabled(field.path, cloudDisabledState);
      // Bearer 模式下「用户名/密码」改叫令牌，避免用户在两套叫法之间猜
      if (field.path === 'webdav.username') {
        return {
          ...field,
          label: bearer ? optionsCloudFieldMeta.tokenLabel : optionsCloudFieldMeta.usernameLabel,
          description: bearer ? 'Bearer 模式下可留空。' : field.description,
          disabled,
        };
      }
      if (field.path === 'webdav.password') {
        return { ...field, label: bearer ? optionsCloudFieldMeta.tokenLabel : optionsCloudFieldMeta.passwordLabel, disabled };
      }
      return { ...field, disabled };
    };

    return cloudFormSchema.map((row) => (row.kind === 'field'
      ? { ...row, field: withState(row.field) }
      : { ...row, fields: row.fields.map(withState) }));
  }, [cloudFormSchema, cloudDisabledState, draft.webdav.authType]);
  const computedAiFormSchema = useMemo(
    () =>
      aiFormSchema.map((row) => {
        if (row.kind === 'field') {
          return {
            ...row,
            field: {
              ...row.field,
              disabled: row.field.path === 'ai.enabled' ? false : !draft.ai.enabled,
            },
          };
        }

        return {
          ...row,
          fields: row.fields.map((field) => {
            if (field.path === 'ai.baseUrl') {
              return {
                ...field,
                description: providerMeta.baseUrlDescription,
                placeholder: providerMeta.baseUrlPlaceholder,
                disabled: !providerMeta.supported,
              };
            }

            if (field.path === 'ai.apiKey') {
              return {
                ...field,
                label: providerMeta.apiKeyLabel,
                description: providerMeta.apiKeyDescription,
                disabled: !providerMeta.supported,
              };
            }

            if (field.path === 'ai.model') {
              return {
                ...field,
                description: providerMeta.modelDescription,
                placeholder: providerMeta.modelPlaceholder,
                disabled: !providerMeta.supported,
              };
            }

            return {
              ...field,
              disabled: !providerMeta.supported,
            };
          }),
        };
      }),
    [aiFormSchema, providerMeta, draft.ai.enabled]
  );
  const cloudSection = getOptionsSectionActions('cloud', { testWebdav: handleTestWebdav, saveCloud: handleSave });
  const aiSection = getOptionsSectionActions('ai', { testAi: handleTestAi, saveAi: handleSave });
  const backupSection = getOptionsSectionActions('backup', { createBackup: onCreateBackup, saveBackup: handleSave });
  const handleResetLogFilters = () => {
    setLogLevel('all');
    setLogKeyword('');
  };
  const logsSection = getOptionsSectionActions('logs', {
    clearLogs: onClearLogs,
  });
  // 清空日志的确认与执行在工具栏按钮上单独绑定（需要按钮作为弹窗锚点）
  const clearLogAction = logsSection.headerActions.find((action) => action.key === 'clearLogs');
  const confirmClearLogs = () => {
    const count = data.logs.length;
    clearLogsConfirm.close();
    onClearLogs();
    pushToast({
      title: optionsToastText.clearLogsSuccess,
      description: formatToastText(optionsToastText.countDetail, { count }),
      tone: 'success',
    });
  };
  const handleRestoreClick = (filename: string, anchor: HTMLElement) => {
    setBackupDialogError('');
    backupConfirm.open(anchor, { type: 'restore', filename });
  };

  const handleDeleteClick = (filename: string, anchor: HTMLElement) => {
    setBackupDialogError('');
    backupConfirm.open(anchor, { type: 'delete', filename });
  };

  const handleToggleBackupPermanent = async (filename: string, permanent: boolean) => {
    try {
      if (!extensionApi.setBackupPermanent) {
        throw new Error('当前版本不支持永久保留备份');
      }
      await extensionApi.setBackupPermanent(filename, permanent);
      await loadCloudBackups();
    } catch (error) {
      console.error('[OptionsPage] 更新备份永久保留状态失败:', error);
      pushToast({
        title: optionsToastText.permanentFailed,
        description: optionsToastText.seeLogsHint,
        tone: 'error',
        action: { label: optionsToastText.retryLabel, onClick: () => void handleToggleBackupPermanent(filename, permanent) },
      });
    }
  };

  const clearBackupRefreshTimers = () => {
    backupRefreshTimers.current.forEach((timer) => window.clearTimeout(timer));
    backupRefreshTimers.current = [];
  };

  const scheduleBackupRefreshTimer = (callback: () => void, delayMs: number) => {
    const timer = window.setTimeout(() => {
      backupRefreshTimers.current = backupRefreshTimers.current.filter((id) => id !== timer);
      callback();
    }, delayMs);
    backupRefreshTimers.current.push(timer);
  };

  /**
   * 读取云端备份列表。
   * @param options.feedback 为 true 时驱动「刷新」按钮的四态流程：转圈（至少 {@link BACKUP_REFRESH_MIN_SPIN_MS}）
   *   →「已更新」→ 归位；失败时进入错误态并保留上一次的列表。
   * @returns 最新列表；请求失败返回 null。
   */
  const loadCloudBackups = async ({ feedback = false }: { feedback?: boolean } = {}): Promise<CloudBackupItem[] | null> => {
    if (!isCloudReady) return null;

    const seq = ++backupLoadSeq.current;
    if (feedback) {
      clearBackupRefreshTimers();
      setBackupRefreshPhase('loading');
    }

    const startedAt = Date.now();
    setCloudBackupsLoading(true);
    // 请求耗时可能短于最短转圈时长：不足的部分用定时器补齐再切换状态
    const settlePhase = (phase: Exclude<BackupRefreshPhase, 'idle' | 'loading'>) => {
      const remaining = Math.max(0, BACKUP_REFRESH_MIN_SPIN_MS - (Date.now() - startedAt));
      scheduleBackupRefreshTimer(() => {
        setBackupRefreshPhase(phase);
        if (phase === 'success') {
          scheduleBackupRefreshTimer(() => setBackupRefreshPhase('idle'), BACKUP_REFRESH_SUCCESS_HOLD_MS);
        }
      }, remaining);
    };

    try {
      const list = await extensionApi.listBackups();
      if (seq !== backupLoadSeq.current) return null;
      setCloudBackups(list);
      setBackupLoadError('');
      setBackupLastUpdatedAt(new Date());
      // 后台加载（自动进入 tab、创建/删除后）成功后把按钮复位，避免残留上一次的重试态
      if (feedback) {
        settlePhase('success');
      } else {
        setBackupRefreshPhase('idle');
      }
      return list;
    } catch (error) {
      if (seq !== backupLoadSeq.current) return null;
      console.error('[OptionsPage] 加载云端备份列表失败:', error);
      setBackupLoadError(optionsBackupMeta.loadFailedMessage);
      if (feedback) {
        settlePhase('error');
      } else {
        setBackupRefreshPhase('error');
      }
      return null;
    } finally {
      if (seq === backupLoadSeq.current) setCloudBackupsLoading(false);
    }
  };

  const confirmBackupAction = async () => {
    const action = backupConfirm.payload;
    if (!action || backupSubmitting) return;
    setBackupSubmitting(true);
    setBackupDialogError('');
    try {
      if (action.type === 'restore') {
        setRestoreProgress(null);
        await onRestoreBackup(action.filename, (progress) => setRestoreProgress(progress));
        setRestoredBackupFilename(action.filename);
        window.setTimeout(() => setRestoredBackupFilename(null), 1800);
        pushToast({
          title: optionsToastText.restoreSuccess,
          description: formatToastText(optionsToastText.filenameDetail, { filename: action.filename }),
          tone: 'success',
        });
      } else {
        setRemovingBackupFilename(action.filename);
        await onDeleteBackup(action.filename);
        window.setTimeout(() => {
          setRemovingBackupFilename(null);
          loadCloudBackups();
        }, 180);
        pushToast({
          title: optionsToastText.deleteSuccess,
          description: formatToastText(optionsToastText.filenameDetail, { filename: action.filename }),
          tone: 'success',
        });
      }
      backupConfirm.close();
    } catch (error) {
      console.error('[OptionsPage] 备份操作失败:', error);
      const { message } = describeWebdavError(error);
      setBackupDialogError(
        action.type === 'restore' ? `恢复备份失败：${message}` : `删除备份失败：${message}`
      );
    } finally {
      setRestoreProgress(null);
      setBackupSubmitting(false);
    }
  };

  const handleExportConfigBackup = async (): Promise<string | null> => {
    if (configBackupBusy) return null;
    // 导出是本地同步操作，很快完成，不进入 busy 动画，避免按钮闪一下
    try {
      const file = await onExportConfigBackup(configBackupScope, draft);
      pushToast({ title: optionsToastText.configBackupExported, tone: 'success' });
      return file;
    } catch (error) {
      console.error('[OptionsPage] 导出配置备份失败:', error);
      pushToast({ title: optionsToastText.configBackupFailed, tone: 'error' });
      return null;
    }
  };

  const handleInspectConfigBackupFile = async (text: string) => {
    try {
      return await onInspectConfigBackupFile(text);
    } catch (error) {
      console.error('[OptionsPage] 读取备份文件失败:', error);
      return null;
    }
  };

  const handleImportConfigBackupFile = async (text: string) => {
    if (configBackupBusy) return;
    setConfigBackupBusy('import');
    try {
      const summary = await onImportConfigBackupFile(text);
      if (!summary) return;
      pushToast({
        title: formatToastText(optionsToastText.configBackupImported, { count: String(summary.bookmarkCount) }),
        tone: 'success',
      });
    } catch (error) {
      console.error('[OptionsPage] 导入配置备份失败:', error);
      pushToast({
        title: error instanceof Error ? error.message : optionsToastText.configBackupImportFailed,
        tone: 'error',
      });
    } finally {
      setConfigBackupBusy(null);
    }
  };


  const handleClearLocalBookmarks = async () => {
    if (clearBookmarksBusy) return;
    clearBookmarksConfirm.close();
    setClearBookmarksBusy(true);
    try {
      const result = await onClearLocalBookmarks();
      if (!result) return;
      pushToast({
        title: optionsToastText.bookmarksCleared,
        description: formatToastText(optionsToastText.countDetail, { count: String(result.removed) }),
        tone: 'success',
      });
    } catch (error) {
      console.error('[OptionsPage] 清空本地书签失败:', error);
      pushToast({ title: optionsToastText.bookmarksClearFailed, tone: 'error' });
    } finally {
      setClearBookmarksBusy(false);
    }
  };

  const isCloudReady = useMemo(() => isWebdavConfigurationComplete(data.settings), [data.settings]);
  const areCloudActionsAvailable = isCloudReady && data.compare.status !== 'remote_error';
  const cloudActionsDisabledTitle = !isCloudReady
    ? '请先完成 WebDAV 配置后再执行此操作'
    : data.compare.status === 'remote_error'
      ? '当前云端连接异常，请先修复 WebDAV 连接后再执行此操作'
      : undefined;

  useEffect(() => {
    if (activeTab === 'backup' && isCloudReady) {
      loadCloudBackups();
    }
  }, [activeTab, isCloudReady]);

  useEffect(
    () => () => {
      backupRefreshTimers.current.forEach((timer) => window.clearTimeout(timer));
      backupRefreshTimers.current = [];
      if (syncCheckTimer.current !== null) {
        window.clearTimeout(syncCheckTimer.current);
        syncCheckTimer.current = null;
      }
    },
    []
  );

  const confirmDisableInbox = () => {
    onDraftChange({
      ...draft,
      ai: {
        ...draft.ai,
        enableInbox: false,
      },
    });
    inboxDisableConfirm.close();
  };

  const handleCreateBackup = async () => {
    try {
      setBackupFeedback(null);
      await onCreateBackup();
      const backups = await loadCloudBackups();
      const createdFilename = backups?.[0]?.filename ?? null;
      setLatestBackupFilename(createdFilename);
      if (createdFilename) {
        window.setTimeout(() => setLatestBackupFilename(null), 1800);
        pushToast({
          title: optionsToastText.createBackupSuccess,
          description: formatToastText(optionsToastText.filenameDetail, { filename: createdFilename }),
          tone: 'success',
        });
      }
    } catch (error) {
      console.error('[OptionsPage] 创建备份失败:', error);
      setBackupFeedback({ tone: 'error', message: `创建备份失败：${describeWebdavError(error).message}` });
    }
  };

  /** 分区内只显示连接测试结果：保存状态已上移到页头，同一件事不在两处出现 */
  const cloudFeedback = getOptionsActionFeedback({
    testState: webdavTest.state,
    testMessage: webdavTest.message,
  });
  /** 页头保存按钮：整页一个动作，各分区不再各挂一个 */
  const pageSave = getPageSaveAction({ saveState, isDirty });
  const activeTabMeta = optionsTabMeta[activeTab];
  const syncCheckFeedback = getSyncCheckFeedback(syncCheckState);


  return {
    ...props,
    activeProfile,
    activeProvider,
    activeTab,
    activeTabButtonRef,
    aiFeedback,
    aiFormSchema,
    aiSection,
    aiSectionRef,
    aiTest,
    areCloudActionsAvailable,
    backupConfirm,
    backupDialogError,
    backupFeedback,
    backupLastUpdatedAt,
    backupLoadError,
    backupLoadSeq,
    backupRefreshPhase,
    backupRefreshTimers,
    backupSection,
    backupSubmitting,
    restoreProgress,
    buildStampLabel,
    clearBackupRefreshTimers,
    clearLogAction,
    clearLogsConfirm,
    clearTransientFeedback,
    cloudActionsDisabledTitle,
    cloudBackups,
    cloudBackupsLoading,
    configBackupScope,
    configBackupBusy,
    setConfigBackupScope,
    handleExportConfigBackup,
    handleImportConfigBackupFile,
    handleInspectConfigBackupFile,
    clearBookmarksConfirm,
    clearBookmarksBusy,
    handleClearLocalBookmarks,
    cloudFeedback,
    cloudFormSchema,
    cloudSection,
    pageSave,
    activeTabMeta,
    computedAiFormSchema,
    computedCloudFormSchema,
    confirmBackupAction,
    confirmClearLogs,
    confirmDisableInbox,
    displayedAiSettings,
    effectiveEnableInbox,
    filteredLogs,
    getAiFieldValue,
    getAiSavePayload,
    getSavePayload,
    handleAiFieldChange,
    handleDiscardChanges,
    handleAiSettingsChange,
    handleCreateBackup,
    handleDeleteClick,
    handleRefreshStatus,
    handleResetLogFilters,
    handleRestoreClick,
    handleSave,
    handleSyncMerge,
    handleSyncPull,
    confirmSyncPush,
    requestSyncPush,
    syncPushConfirm,
    confirmSyncPull,
    requestSyncPull,
    syncPullConfirm,
    handleTestAi,
    handleTestWebdav,
    handleToggleBackupPermanent,
    handleUndoAiChanges,
    hasAiPendingChanges,
    hasLogFilters,
    inboxDisableConfirm,
    isAiTestReady,
    isCloudReady,
    isDirty,
    isWebdavTestReady,
    lastSavedDraft,
    latestBackupFilename,
    loadCloudBackups,
    logEmptyMessage,
    logFilterSummary,
    logFooterLabel,
    logFooterText,
    logKeyword,
    logLevel,
    logLevelLabel,
    logLevelOptions,
    logOverview,
    logTimelineItems,
    logsSection,
    normalizedPersistedSettings,
    persistedAiProvider,
    persistedBaseline,
    persistedDisplayedAiSettings,
    pinScrollToTopInline,
    previousTabRef,
    providerMeta,
    removingBackupFilename,
    requestTabChange,
    resolveTabFromLocation,
    restoredBackupFilename,
    runSyncAction,
    runtimePlatform,
    saveState,
    scheduleBackupRefreshTimer,
    selectedAiProvider,
    setActiveTab,
    setAiFeedback,
    setAiTest,
    setBackupDialogError,
    setBackupFeedback,
    setBackupLastUpdatedAt,
    setBackupLoadError,
    setBackupRefreshPhase,
    setBackupSubmitting,
    setCloudBackups,
    setCloudBackupsLoading,
    setLastSavedDraft,
    setLatestBackupFilename,
    setLogKeyword,
    setLogLevel,
    setPinScrollToTopInline,
    setRemovingBackupFilename,
    setRestoredBackupFilename,
    setRuntimePlatform,
    setSaveState,
    setSelectedAiProvider,
    setShowEncryptionPassword,
    setShowScrollToTop,
    setShowSyncDetails,
    setSyncCheckState,
    setSyncDetailFilter,
    setSyncDetailLimit,
    setSyncDetailNodeType,
    setWebdavTest,
    shouldShowUndoAiChanges,
    showEncryptionPassword,
    showScrollToTop,
    showSyncDetails,
    syncCenter,
    syncCheckFeedback,
    syncCheckState,
    syncDetailFilter,
    syncDetailItems,
    syncDetailLimit,
    syncDetailNodeType,
    syncDetailTotal,
    syncDetailsTopRef,
    syncTabToUrl,
    webdavTest,
  };
};

export type OptionsPageState = ReturnType<typeof useOptionsPageState>;
