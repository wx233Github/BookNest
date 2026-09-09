import { AlertCircle, Check, CircleAlert, Eye, EyeOff, Info, Loader2, Lock, History, Pin, RefreshCw, Trash2, ArrowDownToLine, ArrowLeft, ArrowUp, ChevronDown, FilePlus2, FolderMinus, GitMerge, ListFilter, PencilLine, Search, ShieldCheck, TriangleAlert, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { defaultSettings } from '@/lib/dashboard-defaults';
import { getActiveAiProfile, getActiveAiProvider, normalizeAiSettings, switchAiProvider, updateAiProfile } from '@/lib/ai-settings';
import { getAiDraftState } from '@/lib/ai-draft-state';
import {
  optionsBackupMeta,
  aiProviderMeta,
  optionsCloudFieldMeta,
  optionsFeedbackText,
  optionsLogsMeta,
  optionsNavItems,
  type OptionsTabId,
} from '@/lib/app-config';
import { extensionApi, type ConnectionTestResult } from '@/lib/extension';
import type { DashboardData, SettingsData } from '@/lib/dashboard-types';
import type { AIProvider } from '@/core/types/settings';
import type { OptionsFieldPath } from '@/lib/app-config';
import {
  getLastSavedSettingsBaseline,
  getOptionsSectionActions,
  getOptionsFormSchema,
  getOptionsLogLevelOptions,
  getOptionsLogPresentation,
  filterOptionsLogs,
  getOptionsLogsEmptyMessage,
  getOptionsLogsOverview,
  getOptionsSaveFeedback,
  getSettingsDirtyState,
  resolveNextSaveState,
  shouldHydrateAndroidInboxDefault,
  getOptionsFieldValue,
  isWebdavConfigurationComplete,
  updateSettingsByPath,
} from '@/lib/view-models';
import { getSyncCenterDetailItems, getSyncCenterViewModel } from '@/lib/sync-center-view-model';
import { cn, formatRelative, formatTime } from '@/lib/utils';
import { LOG_RETENTION_DAYS, MAX_LOG_COUNT } from '@/lib/logs';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/components/section-card';
import { OptionsActionButtons, OptionsFormRenderer } from '@/components/options-form-renderer';
import { SectionTable } from '@/components/section-table';
import { BrandMark } from '@/components/brand-mark';
import { TableCell, TableRow } from '@/components/ui/table';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FieldRow } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import { OptionsAiSection } from '@/components/options-ai-section';
import { LogFeedItem } from '@/components/logs/log-feed-item';

type TabId = OptionsTabId;

const normalizeSettings = (settings: SettingsData): SettingsData => ({
  ...defaultSettings,
  ...settings,
  general: { ...defaultSettings.general, ...settings.general },
  webdav: { ...defaultSettings.webdav, ...settings.webdav },
  ai: normalizeAiSettings({ ...defaultSettings.ai, ...settings.ai }),
});

const getEffectiveEnableInbox = (settings: SettingsData, isAndroid: boolean) =>
  isAndroid ? settings.ai.enableInbox !== false : settings.ai.enableInbox === true;

