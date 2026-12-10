import React from 'react';
import ReactDOM from 'react-dom/client';
import { useEffect, useMemo, useRef, useState } from 'react';
// 各页面壳按入口懒加载：popup 不再为设置/管理书签/书签箱页面的代码买单，
// 点开扩展时只下载弹窗需要的那部分，减少首次解析与执行时间。
const OptionsPage = React.lazy(() => import('@/pages/options-page').then((m) => ({ default: m.OptionsPage })));
const PopupPage = React.lazy(() => import('@/pages/popup-page').then((m) => ({ default: m.PopupPage })));
const ReviewPage = React.lazy(() => import('@/pages/review-page').then((m) => ({ default: m.ReviewPage })));
const AutoOrganizePage = React.lazy(() => import('@/pages/auto-organize-page').then((m) => ({ default: m.AutoOrganizePage })));
import type { ReviewProgressState } from '@/components/review-progress-card';
import type { ReviewRuntimeCardState } from '@/lib/review-runtime-card-state';
import type { ReviewScopeLoadState, ReviewTaskSelection } from '@/lib/review-workspace-types';
import { ErrorBoundary } from '@/components/error-boundary';
import { ToastProvider, useToast } from '@/components/ui/toast';
import { optionsToastText } from '@/lib/app-config';
import { formatToastText } from '@/lib/toast-queue';
import { defaultSettings } from '@/lib/dashboard-defaults';
import { normalizeAiSettings } from '@/lib/ai-settings';
import { runActionWithRefresh } from '@/lib/action-refresh-runtime';
import { COMPARE_CACHE_KEY } from '@/lib/compare-cache';
import { createPageEntryActions } from '@/lib/page-entry-actions';
import { createWorkspaceTaskEntryActions } from '@/lib/workspace-task-entry-actions';
import { openPageInNewTab as openPageInNewTabWithFallback } from '@/lib/page-navigation';
import {
  syncAutoOrganizeSuggestionsAfterApply,
  syncAutoOrganizeSuggestionsAfterDismiss,
  syncAutoOrganizeSuggestionsAfterTargetChange,
  syncAutoOrganizeSuggestionsAfterTitleChange,
} from '@/lib/auto-organize-page-state';
import { extensionApi, type ConnectionTestResult } from '@/lib/extension';
import { getReviewConfirmationSelections, getReviewWorkspaceNextAction, getReviewWorkspaceSteps } from '@/lib/review-workspace-flow';
import type { AutoOrganizeSuggestion } from '@/core/types/auto-organize';
import type { SyncProgress } from '@/core/types/sync';
import type { DashboardData, SettingsData } from '@/lib/dashboard-types';
import type { ConfigBackupScope } from '@/core/types/config-backup';
import '@/styles.css';

const getErrorMessage = (error: unknown, fallback: string) => error instanceof Error ? error.message : fallback;

function useDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [draft, setDraft] = useState<SettingsData>(defaultSettings);
  const [loadError, setLoadError] = useState<string | null>(null);

  const reportLoadError = (error: unknown) => {
    console.error('dashboard-load-failed', error);
    setLoadError(getErrorMessage(error, '加载仪表盘失败'));
  };

  const mergeSettings = (settings: SettingsData): SettingsData => ({
    ...defaultSettings,
    ...settings,
    general: { ...defaultSettings.general, ...settings.general },
    webdav: { ...defaultSettings.webdav, ...settings.webdav },
    ai: normalizeAiSettings({ ...defaultSettings.ai, ...settings.ai }),
  });

  const settingsEqual = (a: SettingsData, b: SettingsData) => JSON.stringify(a) === JSON.stringify(b);

  const applyDashboard = (next: DashboardData, preserveDraft: boolean) => {
    setLoadError(null);
    setData((prev) => {
      const mergedNext = mergeSettings(next.settings);
      setDraft((current) => {
        if (!preserveDraft || !prev) {
          return mergedNext;
        }

        const mergedPrev = mergeSettings(prev.settings);
        const hasUnsavedChanges = !settingsEqual(current, mergedPrev);
        return hasUnsavedChanges ? current : mergedNext;
      });

      return next;
    });
  };

  const load = async ({
    preserveDraft = true,
    remote = 'fetch',
  }: { preserveDraft?: boolean; remote?: 'fetch' | 'cached' } = {}) => {
    try {
      // remote='cached' 用于「同步刚写完云端」这类已知结果的刷新：省掉两次 WebDAV 往返，
      // 缓存没命中时退回真实比对，不会拿空数据糊弄界面。
      const next = (remote === 'cached' ? await extensionApi.getDashboardFromCache() : null) ?? await extensionApi.getDashboard();
      applyDashboard(next, preserveDraft);
    } catch (error) {
      reportLoadError(error);
      throw error;
    }
  };

  /** 首屏：命中上次的比对缓存就先画出来，真实比对随后补齐 */
  const paintFromCompareCache = async () => {
    try {
      const cached = await extensionApi.getDashboardFromCache();
      if (cached) {
        applyDashboard(cached, true);
      }
    } catch {
      /* 缓存不可用就当没有，等真实加载 */
    }
  };

  useEffect(() => {
    paintFromCompareCache().then(() => load()).catch(() => undefined);

    // 后台自动同步会直接改 storage / 云端，页面里的 dashboard 快照不会自己更新，
    // 会表现为「明明已经同步了，界面还显示云端独有」。监听 storage 变化并防抖重载。
    let timer: ReturnType<typeof setTimeout> | undefined;
    const handleStorageChange = (changes?: Record<string, unknown>) => {
      // 后台同步会高频写 syncRuntime（进度/阶段），只刷新这些会导致页面反复重载、比对变慢，
      // 因此仅当同步状态以外的数据变化时才重载。
      const changedKeys = Object.keys(changes ?? {});
      // syncRuntime 是同步进度高频写入，syncBaseline 由同步流程自己写且页面已就地更新；
      // 这两类不再触发重载，避免一次同步后又多跑一轮 compare（两次 WebDAV 请求）。
      if (changedKeys.length > 0 && changedKeys.every((key) => key === 'syncRuntime' || key === 'syncBaseline' || key === COMPARE_CACHE_KEY)) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        load().catch(() => undefined);
      }, 600);
    };
    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
        chrome.storage.onChanged.addListener(handleStorageChange);
        return () => {
          if (timer) clearTimeout(timer);
          chrome.storage.onChanged.removeListener(handleStorageChange);
        };
      }
    } catch {
      /* 非扩展环境（测试/预览）忽略 */
    }
  }, []);

  return {
    data,
    draft,
    setDraft,
    reload: load,
    setData,
    loadError,
    clearLoadError: () => setLoadError(null),
  };
}