export function OptionsPage({
  data,
  isBootstrapping = false,
  draft,
  loading,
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
  onTestWebdav,
  onTestAi,
}: {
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
  onRestoreBackup: (filename: string) => Promise<void>;
  onDeleteBackup: (filename: string) => Promise<void>;
  onClearLogs: () => void;
  onTestWebdav: (value: SettingsData) => Promise<ConnectionTestResult>;
  onTestAi: (value: SettingsData) => Promise<ConnectionTestResult>;
}) {
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'saved_partial' | 'error'>('idle');
  const [webdavTest, setWebdavTest] = useState<{ state: 'idle' | 'testing' | 'success' | 'error' | 'stale'; message: string }>(
    { state: 'idle', message: '' }
  );
  const [aiTest, setAiTest] = useState<{ state: 'idle' | 'testing' | 'success' | 'error' | 'stale'; message: string }>({
    state: 'idle',
    message: '',
  });
  const [aiFeedback, setAiFeedback] = useState<{ tone: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [inboxDisableConfirmOpen, setInboxDisableConfirmOpen] = useState(false);
  const [backupAction, setBackupAction] = useState<{ type: 'restore' | 'delete'; filename: string; open: boolean } | null>(null);
  const [backupSubmitting, setBackupSubmitting] = useState(false);
  const [backupDialogError, setBackupDialogError] = useState('');
  const [backupFeedback, setBackupFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [latestBackupFilename, setLatestBackupFilename] = useState<string | null>(null);
  const [restoredBackupFilename, setRestoredBackupFilename] = useState<string | null>(null);
  const [removingBackupFilename, setRemovingBackupFilename] = useState<string | null>(null);
  const [cloudBackups, setCloudBackups] = useState<{ filename: string; createdAt: string; size?: number; permanent?: boolean }[] | null>(null);
  const [cloudBackupsLoading, setCloudBackupsLoading] = useState(false);
  const [showEncryptionPassword, setShowEncryptionPassword] = useState(false);
  const [syncCheckState, setSyncCheckState] = useState<'idle' | 'checking' | 'success' | 'error'>('idle');
  const [showSyncDetails, setShowSyncDetails] = useState(false);
  const [showMoreSyncActions, setShowMoreSyncActions] = useState(false);
  const [syncDetailFilter, setSyncDetailFilter] = useState<'all' | 'local' | 'remote'>('all');
  const [syncDetailNodeType, setSyncDetailNodeType] = useState<'all' | 'bookmark' | 'folder'>('all');
  const [syncDetailLimit, setSyncDetailLimit] = useState(30);
  const [showSyncTypeFilter, setShowSyncTypeFilter] = useState(false);
  const [showScrollToTop, setShowScrollToTop] = useState(false);
  const [pinScrollToTopInline, setPinScrollToTopInline] = useState(false);
  const syncDetailsTopRef = useRef<HTMLDivElement>(null);
  const [runtimePlatform, setRuntimePlatform] = useState<{ os: string | null; isAndroid: boolean }>({ os: null, isAndroid: false });
  const [lastSavedDraft, setLastSavedDraft] = useState<SettingsData | null>(null);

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
  const [logViewMode, setLogViewMode] = useState<'overview' | 'timeline'>('overview');
  const [resetAnimating, setResetAnimating] = useState(false);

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

  useEffect(() => {
    if (!isDirty || typeof window === 'undefined') {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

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

  const clearTransientFeedback = () => {
    setWebdavTest({ state: 'idle', message: '' });
    setAiTest({ state: 'idle', message: '' });
    setSaveState('idle');
    setBackupFeedback(null);
    setBackupDialogError('');
  };

  const handleRefreshStatus = async () => {
    try {
      setSyncCheckState('checking');
      await onRefresh();
      setSyncCheckState('success');
      window.setTimeout(() => setSyncCheckState('idle'), 1200);
    } catch (error) {
      console.error('[OptionsPage] 刷新同步状态失败:', error);
      setSyncCheckState('error');
    }
  };

  const handleSyncPush = async () => {
    try {
      await onSyncPush();
    } catch (error) {
      console.error('[OptionsPage] 上传到云端失败:', error);
    }
  };

  const handleSyncMerge = async () => {
    try {
      await onSyncMerge();
    } catch (error) {
      console.error('[OptionsPage] 合并同步失败:', error);
    }
  };

  const handleSyncPull = async () => {
    try {
      await onSyncPull();
    } catch (error) {
      console.error('[OptionsPage] 下载到本地失败:', error);
    }
  };

  const requestTabChange = (nextTab: TabId) => {
    if (nextTab === activeTab) return;
    clearTransientFeedback();
    setActiveTab(nextTab);
    syncTabToUrl(nextTab, 'push');
    setLogViewMode('overview');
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
      setInboxDisableConfirmOpen(true);
      return;
    }

    onDraftChange(nextSettings);
  };

  const handleAiFieldChange = (path: OptionsFieldPath, rawValue: string | boolean) => {
    if (path === 'ai.provider') {
      setSelectedAiProvider(String(rawValue) as AIProvider);
      return;
    }

    if (path === 'ai.baseUrl' || path === 'ai.apiKey' || path === 'ai.model' || path === 'ai.openaiApiMode') {
      handleAiSettingsChange(
        updateAiProfile(draft, selectedAiProvider, (profile) => ({
          ...profile,
          ...(path === 'ai.baseUrl' ? { baseUrl: String(rawValue) } : {}),
          ...(path === 'ai.apiKey' ? { apiKey: String(rawValue) } : {}),
          ...(path === 'ai.model' ? { model: String(rawValue) } : {}),
          ...(path === 'ai.openaiApiMode' ? { openaiApiMode: String(rawValue) as NonNullable<SettingsData['ai']['openaiApiMode']> } : {}),
        }))
      );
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
  const logOverview = useMemo(() => getOptionsLogsOverview(data.logs, filteredLogs.length), [data.logs, filteredLogs.length]);
  const logEmptyMessage = useMemo(() => getOptionsLogsEmptyMessage({ keyword: logKeyword, level: logLevel }), [logKeyword, logLevel]);

  const recentAlerts = useMemo(() => {
    return data.logs
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, 3);
  }, [data.logs]);
  const logLevelOptions = getOptionsLogLevelOptions();
  const cloudFormSchema = getOptionsFormSchema('cloud');
  const aiFormSchema = getOptionsFormSchema('ai');
  const isAiTestReady = useMemo(() => {
    if (!providerMeta.supported) return false;
    if (activeProvider === 'azure' && !activeProfile.baseUrl?.trim()) return false;
    if (activeProvider !== 'ollama' && !activeProfile.apiKey?.trim()) return false;
    if (!activeProfile.model?.trim()) return false;
    return true;
  }, [activeProvider, activeProfile.baseUrl, activeProfile.apiKey, activeProfile.model, providerMeta.supported]);
  const computedCloudFormSchema = useMemo(
    () =>
      cloudFormSchema.map((row) => {
        if (row.kind === 'field') {
          return {
            ...row,
            field: {
              ...row.field,
              disabled: row.field.path === 'webdav.enabled' ? false : !draft.webdav.enabled,
            },
          };
        }

        return {
          ...row,
          fields: row.fields.map((field) => {
            if (field.path === 'webdav.username') {
              return {
                ...field,
                label: draft.webdav.authType === 'bearer' ? optionsCloudFieldMeta.tokenLabel : optionsCloudFieldMeta.usernameLabel,
                description: draft.webdav.authType === 'bearer' ? 'Bearer 模式下可留空。' : field.description,
                disabled: !draft.webdav.enabled,
              };
            }

            if (field.path === 'webdav.password') {
              return {
                ...field,
                label: draft.webdav.authType === 'bearer' ? optionsCloudFieldMeta.tokenLabel : optionsCloudFieldMeta.passwordLabel,
                disabled: !draft.webdav.enabled,
              };
            }

            if (field.path === 'general.syncStrategy') {
              return {
                ...field,
                disabled: !draft.webdav.enabled || !draft.general.scheduledSyncEnabled,
              };
            }

            if (field.path === 'general.syncIntervalMinutes') {
              return {
                ...field,
                disabled: !draft.webdav.enabled || !draft.general.scheduledSyncEnabled,
              };
            }

            return {
              ...field,
              disabled: !draft.webdav.enabled,
            };
          }),
        };
      }),
    [cloudFormSchema, draft.general.scheduledSyncEnabled, draft.webdav.enabled, draft.webdav.authType]
  );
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
  const logsSection = getOptionsSectionActions('logs', {
    clearLogs: onClearLogs,
    resetLogs: () => {
      setLogLevel('all');
    },
  });
  const resetLogAction = logsSection.footerActions.find((action) => action.key === 'resetLogs');
  const handleRestoreClick = (filename: string) => {
    setBackupDialogError('');
    setBackupAction({ type: 'restore', filename, open: true });
  };

  const handleDeleteClick = (filename: string) => {
    setBackupDialogError('');
    setBackupAction({ type: 'delete', filename, open: true });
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
      setBackupDialogError('更新备份保留状态失败，请重试或查看日志。');
    }
  };

  const loadCloudBackups = async (): Promise<{ filename: string; createdAt: string; size?: number }[] | null> => {
    if (!isCloudReady) return null;
    try {
      setCloudBackupsLoading(true);
      const list = await extensionApi.listBackups();
      setCloudBackups(list);
      return list;
    } catch {
      setCloudBackups(null);
      return null;
    } finally {
      setCloudBackupsLoading(false);
    }
  };

  const confirmBackupAction = async () => {
    if (!backupAction || backupSubmitting) return;
    setBackupSubmitting(true);
    setBackupDialogError('');
    try {
      if (backupAction.type === 'restore') {
        await onRestoreBackup(backupAction.filename);
        setRestoredBackupFilename(backupAction.filename);
        window.setTimeout(() => setRestoredBackupFilename(null), 1800);
      } else {
        setRemovingBackupFilename(backupAction.filename);
        await onDeleteBackup(backupAction.filename);
        window.setTimeout(() => {
          setRemovingBackupFilename(null);
          loadCloudBackups();
        }, 180);
      }
      setBackupAction(null);
    } catch (error) {
      console.error('[OptionsPage] 备份操作失败:', error);
      setBackupDialogError(backupAction.type === 'restore' ? '恢复备份失败，请重试或查看日志。' : '删除备份失败，请重试或查看日志。');
    } finally {
      setBackupSubmitting(false);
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

  const confirmDisableInbox = () => {
    onDraftChange({
      ...draft,
      ai: {
        ...draft.ai,
        enableInbox: false,
      },
    });
    setInboxDisableConfirmOpen(false);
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
      }
    } catch (error) {
      console.error('[OptionsPage] 创建备份失败:', error);
      setBackupFeedback({ tone: 'error', message: '创建备份失败，请重试或查看日志。' });
    }
  };

  return (
      <div className="min-h-screen bg-muted text-foreground lg:min-h-screen lg:h-auto">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-4 py-4 lg:min-h-screen lg:flex-row lg:gap-6 lg:px-6 lg:py-8">
        <aside className="hidden w-56 shrink-0 lg:block">
          <div className="mb-6 flex items-center gap-3 px-1 text-sm font-semibold text-foreground/80">
            <BrandMark />
          </div>
          <nav className="space-y-1">
             {optionsNavItems.map((item) => (
              <Button
                key={item.id}
                onClick={() => requestTabChange(item.id)}
                variant="ghost"
                size="sm"
                className={cn(
                    'w-full justify-start gap-3 rounded-md px-3 py-2 text-sm font-semibold',

                  activeTab === item.id
                    ? 'bg-card text-foreground shadow-sm ring-1 ring-border'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                )}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Button>
            ))}
          </nav>
        </aside>

        <main className={cn('flex min-h-0 flex-1 flex-col', activeTab === 'logs' ? 'overflow-hidden' : '')}>
          <div className="lg:hidden">
            <div className="mb-3 flex items-center gap-3 px-1 text-sm font-semibold text-foreground/80">
              <BrandMark compact />
            </div>
            <div className="options-tab-scroll -mx-1 overflow-x-auto pb-1">
              <nav className="flex min-w-max items-center gap-2 px-1">
                {optionsNavItems.map((item) => (
                  <Button
                    key={item.id}
                    onClick={() => requestTabChange(item.id)}
                    variant="ghost"
                    size="sm"
                    className={cn(
                      'h-9 shrink-0 rounded-full border px-3 text-sm font-semibold',
                      activeTab === item.id
                        ? 'border-border bg-card text-foreground shadow-sm'
                        : 'border-transparent bg-background/70 text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                    )}
                  >
                    <item.icon className="mr-1.5 h-4 w-4" />
                    {item.label}
                  </Button>
                ))}
              </nav>
            </div>
          </div>

          <div className={cn('min-h-0 flex-1 pt-4', activeTab === 'logs' ? 'overflow-hidden' : 'overflow-visible lg:overflow-y-auto')}>
          {activeTab === 'dashboard' ? <SectionCard>
            {isBootstrapping ? (
              <div className="space-y-4"><Skeleton className="h-16 w-full" /><Skeleton className="h-28 w-full" /></div>
            ) : showSyncDetails ? (
              <div ref={syncDetailsTopRef}>
                <button onClick={() => setShowSyncDetails(false)} className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground"><ArrowLeft className="h-4 w-4" />返回同步中心</button>
                <div className="flex items-start justify-between gap-3"><div><div className="text-base font-semibold text-foreground">差异详情</div><p className="mt-1 text-xs leading-5 text-muted-foreground">用于确认同步影响范围，不需要逐项处理。</p></div><div className="relative shrink-0"><Button variant={syncDetailNodeType === 'all' ? 'ghost' : 'secondary'} size="icon" className="h-9 w-9" onClick={() => setShowSyncTypeFilter((open) => !open)} title="筛选书签或文件夹" aria-label="筛选书签或文件夹"><ListFilter className="h-4 w-4" /></Button>{showSyncTypeFilter ? <div className="absolute right-0 top-10 z-20 w-32 rounded-lg border border-border bg-card p-1 shadow-md">{([{ id: 'all', label: '全部类型' }, { id: 'bookmark', label: '书签' }, { id: 'folder', label: '文件夹' }] as const).map((type) => <button key={type.id} className={cn('block w-full rounded-md px-3 py-2 text-left text-sm font-medium', syncDetailNodeType === type.id ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground')} onClick={() => { setSyncDetailNodeType(type.id); setSyncDetailLimit(30); setShowSyncTypeFilter(false); }}>{type.label}</button>)}</div> : null}</div></div>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  {([{ id: 'all', label: `全部 ${data.compare.differences.length}` }, { id: 'local', label: `本地新增 ${syncCenter.localCount}` }, { id: 'remote', label: `云端独有 ${syncCenter.remoteCount}` }] as const).map((filter) => <Button key={filter.id} variant={syncDetailFilter === filter.id ? 'default' : 'secondary'} size="sm" className="min-w-0 px-2" onClick={() => { setSyncDetailFilter(filter.id); setSyncDetailLimit(30); }}>{filter.label}</Button>)}
                </div>
                    <div className="mt-3 divide-y divide-border/50 pb-4">
                  {syncDetailItems.map((diff) => {
                    const isLocal = diff.type === 'added';
                    const isFolder = diff.bookmark.type === 'folder';
                    const Icon = isLocal ? FilePlus2 : isFolder ? FolderMinus : PencilLine;
                    return <div key={`${diff.type}-${diff.bookmark.id}`} className="flex items-start gap-3 py-3"><div className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl', isLocal ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground')}><Icon className="h-4 w-4" /></div><div className="min-w-0"><div className="text-xs font-medium text-muted-foreground">{isLocal ? '本地新增' : diff.type === 'deleted' ? '云端独有' : '已修改'}</div><div className="mt-1 truncate text-sm font-semibold text-foreground">{diff.bookmark.title}</div><div className="mt-1 text-xs text-muted-foreground">{isFolder ? '文件夹' : '书签'}</div></div></div>;
                  })}
                </div>
                {syncDetailItems.length === 0 ? <div className="py-8 text-center text-sm text-muted-foreground">没有符合当前筛选条件的差异。</div> : null}
                    {syncDetailItems.length < syncDetailTotal ? <div className="mt-4 flex items-center gap-2"> <Button variant="outline" className="min-w-0 flex-1" onClick={() => setSyncDetailLimit((current) => current + 30)}>加载更多（{syncDetailItems.length} / {syncDetailTotal}）</Button>{pinScrollToTopInline ? <Button variant="outline" size="icon" className="h-9 w-9 shrink-0 rounded-lg" onClick={() => syncDetailsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} title="返回顶部" aria-label="返回顶部"><ArrowUp className="h-3.5 w-3.5" /></Button> : null}</div> : <div className="mt-4 flex items-center justify-center gap-2"> <div className="text-center text-xs text-muted-foreground">共 {syncDetailTotal} 项差异</div>{pinScrollToTopInline ? <Button variant="outline" size="icon" className="h-9 w-9 shrink-0 rounded-lg" onClick={() => syncDetailsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} title="返回顶部" aria-label="返回顶部"><ArrowUp className="h-3.5 w-3.5" /></Button> : null}</div>}
                    {showScrollToTop && !pinScrollToTopInline ? <Button variant="outline" size="icon" className="fixed bottom-[calc(16px+env(safe-area-inset-bottom))] right-4 z-30 h-10 w-10 rounded-lg border-border bg-card/95 shadow-md backdrop-blur" onClick={() => syncDetailsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} title="返回顶部" aria-label="返回顶部"><ArrowUp className="h-3.5 w-3.5" /></Button> : null}
                  </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3"><div><div className="text-base font-semibold text-foreground">{syncCenter.hasDifferences ? '同步需要处理' : '同步正常'}</div><p className="mt-1 text-sm text-muted-foreground">{syncCenter.hasDifferences ? '本地与云端内容不一致' : '本地与云端没有差异'}</p></div>{syncCenter.hasDifferences ? <Badge variant="warning">{data.compare.differences.length} 项差异</Badge> : <Check className="h-5 w-5 text-success" />}</div>
                <div className="grid grid-cols-2 divide-x divide-border/50 rounded-xl bg-muted/40"><div className="px-4 py-3"><div className="text-xl font-semibold text-primary">{syncCenter.hasDifferences ? syncCenter.localCount : data.snapshot.counts.bookmarks}</div><div className="mt-1 text-xs text-muted-foreground">{syncCenter.hasDifferences ? '本地新增' : '本地书签'}</div></div><div className="px-4 py-3"><div className="text-xl font-semibold text-foreground">{syncCenter.hasDifferences ? syncCenter.remoteCount : data.compare.remoteManifest?.bookmarkCount ?? '-'}</div><div className="mt-1 text-xs text-muted-foreground">{syncCenter.hasDifferences ? '云端独有' : '云端书签'}</div></div></div>
                 {syncCenter.hasDifferences ? <div className="grid grid-cols-2 gap-2"><Button className="h-11" onClick={handleSyncPull} disabled={!areCloudActionsAvailable || Boolean(loading)}><ArrowDownToLine className="h-4 w-4" />下载到本地</Button><Button variant="secondary" className="h-11" onClick={() => setShowSyncDetails(true)}><ListFilter className="h-4 w-4" />查看差异</Button></div> : <Button variant="outline" className="h-11 w-full" onClick={handleRefreshStatus} disabled={!isCloudReady || Boolean(loading)}>{syncCheckState === 'checking' ? <Loader2 className="h-4 w-4 animate-spin" /> : syncCheckState === 'success' ? <Check className="h-4 w-4 text-success" /> : syncCheckState === 'error' ? <AlertCircle className="h-4 w-4 text-destructive" /> : <RefreshCw className="h-4 w-4" />}检查同步状态</Button>}
                <div className="rounded-xl bg-muted/40 px-3 py-2 text-xs text-muted-foreground"><div className="flex items-center gap-2 font-medium text-foreground"><ShieldCheck className={cn('h-4 w-4', draft.general.backupOnSync ? 'text-success' : 'text-muted-foreground')} />{draft.general.backupOnSync ? '同步保护已开启' : '同步保护未开启'}</div><div className="mt-1">{draft.general.backupOnSync ? '同步前自动创建云端备份。' : '可在“备份与恢复”中开启同步前备份。'}</div></div>
                <div className="border-t border-border/50 pt-2"><button onClick={() => setShowMoreSyncActions(!showMoreSyncActions)} className="flex w-full items-center justify-between px-1 py-2 text-sm font-semibold text-muted-foreground">更多同步操作<ChevronDown className={cn('h-4 w-4 transition-transform', showMoreSyncActions && 'rotate-180')} /></button>{showMoreSyncActions ? <div className="grid grid-cols-2 gap-2 pt-2"><Button variant="outline" onClick={handleSyncPush} disabled={!areCloudActionsAvailable || Boolean(loading)}><Upload className="h-4 w-4" />上传到云端</Button><Button variant="outline" onClick={handleSyncMerge} disabled={!areCloudActionsAvailable || Boolean(loading)}><GitMerge className="h-4 w-4" />合并同步</Button></div> : null}</div>
              </div>
            )}
          </SectionCard> : null}

          {activeTab === 'cloud' ? <SectionCard>
            <div className="mb-4 text-base font-semibold text-foreground">{cloudSection.title}</div>
            <div className="space-y-4 text-sm">
              <OptionsFormRenderer
                settings={draft}
                schema={computedCloudFormSchema}
                onSettingsChange={onDraftChange}
              />
              <div className="mt-4 rounded-lg border border-border bg-card p-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-foreground">启用加密</div>
                    <div className="text-xs text-muted-foreground">云端数据将以 AES-256-GCM 加密后存储。</div>
                  </div>
                  <Switch
                    checked={draft.webdav.encryptionEnabled === true}
                    onCheckedChange={(checked) => onDraftChange({ ...draft, webdav: { ...draft.webdav, encryptionEnabled: checked } })}
                    disabled={!draft.webdav.enabled}
                  />
                </div>
                {draft.webdav.encryptionEnabled === true ? (
                  <div className="mt-3 relative">
                    <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      className="pl-9 pr-8"
                      type={showEncryptionPassword ? 'text' : 'password'}
                      placeholder="设置加密密码"
                      value={draft.webdav.encryptionPassword ?? ''}
                      onChange={(event) => onDraftChange({ ...draft, webdav: { ...draft.webdav, encryptionPassword: event.target.value } })}
                      disabled={!draft.webdav.enabled}
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      className="absolute right-1 top-1/2 h-6 w-6 -translate-y-1/2 p-0 text-muted-foreground hover:text-foreground"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setShowEncryptionPassword(!showEncryptionPassword)}
                      disabled={!draft.webdav.enabled}
                    >
                      {showEncryptionPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </Button>
                  </div>
                ) : null}
              </div>
              <FieldRow className="items-center">
              <OptionsActionButtons
                actions={cloudSection.footerActions.map((action) => ({
                  ...action,
                  loading: action.key === 'testWebdav' ? webdavTest.state === 'testing' : saveState === 'saving',
                  status: action.key === 'saveCloud' && saveState === 'saved' ? ('success' as const) : action.key === 'saveCloud' && saveState === 'error' ? ('error' as const) : undefined,
                  disabled: action.key === 'testWebdav'
                    ? webdavTest.state === 'testing' || !isWebdavTestReady
                    : saveState === 'saving' || !isDirty,
                }))}
              />
              <div className="sr-only" aria-live="polite">{webdavTest.message}</div>
              </FieldRow>
            </div>
          </SectionCard> : null}

          {activeTab === 'ai' ? <SectionCard>
            <OptionsAiSection
              title={aiSection.title}
              settings={displayedAiSettings}
              schema={computedAiFormSchema}
              onSettingsChange={handleAiSettingsChange}
              getFieldValue={getAiFieldValue}
              onFieldChange={handleAiFieldChange}
              activeProvider={activeProvider}
              activeProfile={activeProfile}
              draft={draft}
              selectedAiProvider={selectedAiProvider}
              providerMeta={providerMeta}
              footerActions={aiSection.footerActions}
              aiTest={aiTest}
              saveState={saveState}
              isAiTestReady={isAiTestReady}
              hasAiPendingChanges={hasAiPendingChanges}
              shouldShowUndoAiChanges={shouldShowUndoAiChanges}
              onUndoAiChanges={handleUndoAiChanges}
              aiFeedback={aiFeedback}
              onTestAi={handleTestAi}
              onSave={handleSave}
            />
          </SectionCard> : null}

          {activeTab === 'backup' ? <SectionCard>
            <div className="mb-4 text-base font-semibold text-foreground">{backupSection.title}</div>
            <div className="mb-4 flex items-center justify-between rounded-lg border border-border bg-card p-4">
              <div className="space-y-1">
                <div className="text-sm font-semibold text-foreground">{optionsBackupMeta.backupOnSyncLabel}</div>
                <div className="text-xs text-muted-foreground">
                  {draft.webdav.enabled ? optionsBackupMeta.backupOnSyncDescription : '需先启用云同步；启用后会在每次云端同步前自动创建备份。'}
                </div>
              </div>
              <Switch
                checked={draft.general.backupOnSync}
                onCheckedChange={(checked) => onDraftChange({ ...draft, general: { ...draft.general, backupOnSync: checked } })}
                disabled={!draft.webdav.enabled}
              />
            </div>
            {backupFeedback ? (
              <div className={cn('mb-3 text-xs font-medium', backupFeedback.tone === 'success' ? 'text-success' : 'text-destructive')}>
                {backupFeedback.message}
              </div>
            ) : null}
                <FieldRow className="items-center">
              <OptionsActionButtons actions={backupSection.headerActions.map((action) => ({
                ...action,
                onClick: action.key === 'createBackup' ? handleCreateBackup : action.onClick,
                loading: loading === 'createBackup',
                disabled: !areCloudActionsAvailable || Boolean(loading && loading !== 'createBackup'),
                title: !areCloudActionsAvailable ? cloudActionsDisabledTitle : undefined,
              }))} />
              <OptionsActionButtons actions={backupSection.footerActions.map((action) => ({
                ...action,
                loading: saveState === 'saving',
                status: action.key === 'saveBackup' && saveState === 'saved' ? ('success' as const) : action.key === 'saveBackup' && saveState === 'error' ? ('error' as const) : undefined,
                disabled: saveState === 'saving' || !isDirty,
              }))} />
              <div className="sr-only" aria-live="polite">{getOptionsSaveFeedback({ saveState, isDirty })}</div>
            </FieldRow>
            {!isCloudReady ? (
              <div className="mt-4 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                请先完成 WebDAV 配置，再创建、恢复或删除备份。
              </div>
            ) : (
              <div className="mt-4">
                <div className="mb-3 flex items-center justify-between">
                  <div className="text-sm font-semibold text-foreground">备份列表</div>
                  <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={loadCloudBackups} disabled={cloudBackupsLoading}>
                    <RefreshCw className={cn('mr-1 h-3 w-3', cloudBackupsLoading && 'animate-spin')} />
                    刷新
                  </Button>
                </div>
                {cloudBackups === null ? (
                  <div className="py-4 text-center text-xs text-muted-foreground">
                    点击"刷新"查看云端备份
                  </div>
                ) : cloudBackups.length === 0 ? (
                  <div className="py-4 text-center text-xs text-muted-foreground">
                    暂无备份记录，点击上方"创建新备份"按钮开始备份
                  </div>
                ) : (
                      <SectionTable
                        className="w-full"
                        headers={['文件名', '日期', '大小', <span className="block text-center">操作</span>]}
                      >
                    {cloudBackups.map((file) => (
                      <TableRow
                        key={file.filename}
                        className={cn(
                          file.filename === latestBackupFilename && 'animate-[backup-created_1800ms_ease-out]',
                          file.filename === removingBackupFilename && 'animate-[backup-removed_180ms_ease-in_forwards]',
                        )}
                      >
                        <TableCell className="max-w-[160px] truncate text-xs">{file.filename}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{file.createdAt ? formatTime(file.createdAt) : '-'}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{file.size ? `${Math.round(file.size / 1024)} KB` : '-'}</TableCell>
                        <TableCell className="text-center">
                          <div className="inline-flex items-center justify-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className={cn('h-9 w-9', file.permanent ? 'text-primary' : 'text-muted-foreground')}
                                  onClick={() => handleToggleBackupPermanent(file.filename, !file.permanent)}
                                  disabled={!areCloudActionsAvailable}
                                  title={file.permanent ? '取消永久保留' : optionsBackupMeta.permanentActionLabel}
                                  aria-label={file.permanent ? '取消永久保留' : optionsBackupMeta.permanentActionLabel}
                                >
                                  <Pin className={cn('h-4 w-4', file.permanent && 'fill-current')} />
                                </Button>
                                <Button
                                  variant="ghost"
                              size="icon"
                              className="h-9 w-9 text-primary"
                              onClick={() => handleRestoreClick(file.filename)}
                              disabled={!areCloudActionsAvailable}
                              title={!areCloudActionsAvailable ? cloudActionsDisabledTitle : optionsBackupMeta.restoreActionLabel}
                              aria-label={optionsBackupMeta.restoreActionLabel}
                            >
                              {file.filename === restoredBackupFilename ? <Check className="h-4 w-4" /> : <History className="h-4 w-4" />}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9 text-destructive"
                              onClick={() => handleDeleteClick(file.filename)}
                              disabled={!areCloudActionsAvailable}
                              title={!areCloudActionsAvailable ? cloudActionsDisabledTitle : optionsBackupMeta.deleteActionLabel}
                              aria-label={optionsBackupMeta.deleteActionLabel}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </SectionTable>
                )}
              </div>
            )}
          </SectionCard> : null}

          {activeTab === 'logs' && logViewMode === 'overview' ? <div className="min-h-0 flex-1">
            <SectionCard className="flex flex-col">
              <div className="mb-4 text-base font-semibold text-foreground">系统日志</div>

              <div className="mb-3 flex flex-col gap-4 lg:flex-row">
                <div className="min-w-0 flex-1">
                  <div className="mb-3 grid grid-cols-3 gap-2">
                    <div className="rounded-xl bg-muted/40 px-4 py-3.5">
                      <div className="text-2xl font-extrabold text-destructive">{logOverview.errorCount}</div>
                      <div className="mt-1 text-xs text-muted-foreground">{optionsLogsMeta.levelOptions.find((o) => o.value === 'error')?.label ?? '错误'}</div>
                    </div>
                    <div className="rounded-xl bg-muted/40 px-4 py-3.5">
                      <div className="text-2xl font-extrabold text-amber-500">{logOverview.warningCount}</div>
                      <div className="mt-1 text-xs text-muted-foreground">{optionsLogsMeta.levelOptions.find((o) => o.value === 'warning')?.label ?? '警告'}</div>
                    </div>
                    <div className="rounded-xl bg-muted/40 px-4 py-3.5">
                      <div className="text-2xl font-extrabold text-foreground">{logOverview.totalCount}</div>
                      <div className="mt-1 text-xs text-muted-foreground">{optionsLogsMeta.allLevelsLabel.replace('级别', '')}</div>
                    </div>
                  </div>
                  <div className="mb-3">
                    <span className="text-base font-semibold text-foreground">最近三条日志</span>
                  </div>
                  {recentAlerts.length > 0 ? (
                    <div className="space-y-1.5">
                      {recentAlerts.map((log) => {
                        const presentation = getOptionsLogPresentation(log);
                        const RecentIcon = log.level === 'error' ? CircleAlert : log.level === 'warning' ? TriangleAlert : Info;
                        return (
                        <div
                          key={log.id}
                          className={cn(
                            'grid gap-[11px] rounded-[13px] border px-3 py-3',
                            'grid-cols-[38px_minmax(0,1fr)_auto] items-center',
                              log.level === 'error'
                                ? 'border-red-200 bg-red-50'
                                : log.level === 'warning'
                                  ? 'border-amber-200 bg-amber-50/60'
                                  : 'border-blue-200 bg-blue-50/60'
                          )}
                        >
                          <div
                            className={cn(
                              'flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[10px] text-[15px] font-extrabold',
                              log.level === 'error'
                                ? 'bg-red-100 text-destructive'
                                : log.level === 'warning'
                                  ? 'bg-amber-100 text-amber-600'
                                  : 'bg-blue-100 text-blue-600'
                            )}
                          >
                            <RecentIcon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-foreground">{presentation.title}</div>
                            <div className="mt-0.5 truncate text-xs text-muted-foreground">{presentation.excerpt || '系统记录'}</div>
                          </div>
                          <span className="shrink-0 text-xs text-muted-foreground">{presentation.relativeTime}</span>
                        </div>
                      )})}
                    </div>
                  ) : (
                    <div className="text-sm text-muted-foreground/70">暂无异常记录。</div>
                  )}
                </div>
                <aside className="w-full rounded-xl bg-muted/30 p-4 lg:w-[260px] lg:shrink-0">
                  <div className="mb-1 text-base font-semibold text-foreground">日志概览</div>
                  <div className="mb-3 text-xs text-muted-foreground">快速了解近期系统活动。</div>
                  <div className="space-y-0">
                    <div className="flex items-center justify-between py-2.5 text-xs">
                      <span className="text-muted-foreground">最近错误</span>
                      <span className="font-medium text-foreground">{logOverview.latestErrorTime}</span>
                    </div>
                    <div className="flex items-center justify-between border-t border-border/60 py-2.5 text-xs">
                      <span className="text-muted-foreground">最近同步</span>
                      <span className="font-medium text-foreground">{data.syncState.lastSyncedAt ? formatRelative(data.syncState.lastSyncedAt) : '未同步'}</span>
                    </div>
                    <div className="flex items-center justify-between border-t border-border/60 py-2.5 text-xs">
                      <span className="text-muted-foreground">保存周期</span>
                      <span className="font-medium text-foreground">{LOG_RETENTION_DAYS} 天 / {MAX_LOG_COUNT} 条</span>
                    </div>
                  </div>
                  <Button size="sm" className="mt-3.5 w-full" onClick={() => setLogViewMode('timeline')}>
                    查看完整时间线
                  </Button>
                </aside>
              </div>

              <div className="flex items-center justify-between border-t border-border pt-4" style={{ marginTop: '22px' }}>
                <span className="text-xs text-muted-foreground/70">异常优先，完整记录按需展开。</span>
                <Button size="sm" variant="outline" className="border-destructive/30 text-destructive hover:bg-destructive/10" onClick={onClearLogs}>
                  <Trash2 className="mr-1 h-3.5 w-3.5" />
                  清空已处理记录
                </Button>
              </div>
            </SectionCard>
          </div> : activeTab === 'logs' && logViewMode === 'timeline' ? <div className="min-h-0 flex-1">
            <SectionCard className="flex h-full min-h-0 flex-col overflow-hidden">
              <div className="mb-3">
                <button
                  className="flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
                  onClick={() => setLogViewMode('overview')}
                >
                  <ArrowLeft className="h-4 w-4" />
                  返回日志概览
                </button>
              </div>
              <div className="mb-3 flex items-center justify-between">
                <div className="text-base font-semibold text-foreground">完整时间线</div>
                <div className="text-xs text-muted-foreground">
                  共 {filteredLogs.length} 条 · 最近 {LOG_RETENTION_DAYS} 天
                </div>
              </div>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <div className="relative w-[200px]">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={logKeyword}
                    onChange={(e) => setLogKeyword(e.target.value)}
                    placeholder="搜索日志内容..."
                    className="pl-8"
                  />
                </div>
                <Select value={logLevel} onValueChange={(value) => setLogLevel(value as 'all' | 'info' | 'warning' | 'error')}>
                  <SelectTrigger className="h-9 w-[140px]">
                    <SelectValue placeholder={optionsLogsMeta.levelPlaceholder}>
                      {logLevel === 'all'
                        ? optionsLogsMeta.levelPlaceholder
                        : logLevelOptions.find((option) => option.value === logLevel)?.label}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {logLevelOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                {resetLogAction ? (() => {
                  const ResetIcon = resetLogAction.icon;
                  return (
                    <Button
                      size={resetLogAction.size}
                      variant={resetLogAction.variant}
                      className={resetLogAction.className}
                      onClick={() => {
                        setLogLevel('all');
                        setLogKeyword('');
                        setResetAnimating(true);
                        window.setTimeout(() => setResetAnimating(false), 600);
                      }}
                    >
                      <ResetIcon className={cn('h-3.5 w-3.5', resetAnimating && 'animate-spin')} />
                      {resetLogAction.label}
                    </Button>
                  );
                })() : null}
              </div>
              {logTimelineItems.length > 0 ? (
                <div className="min-h-0 flex-1 overflow-y-auto pr-1 pt-2">
                  <div className="space-y-3">
                    {logTimelineItems.map((item, index) => (
                      <LogFeedItem key={item.id} item={item} isLast={index === logTimelineItems.length - 1} />
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 items-center justify-center text-sm text-muted-foreground">{logEmptyMessage}</div>
              )}
              <div className="flex items-center justify-between border-t border-border pt-3">
                <span className="text-xs text-muted-foreground/70">按时间排列完整记录，适合追踪一次操作的前后过程。</span>
                <OptionsActionButtons actions={logsSection.headerActions} />
              </div>
            </SectionCard>
          </div> : null}
          </div>
        </main>
      </div>
      <Dialog
        open={inboxDisableConfirmOpen}
        onOpenChange={(open) => {
          if (!open) {
            setInboxDisableConfirmOpen(false);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>关闭书签箱？</DialogTitle>
            <DialogDescription>
              关闭后，新增书签建议将无法通过书签箱审批。Android 无法使用 PC 端弹窗，请谨慎关闭。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">取消</Button>
            </DialogClose>
            <Button variant="destructive" onClick={confirmDisableInbox}>确认关闭</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={backupAction?.open ?? false}
        onOpenChange={(open) => {
          if (!open && !backupSubmitting) {
            setBackupAction(null);
            setBackupDialogError('');
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{backupAction?.type === 'restore' ? '确认恢复备份' : '确认删除备份'}</DialogTitle>
            <DialogDescription>
              {backupAction?.type === 'restore' 
                ? '恢复备份将覆盖当前所有书签，此操作不可撤销。' 
                : '删除备份后将无法恢复，确定要删除吗？'}
            </DialogDescription>
          </DialogHeader>
          {backupDialogError ? <div className="text-sm font-medium text-destructive">{backupDialogError}</div> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={backupSubmitting}>取消</Button>
            </DialogClose>
            <Button 
              variant={backupAction?.type === 'delete' ? 'outline' : 'default'}
              className={backupAction?.type === 'delete' ? 'border-destructive text-destructive hover:bg-destructive/10' : ''}
              onClick={confirmBackupAction}
              disabled={backupSubmitting}
            >
              {backupSubmitting ? '处理中...' : backupAction?.type === 'restore' ? '确认恢复' : '确认删除'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