const createInitialDashboardData = (): DashboardData => ({
  snapshot: { counts: { bookmarks: 0 } },
  localChange: { change: 0, period: '今天' },
  compare: { status: 'not_configured', differences: [] },
  syncState: { lastSyncedAt: null },
  logs: [],
  reviewWorkflow: {
    stage: 'idle',
    stages: {
      folder_review: null,
      global_dedupe: null,
      suggestions_ready: null,
    },
  },
  suggestions: [],
  taskResults: {
    brokenLinks: null,
    duplicateBookmarks: null,
  },
  settings: defaultSettings,
});

function App() {
  const { toast: pushToast } = useToast();
  const page = document.body.dataset.page || 'popup';
  const { data, draft, setDraft, reload, loadError, clearLoadError } = useDashboard();
  const [loading, setLoading] = useState<string | null>(null);
  const [reviewScopeIds, setReviewScopeIds] = useState<string[]>([]);
  const [reviewTasks, setReviewTasks] = useState<ReviewTaskSelection>({
    brokenLinks: false,
    duplicateBookmarks: false,
    organizeBookmarks: false,
  });
  const [reviewScopeGroups, setReviewScopeGroups] = useState<Awaited<ReturnType<typeof extensionApi.getReviewScopeGroups>>>([]);
  const [reviewScopeState, setReviewScopeState] = useState<ReviewScopeLoadState>('loading');
  const [reviewContinueAfterConfirm, setReviewContinueAfterConfirm] = useState(false);
  const reviewWorkspaceAbortRef = useRef<AbortController | null>(null);
  const generateSuggestionsAbortRef = useRef<AbortController | null>(null);
  const generateSuggestionsHadErrorRef = useRef(false);
  const [reviewExecutionState, setReviewExecutionState] = useState<
      | {
          currentStepKey: keyof ReviewTaskSelection;
          currentStepLabel: string;
          completedSteps: number;
          totalSteps: number;
          logs?: string[];
          runtimeCard?: ReviewRuntimeCardState;
        }
    | null
  >(null);
  const [generateProgress, setGenerateProgress] = useState<ReviewProgressState | null>(null);
  const [autoOrganizeSuggestions, setAutoOrganizeSuggestions] = useState<Awaited<ReturnType<typeof extensionApi.getAutoOrganizeSuggestions>>>([]);
  const [autoOrganizeRecentFolder, setAutoOrganizeRecentFolder] = useState<Awaited<ReturnType<typeof extensionApi.getAutoOrganizeRecentFolder>>>(null);
  const [autoOrganizeFolders, setAutoOrganizeFolders] = useState<Awaited<ReturnType<typeof extensionApi.getAutoOrganizeFolderOptions>>>([]);
  const [runtimePlatform, setRuntimePlatform] = useState<Awaited<ReturnType<typeof extensionApi.getRuntimePlatform>>>({ os: null, isAndroid: false });
  const isBootstrapping = data === null;
  const dashboardData = data ?? createInitialDashboardData();
  const inboxEnabled = runtimePlatform.isAndroid ? dashboardData.settings.ai.enableInbox !== false : dashboardData.settings.ai.enableInbox === true;
  const pendingAutoOrganizeSuggestions = autoOrganizeSuggestions.filter((item: AutoOrganizeSuggestion) => item.status === 'pending');

  const handleRetryBootstrap = async () => {
    try {
      clearLoadError();
      await reload({ preserveDraft: false });
    } catch {
      // loadError is already updated in useDashboard.
    }
  };

  const loadReviewScopeGroups = async () => {
    setReviewScopeState('loading');
    try {
      const groups = await extensionApi.getReviewScopeGroups();
      setReviewScopeGroups(groups);
      setReviewScopeState(groups.length > 0 ? 'ready' : 'empty');
    } catch (error) {
      console.error('[Main] 加载 review 范围失败:', error);
      setReviewScopeGroups([]);
      setReviewScopeState('error');
    }
  };

  useEffect(() => {
    extensionApi.getRuntimePlatform().then(setRuntimePlatform).catch((error: unknown) => {
      console.error('[Main] 加载运行平台信息失败:', error);
    });
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined' || page !== 'popup') {
      return;
    }

    document.body.dataset.popupLayout = runtimePlatform.isAndroid ? 'fullscreen' : 'panel';

    return () => {
      delete document.body.dataset.popupLayout;
    };
  }, [page, runtimePlatform.isAndroid]);

  useEffect(() => {
    if (page !== 'review') {
      return;
    }

    loadReviewScopeGroups();
  }, [page, data]);

  useEffect(() => {
    let cancelled = false;

    extensionApi.getAutoOrganizeSuggestions()
      .then((suggestions) => {
        if (!cancelled) {
          setAutoOrganizeSuggestions(suggestions);
        }
      })
      .catch((error: unknown) => {
        console.error('[Main] 加载自动整理建议失败:', error);
        if (!cancelled) {
          setAutoOrganizeSuggestions([]);
        }
      });

    extensionApi.getAutoOrganizeRecentFolder()
      .then((folder) => {
        if (!cancelled) {
          setAutoOrganizeRecentFolder(folder);
        }
      })
      .catch((error: unknown) => {
        console.error('[Main] 加载最近自动整理目录失败:', error);
        if (!cancelled) {
          setAutoOrganizeRecentFolder(null);
        }
      });

    if (page === 'auto-organize') {
      extensionApi.getAutoOrganizeFolderOptions()
        .then((folders) => {
          if (!cancelled) {
            setAutoOrganizeFolders(folders);
          }
        })
        .catch((error: unknown) => {
          console.error('[Main] 加载自动整理目录选项失败:', error);
          if (!cancelled) {
            setAutoOrganizeFolders([]);
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [page]);

  if (loadError && !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-muted p-4 text-foreground">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="text-lg font-semibold">加载失败</div>
          <p className="mt-2 text-sm text-muted-foreground">设置面板初始化失败了，先重试一次看看。</p>
          <div className="mt-4 rounded-lg border border-border/80 bg-muted/40 p-3 font-mono text-xs text-foreground break-all">
            {loadError}
          </div>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => { void handleRetryBootstrap(); }}
              className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
            >
              重试加载
            </button>
          </div>
        </div>
      </div>
    );
  }

  const clearReviewWorkspaceOutput = async () => {
    if (data?.reviewWorkflow.stage === 'idle' && !data?.taskResults.brokenLinks && !data?.taskResults.duplicateBookmarks) {
      return;
    }

    try {
      setReviewExecutionState(null);
      setGenerateProgress(null);
      generateSuggestionsAbortRef.current?.abort();
      await runActionAndReload({
        action: () => extensionApi.clearReviewWorkspace(),
        refreshErrorLabel: '[Main] 重置 review 工作区后刷新仪表盘失败:',
      });
    } catch (error) {
      console.error('[Main] 重置 review 工作区失败:', error);
    }
  };

  const refreshAutoOrganizeSuggestions = async () => {
    try {
      setAutoOrganizeSuggestions(await extensionApi.getAutoOrganizeSuggestions());
    } catch (error) {
      console.error('[Main] 刷新自动整理建议失败:', error);
    }
  };

  const refreshAutoOrganizeRecentFolder = async () => {
    try {
      setAutoOrganizeRecentFolder(await extensionApi.getAutoOrganizeRecentFolder());
    } catch (error) {
      console.error('[Main] 刷新最近自动整理目录失败:', error);
    }
  };

  const runActionAndReload = async <T,>({
    action,
    actionErrorLabel,
    refreshErrorLabel,
    reloadOptions,
    onActionError,
  }: {
    action: () => Promise<T>;
    actionErrorLabel?: string;
    refreshErrorLabel: string;
    reloadOptions?: { preserveDraft?: boolean; remote?: 'fetch' | 'cached' };
    onActionError?: (error: unknown) => void;
  }) =>
    runActionWithRefresh({
      action,
      refresh: () => reload(reloadOptions),
      onActionError: (error) => {
        if (actionErrorLabel) {
          console.error(actionErrorLabel, error);
        }
        onActionError?.(error);
      },
      onRefreshError: (error, context) => {
        console.error(refreshErrorLabel, error, context.actionError ? { actionError: context.actionError } : undefined);
      },
    });

  const resolvePageUrl = (targetPage: 'options' | 'popup' | 'review' | 'auto-organize', query = '') => {
    const runtime = globalThis.browser?.runtime || globalThis.chrome?.runtime;
    const runtimeUrl = runtime?.getURL?.(`${targetPage}/index.html`);

    if (runtimeUrl) {
      return `${runtimeUrl}${query}`;
    }

    const base = typeof window !== 'undefined' ? window.location.href : 'http://localhost/';
    const url = new URL(`../${targetPage}/index.html`, base);
    if (query) {
      url.search = query.startsWith('?') ? query.slice(1) : query;
    }
    return url.toString();
  };

  const navigateToPage = (targetPage: 'options' | 'popup' | 'review' | 'auto-organize', query = '') => {
    if (typeof window === 'undefined') {
      return;
    }
    window.location.href = resolvePageUrl(targetPage, query);
  };

  const openPageInNewTab = async (targetPage: 'options' | 'review' | 'auto-organize', query = '') => {
    const url = resolvePageUrl(targetPage, query);
    await openPageInNewTabWithFallback({
      url,
      browserTabs: globalThis.browser?.tabs,
      chromeTabs: globalThis.chrome?.tabs,
      windowObject: typeof window === 'undefined' ? undefined : window,
    });
  };

  const runGenerateSuggestions = async (initialLog = '正在准备整理范围...') => {
    const controller = new AbortController();
    generateSuggestionsAbortRef.current = controller;
    generateSuggestionsHadErrorRef.current = false;
    setLoading('generateSuggestions');
    try {
      setGenerateProgress({ title: '正在准备整理...', percent: 5, trailingLabel: '准备中', logs: [initialLog] });
      await runActionAndReload({
        action: () => extensionApi.generateSuggestions(controller.signal, (progress: ReviewProgressState) => setGenerateProgress(progress)),
        refreshErrorLabel: '[Main] 生成 AI 建议后刷新仪表盘失败:',
        onActionError: (error) => {
          if (!(error instanceof DOMException && error.name === 'AbortError')) {
            console.error('[Main] 生成 AI 建议失败:', error);
            generateSuggestionsHadErrorRef.current = true;
          }
        },
      });
    } finally {
      generateSuggestionsAbortRef.current = null;
      if (!generateSuggestionsHadErrorRef.current && controller.signal.aborted) {
        setGenerateProgress(null);
      }
      setLoading(null);
    }
  };

  const startOrganizeAndGenerate = async (scopeIds: string[], initialLog?: string, options?: { preserveLoading?: boolean }) => {
    const controller = new AbortController();
    reviewWorkspaceAbortRef.current = controller;
    if (!options?.preserveLoading) {
      setLoading('runReviewWorkspaceTasks');
    }
    try {
      setReviewExecutionState({
        currentStepKey: 'organizeBookmarks',
        currentStepLabel: '整理书签',
        completedSteps: 0,
        totalSteps: 1,
        logs: [initialLog ?? '正在执行整理书签...'],
        runtimeCard: {
          title: '正在切换到整理书签...',
          statusLabel: '运行中',
          progressLabel: null,
          percent: 100,
          summaryText: '当前范围检查完成',
          summaryHighlight: '正在进入整理阶段',
        },
      });
      await runActionAndReload({
        action: () => extensionApi.startFolderReview(scopeIds, controller.signal),
        refreshErrorLabel: '[Main] 启动整理书签后刷新仪表盘失败:',
      });
    } finally {
      reviewWorkspaceAbortRef.current = null;
      setReviewExecutionState(null);
      if (!options?.preserveLoading) {
        setLoading(null);
      }
    }

    if (!controller.signal.aborted) {
      await runGenerateSuggestions(initialLog);
    }
  };

  const pageEntryActions = useMemo(
    () => createPageEntryActions({
      clearReviewWorkspace: () => extensionApi.clearReviewWorkspace(),
      navigateToReview: () => openPageInNewTab('review'),
      navigateToLogs: () => navigateToPage('options', '?tab=logs'),
      openOptionsPage: () => {
        const runtime = globalThis.browser?.runtime || globalThis.chrome?.runtime;
        return runtime?.openOptionsPage?.();
      },
      navigateToSettings: () => navigateToPage('options'),
    }),
    []
  );

  const workspaceTaskEntryActions = useMemo(
    () => createWorkspaceTaskEntryActions({
      abortWorkspaceTasks: () => {
        reviewWorkspaceAbortRef.current?.abort();
      },
      markCancelling: () => {
        setReviewExecutionState((current) =>
          current
            ? {
                ...current,
                currentStepLabel: '正在取消执行',
                runtimeCard: current.runtimeCard
                  ? {
                      ...current.runtimeCard,
                      title: '正在取消执行',
                    }
                  : current.runtimeCard,
              }
            : current
        );
      },
      refreshAfterCancel: () =>
        runActionAndReload({
          action: async () => undefined,
          refreshErrorLabel: '[Main] 取消 review 工作区任务后刷新仪表盘失败:',
        }),
    }),
    [runActionAndReload]
  );

  const actions = useMemo(
    () => ({
      isLoading: (key: string) => loading === key,
      onSyncPush: async () => {
        if (loading) return;
        setLoading('syncPush');
        try {
          await runActionAndReload({
            action: () => extensionApi.syncPush(),
            actionErrorLabel: '[Main] 上传到云端失败:',
            refreshErrorLabel: '[Main] 上传到云端后刷新仪表盘失败:',
            reloadOptions: { remote: 'cached' },
          });
        } finally {
          setLoading(null);
        }
      },
      onSyncPull: async () => {
        if (loading) return;
        setLoading('syncPull');
        try {
          await runActionAndReload({
            action: () => extensionApi.syncPull(),
            actionErrorLabel: '[Main] 从云端拉取失败:',
            refreshErrorLabel: '[Main] 从云端拉取后刷新仪表盘失败:',
            reloadOptions: { remote: 'cached' },
          });
        } finally {
          setLoading(null);
        }
      },
      onSyncMerge: async () => {
        if (loading) return;
        setLoading('syncMerge');
        try {
          await runActionAndReload({
            action: () => extensionApi.syncMerge(),
            actionErrorLabel: '[Main] 合并同步失败:',
            refreshErrorLabel: '[Main] 合并同步后刷新仪表盘失败:',
            reloadOptions: { remote: 'cached' },
          });
        } finally {
          setLoading(null);
        }
      },
      onRefresh: async () => {
        if (loading) return;
        setLoading('refresh');
        try {
          await reload();
        } finally {
          setLoading(null);
        }
      },
      onCreateBackup: async () => {
        if (loading) return;
        setLoading('createBackup');
        try {
          await runActionAndReload({
            action: () => extensionApi.createBackup(),
            actionErrorLabel: '[Main] 创建备份失败:',
            refreshErrorLabel: '[Main] 创建备份后刷新仪表盘失败:',
          });
        } finally {
          setLoading(null);
        }
      },
      onRestoreBackup: async (filename: string, onProgress?: (progress: SyncProgress) => void) => {
        if (loading) return;
        setLoading(`restore-${filename}`);
        try {
          await runActionAndReload({
            action: () => extensionApi.restoreBackup(filename, onProgress),
            actionErrorLabel: '[Main] 恢复备份失败:',
            refreshErrorLabel: '[Main] 恢复备份后刷新仪表盘失败:',
          });
        } finally {
          setLoading(null);
        }
      },
      onDeleteBackup: async (filename: string) => {
        if (loading) return;
        setLoading(`delete-${filename}`);
        try {
          await runActionAndReload({
            action: () => extensionApi.deleteBackup(filename),
            actionErrorLabel: '[Main] 删除备份失败:',
            refreshErrorLabel: '[Main] 删除备份后刷新仪表盘失败:',
          });
        } finally {
          setLoading(null);
        }
      },
      onExportConfigBackup: async (scope: ConfigBackupScope, fallbackSettings?: SettingsData) => {
        return extensionApi.exportConfigBackup(scope, fallbackSettings);
      },
      onInspectConfigBackupFile: async (text: string) => extensionApi.inspectConfigBackupFile(text),
      onImportConfigBackupFile: async (text: string) => {
        if (loading) return null;
        setLoading('configBackup');
        try {
          const summary = await extensionApi.importConfigBackupFile(text);
          await reload({ preserveDraft: false });
          return summary;
        } finally {
          setLoading(null);
        }
      },
      onClearLocalBookmarks: async () => {
        if (loading) return null;
        setLoading('clearBookmarks');
        try {
          const result = await extensionApi.clearLocalBookmarks();
          await reload({ preserveDraft: false });
          return result;
        } finally {
          setLoading(null);
        }
      },
      onSave: async (settings: SettingsData) => {
        if (loading) return { saved: false, serviceInitialized: false, error: new Error('Another action is in progress') };
        setLoading('save');
        try {
          const result = await extensionApi.saveSettings(settings);
          if (result.saved) {
            await reload({ preserveDraft: false });
          }
          return result;
        } catch (error) {
          return { saved: false, serviceInitialized: false, error };
        } finally {
          setLoading(null);
        }
      },
      onOpenReview: async () => {
        if (loading) return;
        setLoading('openReview');
        try {
          await pageEntryActions.openReview();
        } finally {
          setLoading(null);
        }
      },
      onOpenInbox: async () => {
        if (loading) return;
        setLoading('openInbox');
        try {
          await openPageInNewTab('auto-organize');
        } finally {
          setLoading(null);
        }
      },
      onStartFolderReview: async () => {
        if (loading) return;
        setLoading('startFolderReview');
        try {
          await runActionAndReload({
            action: () => extensionApi.startFolderReview(),
            actionErrorLabel: '[Main] 启动按文件夹整理失败:',
            refreshErrorLabel: '[Main] 启动按文件夹整理后刷新仪表盘失败:',
          });
        } finally {
          setLoading(null);
        }
      },
      onStartGlobalReview: async () => {
        if (loading) return;
        setLoading('startGlobalReview');
        try {
          await runActionAndReload({
            action: () => extensionApi.startGlobalReview(),
            actionErrorLabel: '[Main] 启动全局去重失败:',
            refreshErrorLabel: '[Main] 启动全局去重后刷新仪表盘失败:',
          });
        } finally {
          setLoading(null);
        }
      },
      onGenerateSuggestions: async () => {
        if (loading) return;
        await runGenerateSuggestions();
      },
      onRerunSuggestions: async () => {
        if (loading) return;
        const controller = new AbortController();
        generateSuggestionsAbortRef.current = controller;
        generateSuggestionsHadErrorRef.current = false;
        setLoading('generateSuggestions');
        try {
          setGenerateProgress({ title: '正在准备重新整理...', percent: 5, trailingLabel: '准备中', logs: ['正在清空上一轮整理建议...'] });
          await runActionAndReload({
            action: () => extensionApi.rerunSuggestions(controller.signal, (progress: ReviewProgressState) => setGenerateProgress(progress)),
            refreshErrorLabel: '[Main] 重跑 AI 建议后刷新仪表盘失败:',
            onActionError: (error) => {
              if (!(error instanceof DOMException && error.name === 'AbortError')) {
                console.error('[Main] 重跑 AI 建议失败:', error);
                generateSuggestionsHadErrorRef.current = true;
              }
            },
          });
        } finally {
          generateSuggestionsAbortRef.current = null;
          if (!generateSuggestionsHadErrorRef.current && controller.signal.aborted) {
            setGenerateProgress(null);
          }
          setLoading(null);
        }
      },
      onCancelGenerateSuggestions: async () => {
        generateSuggestionsAbortRef.current?.abort();
        await extensionApi.cancelGenerateSuggestions();
        setGenerateProgress(null);
        setReviewContinueAfterConfirm(false);
        await clearReviewWorkspaceOutput();
      },
      onApplySuggestions: async (options: { backupBeforeApply: boolean }) => {
        if (loading) return;
        setLoading('applySuggestions');
        try {
          const suggestions = (data?.suggestions ?? []).filter((suggestion) => suggestion.selected).map((suggestion) => suggestion.id);
          await runActionAndReload({
            action: () => extensionApi.applySuggestions(suggestions, options),
            refreshErrorLabel: '[Main] 应用建议后刷新仪表盘失败:',
          });
          pushToast({
            title: optionsToastText.applySuggestionsSuccess,
            description: formatToastText(optionsToastText.suggestionCountDetail, { count: suggestions.length }),
            tone: 'success',
          });
        } finally {
          setLoading(null);
        }
      },
      onApplyTaskResults: async (options: { backupBeforeApply: boolean }) => {
        if (loading) return;
        setLoading('applyTaskResults');
        try {
          await runActionAndReload({
            action: () => extensionApi.applyTaskResults(options),
            refreshErrorLabel: '[Main] 应用检查结果后刷新仪表盘失败:',
          });
          setReviewContinueAfterConfirm(false);
          pushToast({ title: optionsToastText.applyTaskResultsSuccess, tone: 'success' });
        } finally {
          setLoading(null);
        }
      },
      onResetWorkflow: async () => {
        if (loading) return;
        setLoading('resetWorkflow');
        try {
          await runActionAndReload({
            action: () => extensionApi.resetReviewWorkflow(),
            refreshErrorLabel: '[Main] 重置 review 工作流后刷新仪表盘失败:',
          });
        } finally {
          setLoading(null);
        }
      },
      onOpenReviewHistory: async () => {
        if (loading) return;
        setLoading('openReviewHistory');
        try {
          await pageEntryActions.openReviewHistory();
        } finally {
          setLoading(null);
        }
      },
      onOpenSettings: () => {
        void pageEntryActions.openSettings();
      },
      onOpenCloudSettings: async () => {
        await openPageInNewTab('options', '?tab=cloud');
      },
      onOpenLogs: async () => {
        await openPageInNewTab('options', '?tab=logs');
      },
      onClearLogs: async () => {
        await runActionAndReload({
          action: () => extensionApi.clearLogs(),
          refreshErrorLabel: '[Main] 清空日志后刷新仪表盘失败:',
        });
      },
      onClearTaskResults: async () => {
        await runActionAndReload({
          action: () => extensionApi.clearTaskResults(),
          refreshErrorLabel: '[Main] 清空任务结果后刷新仪表盘失败:',
        });
      },
      onRunBrokenLinkCheck: async () => {
        if (loading) return;
        setLoading('runBrokenLinkCheck');
        try {
          await runActionAndReload({
            action: () => extensionApi.runBrokenLinkCheck(),
            refreshErrorLabel: '[Main] 执行失效链接检查后刷新仪表盘失败:',
          });
        } finally {
          setLoading(null);
        }
      },
      onRunDuplicateCheck: async () => {
        if (loading) return;
        setLoading('runDuplicateCheck');
        try {
          await runActionAndReload({
            action: () => extensionApi.runDuplicateCheck(),
            refreshErrorLabel: '[Main] 执行重复书签检查后刷新仪表盘失败:',
          });
        } finally {
          setLoading(null);
        }
      },
      onRunReviewWorkspaceTasks: async () => {
        if (loading) return;
        if (reviewScopeIds.length === 0) return;
        if (!Object.values(reviewTasks).some(Boolean)) return;

        const controller = new AbortController();
        const selectedSteps = getReviewWorkspaceSteps(reviewTasks).filter((step) => step !== 'organizeBookmarks');
        const labels: Record<keyof ReviewTaskSelection, string> = {
          brokenLinks: '检测失效链接',
          duplicateBookmarks: '检测重复书签',
          organizeBookmarks: '整理书签',
        };

        reviewWorkspaceAbortRef.current = controller;
        setLoading('runReviewWorkspaceTasks');
        try {
          const nextDashboard = await runActionAndReload({
            action: async () => {
              for (const [index, stepKey] of selectedSteps.entries()) {
                if (controller.signal.aborted) {
                  return;
                }

                setReviewExecutionState({
                  currentStepKey: stepKey,
                  currentStepLabel: labels[stepKey],
                  completedSteps: index,
                  totalSteps: Math.max(1, selectedSteps.length),
                  logs: [],
                });

                if (stepKey === 'brokenLinks') {
                  await extensionApi.runBrokenLinkCheck(reviewScopeIds, controller.signal, (progress) => {
                    setReviewExecutionState((current) => current ? {
                      ...current,
                      logs: progress.logs,
                      runtimeCard: progress.runtimeCard,
                    } : current);
                  });
                }
                if (stepKey === 'duplicateBookmarks') {
                  await extensionApi.runDuplicateCheck(reviewScopeIds, controller.signal, (progress) => {
                    setReviewExecutionState((current) => current ? {
                      ...current,
                      logs: progress.logs,
                      runtimeCard: progress.runtimeCard,
                    } : current);
                  });
                }
              }
              return extensionApi.getDashboard();
            },
            refreshErrorLabel: '[Main] 执行 review 工作区任务后刷新仪表盘失败:',
          });

          const latestTaskResults = nextDashboard?.taskResults ?? data?.taskResults ?? { brokenLinks: null, duplicateBookmarks: null };
          const nextAction = getReviewWorkspaceNextAction(latestTaskResults, reviewTasks);
          if (nextAction === 'confirm') {
            setReviewContinueAfterConfirm(reviewTasks.organizeBookmarks);
            return;
          }

          if (nextAction === 'organize' && !controller.signal.aborted) {
            const skippedChecks = [
              reviewTasks.brokenLinks ? '失效链接' : null,
              reviewTasks.duplicateBookmarks ? '重复书签' : null,
            ].filter(Boolean);
            const organizeHint = skippedChecks.length === 0
              ? undefined
              : skippedChecks.length === 2
                ? '未发现失效链接和重复书签，已直接进入整理书签'
                : `未发现${skippedChecks[0]}，已直接进入整理书签`;
            await startOrganizeAndGenerate(reviewScopeIds, organizeHint);
          }
        } catch (error) {
          if (!(error instanceof DOMException && error.name === 'AbortError')) {
            throw error;
          }
        } finally {
          reviewWorkspaceAbortRef.current = null;
          setReviewExecutionState(null);
          setLoading(null);
        }
      },
      onCancelReviewWorkspaceTasks: async () => {
        await workspaceTaskEntryActions.cancelWorkspaceTasks();
      },
      onConfirmReviewIssues: async () => {
        if (loading) return;
        const selections = getReviewConfirmationSelections(data?.taskResults ?? { brokenLinks: null, duplicateBookmarks: null }, reviewTasks);
        setLoading('confirmReviewIssues');
        try {
          if (reviewTasks.brokenLinks && data?.taskResults.brokenLinks && !data.taskResults.brokenLinks.confirmed) {
            await extensionApi.updateBrokenLinkSelections(selections.brokenLinkIds, { markConfirmed: true });
          }
          if (reviewTasks.duplicateBookmarks && data?.taskResults.duplicateBookmarks && !data.taskResults.duplicateBookmarks.confirmed) {
            await extensionApi.updateDuplicateBookmarkSelections(selections.duplicateBookmarkIds, { markConfirmed: true });
          }
          if (reviewContinueAfterConfirm) {
            setReviewExecutionState({
              currentStepKey: 'organizeBookmarks',
              currentStepLabel: '整理书签',
              completedSteps: 0,
              totalSteps: 1,
              logs: ['正在切换到整理书签…'],
              runtimeCard: {
                title: '正在切换到整理书签...',
                statusLabel: '运行中',
                progressLabel: null,
                percent: 100,
                summaryText: '当前范围检查完成',
                summaryHighlight: '正在进入整理阶段',
              },
            });
            setLoading('runReviewWorkspaceTasks');
          }
          await reload();
          if (reviewContinueAfterConfirm) {
            setReviewContinueAfterConfirm(false);
            await startOrganizeAndGenerate(reviewScopeIds, '正在切换到整理书签…', { preserveLoading: true });
          }
        } catch (error) {
          if (!(error instanceof DOMException && error.name === 'AbortError')) {
            throw error;
          }
        } finally {
          setLoading(null);
        }
      },
      onBrokenLinkSelectionChange: async (selectedIds: string[]) => {
        await extensionApi.updateBrokenLinkSelections(selectedIds);
        await reload();
      },
      onDuplicateBookmarkSelectionChange: async (selectedIds: string[]) => {
        await extensionApi.updateDuplicateBookmarkSelections(selectedIds);
        await reload();
      },
      onTestWebdav: async (settings: SettingsData): Promise<ConnectionTestResult> => {
        return runActionAndReload({
          action: () => extensionApi.testWebdavConnection(settings),
          refreshErrorLabel: '[Main] 测试 WebDAV 后刷新仪表盘失败:',
        });
      },
      onTestAi: async (settings: SettingsData): Promise<ConnectionTestResult> => {
        return runActionAndReload({
          action: () => extensionApi.testAiConnection(settings),
          refreshErrorLabel: '[Main] 测试 AI 后刷新仪表盘失败:',
        });
      },
    }),
    [loading, pageEntryActions, pushToast, reload, reviewScopeIds, reviewTasks, workspaceTaskEntryActions]
  );

  if (page === 'options') {
    return (
      <OptionsPage
        data={dashboardData}
        isBootstrapping={isBootstrapping}
        draft={draft}
        loading={loading}
        onClearLogs={actions.onClearLogs}
        onCreateBackup={actions.onCreateBackup}
        onDeleteBackup={actions.onDeleteBackup}
        onClearLocalBookmarks={actions.onClearLocalBookmarks}
        onExportConfigBackup={actions.onExportConfigBackup}
        onImportConfigBackupFile={actions.onImportConfigBackupFile}
        onInspectConfigBackupFile={actions.onInspectConfigBackupFile}
        onDraftChange={setDraft}
        onRefresh={actions.onRefresh}
        onRestoreBackup={actions.onRestoreBackup}
        onSave={actions.onSave}
        onSyncMerge={actions.onSyncMerge}
        onSyncPull={actions.onSyncPull}
        onSyncPush={actions.onSyncPush}
        onTestAi={actions.onTestAi}
        onTestWebdav={actions.onTestWebdav}
      />
    );
  }

  if (page === 'review') {
    return (
            <ReviewPage
            onRunWorkspaceTasks={actions.onRunReviewWorkspaceTasks}
            onCancelWorkspaceTasks={actions.onCancelReviewWorkspaceTasks}
            onBackToSelection={clearReviewWorkspaceOutput}
            onGenerateSuggestions={actions.onGenerateSuggestions}
            onRerunSuggestions={actions.onRerunSuggestions}
            onCancelGenerateSuggestions={actions.onCancelGenerateSuggestions}
            onApplySuggestions={actions.onApplySuggestions}
            onApplyTaskResults={actions.onApplyTaskResults}
            onConfirmReviewIssues={actions.onConfirmReviewIssues}
            onRefreshResults={() => reload()}
            onBrokenLinkSelectionChange={actions.onBrokenLinkSelectionChange}
            onDuplicateBookmarkSelectionChange={actions.onDuplicateBookmarkSelectionChange}
            scopeGroups={reviewScopeGroups}
            scopeState={reviewScopeState}
            selectedScopeIds={reviewScopeIds}
            tasks={reviewTasks}
            onScopeChange={setReviewScopeIds}
            onTasksChange={setReviewTasks}
            onRetryScopeLoad={loadReviewScopeGroups}
            executionState={reviewExecutionState}
            generateProgress={generateProgress}
            loading={loading}
            workflow={
              data?.reviewWorkflow ?? {
                stage: 'idle',
                stages: {
                  folder_review: null,
                  global_dedupe: null,
                  suggestions_ready: null,
                },
                }
            }
            suggestions={data?.suggestions ?? []}
            taskResults={data?.taskResults ?? { brokenLinks: null, duplicateBookmarks: null }}
        />
    );
  }

  if (page === 'auto-organize') {
    return (
      <AutoOrganizePage
        suggestions={pendingAutoOrganizeSuggestions}
        recentFolder={autoOrganizeRecentFolder}
        folderOptions={autoOrganizeFolders}
        loading={loading}
        onSelectSuggestion={() => {}}
        onSelectFolder={async (payload) => {
          setLoading('autoOrganizeSelectFolder');
          try {
            await extensionApi.updateAutoOrganizeSuggestionTarget(payload);
            setAutoOrganizeSuggestions((current) => syncAutoOrganizeSuggestionsAfterTargetChange({ suggestions: current, payload }));
          } catch (error) {
            console.error('[Main] 更新自动整理目标目录失败:', error);
          } finally {
            await refreshAutoOrganizeSuggestions();
            setLoading(null);
          }
        }}
        onTitleChange={async (payload) => {
          setLoading('autoOrganizeTitle');
          try {
            await extensionApi.updateAutoOrganizeSuggestionTitle(payload);
            setAutoOrganizeSuggestions((current) => syncAutoOrganizeSuggestionsAfterTitleChange({ suggestions: current, payload }));
          } catch (error) {
            console.error('[Main] 更新自动整理标题失败:', error);
          } finally {
            await refreshAutoOrganizeSuggestions();
            setLoading(null);
          }
        }}
        onApply={async (suggestionId) => {
          setLoading('autoOrganizeApply');
          try {
            await extensionApi.applyAutoOrganizeSuggestion(suggestionId);
            setAutoOrganizeSuggestions((current) => syncAutoOrganizeSuggestionsAfterApply({ suggestions: current, suggestionId }));
          } catch (error) {
            console.error('[Main] 应用自动整理建议失败:', error);
          } finally {
            await refreshAutoOrganizeSuggestions();
            await refreshAutoOrganizeRecentFolder();
            setLoading(null);
          }
        }}
        onDismiss={async (suggestionId) => {
          setLoading('autoOrganizeDismiss');
          try {
            await extensionApi.dismissAutoOrganizeSuggestion(suggestionId);
            setAutoOrganizeSuggestions((current) => syncAutoOrganizeSuggestionsAfterDismiss({ suggestions: current, suggestionId }));
          } catch (error) {
            console.error('[Main] 忽略自动整理建议失败:', error);
          } finally {
            await refreshAutoOrganizeSuggestions();
            setLoading(null);
          }
        }}
      />
    );
  }

  return (
    <PopupPage
      data={dashboardData}
      isBootstrapping={isBootstrapping}
      loading={loading}
      onCreateBackup={actions.onCreateBackup}
      onSyncMerge={actions.onSyncMerge}
      onOpenCloudSettings={actions.onOpenCloudSettings}
      onOpenLogs={actions.onOpenLogs}
      onOpenReview={actions.onOpenReview}
      onOpenInbox={actions.onOpenInbox}
      onOpenSettings={actions.onOpenSettings}
      onRefresh={actions.onRefresh}
      onSyncPull={actions.onSyncPull}
      onSyncPush={actions.onSyncPush}
      showInbox={inboxEnabled}
      inboxBadge={pendingAutoOrganizeSuggestions.length > 0 ? String(pendingAutoOrganizeSuggestions.length) : null}
    />
  );
}

const target = document.getElementById('app');

if (!target) {
  throw new Error('app root missing');
}

ReactDOM.createRoot(target).render(
  <React.StrictMode>
    <ErrorBoundary>
      <ToastProvider>
        {/* 页面壳按需加载：分块很小，短暂空窗即可，不再显示「正在打开…」占位 */}
        <React.Suspense fallback={null}>
          <App />
        </React.Suspense>
      </ToastProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
