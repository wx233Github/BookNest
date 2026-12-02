import { createAutoOrganizeEntryActions } from '@/lib/auto-organize-entry-actions';
import { createExternalUrlAction } from '@/lib/external-url-action';
import { createSuggestionGenerationAction } from '@/lib/suggestion-generation';
import { createBackupEntryActions } from '@/lib/backup-entry-actions';
import { createBookmarkMaintenanceActions } from '@/lib/bookmark-maintenance-actions';
import { createConfigBackupEntryActions } from '@/lib/config-backup-entry-actions';
import { throwIfAborted } from '@/lib/broken-link-probe';
import { createBrokenLinkCheckAction } from '@/lib/broken-link-check-action';
import { createConnectionTestActions } from '@/lib/connection-test-actions';
import { testAiConnection, testWebdavConnection } from '@/lib/connection-tests';
import { createReviewEntryActions } from '@/lib/review-entry-actions';
import { createReviewResetAction } from '@/lib/review-reset-action';
import { createReviewWorkspaceClearAction } from '@/lib/review-workspace-clear-action';
import { createReviewScopeAction } from '@/lib/review-scope-action';
import { createReviewStartEntryActions } from '@/lib/review-start-entry-actions';
import { createSuggestionEntryActions } from '@/lib/suggestion-entry-actions';
import { createDuplicateCheckAction } from '@/lib/duplicate-check-action';
import { prepareFolderReviewStart, prepareGlobalReviewStart } from '@/lib/review-start';
import { buildReviewScopeGroups, pickScopedNodes } from '@/lib/review-scope';
import { createSettingsActions } from '@/lib/settings-actions';
import { createSyncEntryActions } from '@/lib/sync-entry-actions';
import { createSyncMergeAction } from '@/lib/sync-merge-action';
import { executeSuggestionApplications } from '@/lib/suggestion-apply';
import { createTaskResultSelectionActions } from '@/lib/task-result-selection-actions';
import { createTaskResultApplyAction } from '@/lib/task-result-apply-action';
import type { SettingsData, DashboardData } from '@/lib/dashboard-types';
import type { StorageAdapter } from '@/core/adapters/storage';
import type { BookmarkAdapter } from '@/core/adapters/bookmark';
import type { NetworkAdapter } from '@/core/adapters/network';
import type { TaskResultsState } from '@/core/types/task-results';
import type { BackupManager, ConflictResolver, SyncEngine } from '@/core/services';
import type { SyncProgress } from '@/core/types/sync';
import { shouldCreateSyncBackup } from '@/lib/sync-backup-policy';
import { writeSyncRuntime } from '@/lib/sync-runtime';
import { readCachedCompare, writeCachedCompare } from '@/lib/compare-cache';
import { applyPostSyncCompareTruth } from '@/lib/sync-compare-truth';
import type { ReviewScopeGroup } from '@/lib/review-workspace-types';

type PushLog = (
  message: string,
  level?: 'info' | 'warning' | 'error',
  meta?: { action: 'push' | 'pull' | 'merge'; added?: number; modified?: number; deleted?: number; count?: number; durationMs?: number },
) => Promise<void>;
type ReviewStage = DashboardData['reviewWorkflow']['stage'];
type MinimalStorageAdapter = Pick<
  StorageAdapter,
  | 'getSettings'
  | 'setSettings'
  | 'clearLogs'
  | 'clearTaskResults'
  | 'getSuggestions'
  | 'setSuggestions'
  | 'getLogs'
  | 'setLogs'
  | 'getLocalBookmarks'
  | 'setLocalBookmarks'
  | 'clearSyncBaseline'
  | 'getAutoOrganizeSuggestions'
  | 'setAutoOrganizeSuggestions'
  | 'setAutoOrganizeRecentFolder'
>;
type MinimalBookmarkAdapter = Pick<
  BookmarkAdapter,
  'getTree' | 'createBookmark' | 'updateBookmark' | 'moveBookmark' | 'deleteBookmark'
>;
type MinimalNetworkAdapter = Pick<NetworkAdapter, 'fetch'>;
type MinimalConflictResolver = Pick<ConflictResolver, 'setStrategy'>;
type SyncEngineLike = Pick<SyncEngine, 'push' | 'pull' | 'merge' | 'compare'> | null;
type BackupManagerLike = Pick<BackupManager, 'createBackup' | 'restoreBackup' | 'deleteBackup' | 'listBackups'> & Partial<Pick<BackupManager, 'setBackupPermanent'>> | null;

export const createExtensionActionBundle = (deps: {
  storageAdapter: MinimalStorageAdapter;
  bookmarkAdapter: MinimalBookmarkAdapter;
  networkAdapter: MinimalNetworkAdapter;
  conflictResolver: MinimalConflictResolver;
  getDashboard: () => DashboardData;
  setDashboard: (dashboard: DashboardData) => void;
  clearSuggestions: () => Promise<void>;
  pushLog: PushLog;
  getScopeIds: () => string[];
  setScopeIds: (scopeIds: string[]) => void;
  setAbortController: (controller: AbortController | null) => void;
  updateReviewStage: (stage: ReviewStage) => void;
  loadTaskResults: () => Promise<TaskResultsState>;
  saveTaskResults: (updater: (current: TaskResultsState) => TaskResultsState) => Promise<TaskResultsState>;
  initializeServices: (settings: SettingsData) => Promise<void>;
  getSyncEngine: () => SyncEngineLike;
  getBackupManager: () => BackupManagerLike;
  createConnectionTestActions?: typeof createConnectionTestActions;
  createExternalUrlAction?: typeof createExternalUrlAction;
  createReviewScopeAction?: typeof createReviewScopeAction;
  createReviewStartEntryActions?: typeof createReviewStartEntryActions;
  createReviewResetAction?: typeof createReviewResetAction;
  createReviewWorkspaceClearAction?: typeof createReviewWorkspaceClearAction;
  createSuggestionGenerationAction?: typeof createSuggestionGenerationAction;
  createSyncEntryActions?: typeof createSyncEntryActions;
  createAutoOrganizeEntryActions?: typeof createAutoOrganizeEntryActions;
  createTaskResultSelectionActions?: typeof createTaskResultSelectionActions;
  prepareFolderReviewStart?: typeof prepareFolderReviewStart;
  prepareGlobalReviewStart?: typeof prepareGlobalReviewStart;
  pickScopedNodes?: typeof pickScopedNodes;
  executeSuggestionApplications?: typeof executeSuggestionApplications;
}) => {
  const updateDashboard = (updater: (dashboard: DashboardData) => DashboardData) => {
    deps.setDashboard(updater(deps.getDashboard()));
  };
  const setCurrentSuggestions = (suggestions: DashboardData['suggestions']) => {
    updateDashboard((dashboard) => ({
      ...dashboard,
      suggestions,
    }));
  };

  const buildConnectionTestActions = deps.createConnectionTestActions ?? createConnectionTestActions;
  const buildExternalUrlAction = deps.createExternalUrlAction ?? createExternalUrlAction;
  const buildReviewScopeAction = deps.createReviewScopeAction ?? createReviewScopeAction;
  const buildReviewStartEntryActions = deps.createReviewStartEntryActions ?? createReviewStartEntryActions;
  const buildReviewResetAction = deps.createReviewResetAction ?? createReviewResetAction;
  const buildReviewWorkspaceClearAction = deps.createReviewWorkspaceClearAction ?? createReviewWorkspaceClearAction;
  const buildSuggestionGenerationAction = deps.createSuggestionGenerationAction ?? createSuggestionGenerationAction;
  const buildSyncEntryActions = deps.createSyncEntryActions ?? createSyncEntryActions;
  const buildAutoOrganizeEntryActions = deps.createAutoOrganizeEntryActions ?? createAutoOrganizeEntryActions;
  const buildTaskResultSelectionActions = deps.createTaskResultSelectionActions ?? createTaskResultSelectionActions;
  const runPrepareFolderReviewStart = deps.prepareFolderReviewStart ?? prepareFolderReviewStart;
  const runPrepareGlobalReviewStart = deps.prepareGlobalReviewStart ?? prepareGlobalReviewStart;
  const runPickScopedNodes = deps.pickScopedNodes ?? pickScopedNodes;
  const runExecuteSuggestionApplications = deps.executeSuggestionApplications ?? executeSuggestionApplications;

  const connectionTestActions = buildConnectionTestActions({
    networkAdapter: deps.networkAdapter,
    pushLog: deps.pushLog,
    runWebdavTest: testWebdavConnection,
    runAiTest: testAiConnection,
  });

  const settingsActions = createSettingsActions({
    updateDashboardSettings: (settings) => {
      updateDashboard((dashboard) => ({
        ...dashboard,
        settings,
      }));
    },
    setConflictStrategy: (strategy) => {
      deps.conflictResolver.setStrategy(strategy);
    },
    persistSettings: async (settings) => {
      await deps.storageAdapter.setSettings(settings);
    },
    initializeServices: deps.initializeServices,
  });

  const syncMergeAction = createSyncMergeAction({
    getSettings: () => deps.storageAdapter.getSettings(),
    setStrategy: (strategy) => {
      deps.conflictResolver.setStrategy(strategy);
    },
    runMerge: async (onProgress?: (progress: SyncProgress) => void) => {
      const syncEngine = deps.getSyncEngine();
      if (!syncEngine) {
        throw new Error('syncEngine unavailable');
      }
      return syncEngine.merge(onProgress);
    },
  });

  const reviewEntryActions = createReviewEntryActions({
    getDashboard: deps.getDashboard,
    setDashboard: deps.setDashboard,
    clearLogsInStorage: () => deps.storageAdapter.clearLogs(),
    clearTaskResultsInStorage: () => deps.storageAdapter.clearTaskResults(),
  });

  const reviewResetAction = buildReviewResetAction({
    getDashboard: deps.getDashboard,
    setDashboard: deps.setDashboard,
    getScopeIds: deps.getScopeIds,
    setScopeIds: deps.setScopeIds,
    clearSuggestions: deps.clearSuggestions,
    pushLog: deps.pushLog,
  });

  const reviewWorkspaceClearAction = buildReviewWorkspaceClearAction({
    getDashboard: deps.getDashboard,
    setDashboard: deps.setDashboard,
    getScopeIds: deps.getScopeIds,
    setScopeIds: deps.setScopeIds,
    getSuggestions: () => deps.storageAdapter.getSuggestions(),
    clearSuggestions: deps.clearSuggestions,
    restoreSuggestions: (suggestions) => deps.storageAdapter.setSuggestions(suggestions),
    loadTaskResults: deps.loadTaskResults,
    clearTaskResults: () => deps.storageAdapter.clearTaskResults(),
    restoreTaskResults: async (state) => {
      await deps.saveTaskResults(() => state);
    },
    pushLog: deps.pushLog,
  });

  const backupEntryActions = createBackupEntryActions({
    getBackupManager: deps.getBackupManager,
    pushLog: deps.pushLog,
  });

  const suggestionEntryActions = createSuggestionEntryActions({
    getSuggestions: () => deps.storageAdapter.getSuggestions(),
    setSuggestions: (suggestions) => deps.storageAdapter.setSuggestions(suggestions),
    setCurrentSuggestions,
    executeApplications: runExecuteSuggestionApplications,
    applyBookmarkAction: async (action) => {
      if (action.kind === 'create_folder') {
        const created = await deps.bookmarkAdapter.createBookmark({
          title: action.payload.title,
          parentId: action.payload.parentId,
        });
        return { parentId: created.id };
      }

      if (action.kind === 'update_title') {
        await deps.bookmarkAdapter.updateBookmark(action.sourceId, action.payload);
        return undefined;
      }

      if (action.kind === 'move') {
        await deps.bookmarkAdapter.moveBookmark(action.sourceId, action.payload.parentId);
        return undefined;
      }

      await deps.bookmarkAdapter.deleteBookmark(action.sourceId);
      return undefined;
    },
    backupBeforeApply: async () => backupEntryActions.createBackup(),
    pushLog: deps.pushLog,
    now: () => new Date().toISOString(),
  });

  const reviewStartEntryActions = buildReviewStartEntryActions({
    clearSuggestions: deps.clearSuggestions,
    getSuggestions: () => deps.storageAdapter.getSuggestions(),
    restoreSuggestions: (suggestions) => deps.storageAdapter.setSuggestions(suggestions),
    setCurrentSuggestions,
    getTree: () => deps.bookmarkAdapter.getTree(),
    getScopeIds: deps.getScopeIds,
    setScopeIds: deps.setScopeIds,
    updateReviewStage: deps.updateReviewStage,
    prepareFolderReviewStart: runPrepareFolderReviewStart,
    prepareGlobalReviewStart: runPrepareGlobalReviewStart,
    throwIfAborted,
    pushLog: deps.pushLog,
  });

  const duplicateCheckAction = createDuplicateCheckAction({
    getTree: () => deps.bookmarkAdapter.getTree(),
    pickScopedNodes: runPickScopedNodes,
    saveTaskResults: deps.saveTaskResults,
    getDashboard: deps.getDashboard,
    setDashboard: deps.setDashboard,
    pushLog: deps.pushLog,
    throwIfAborted,
  });

  const brokenLinkCheckAction = createBrokenLinkCheckAction({
    getTree: () => deps.bookmarkAdapter.getTree(),
    pickScopedNodes: runPickScopedNodes,
    networkAdapter: deps.networkAdapter,
    saveTaskResults: deps.saveTaskResults,
    getDashboard: deps.getDashboard,
    setDashboard: deps.setDashboard,
    pushLog: deps.pushLog,
    throwIfAborted,
  });

  const syncEntryActions = buildSyncEntryActions({
    isReady: () => Boolean(deps.getSyncEngine()),
    runPush: async (onProgress?: (progress: SyncProgress) => void) => {
      const syncEngine = deps.getSyncEngine();
      if (!syncEngine) {
        throw new Error('syncEngine unavailable');
      }
      return syncEngine.push(onProgress);
    },
    runPull: async (onProgress?: (progress: SyncProgress) => void) => {
      const syncEngine = deps.getSyncEngine();
      if (!syncEngine) {
        throw new Error('syncEngine unavailable');
      }
      return syncEngine.pull(onProgress);
    },
    runMerge: (onProgress) => syncMergeAction.run(onProgress),
    beforeSync: async () => {
      const settings = await deps.storageAdapter.getSettings();
      if (!settings?.general.backupOnSync) return;
      const backupManager = deps.getBackupManager();
      if (!backupManager) return;
      // 用同步中心已经拿到的比对结果判断是否需要备份：只为了决策再跑一次 compare
      // 等于每次同步多两次 WebDAV 往返，而页面上的比对就是用户刚刚看的那一份。
      if (shouldCreateSyncBackup(deps.getDashboard().compare)) {
        const result = await backupManager.createBackup('同步前自动备份');
        if (!result.success) throw new Error(result.error || '同步前备份失败，已取消同步');
      }
    },
    setCompareStatus: (status, bookmarkCount) => {
      // 同步成功即「两端已一致」这个事实已经确定：内存与缓存都要落到同步后的真值。
      // 原来只改 status 却留着同步前的云端数字，界面就出现 142/142 → 142/143 → 142/142 的抖动。
      // 优先用引擎回报的权威书签数：dashboard 快照可能还停在同步前的计数
      const total = bookmarkCount ?? deps.getDashboard().snapshot?.counts?.bookmarks;
      const applyPostSyncTruth = (compare: DashboardData['compare']): DashboardData['compare'] =>
        status === 'in_sync' ? applyPostSyncCompareTruth(compare, total) : { ...compare, status };

      updateDashboard((dashboard) => ({
        ...dashboard,
        compare: applyPostSyncTruth(dashboard.compare),
      }));

      void (async () => {
        try {
          const settings = await deps.storageAdapter.getSettings();
          const baseUrl = settings?.webdav?.baseUrl?.trim() ?? '';
          // 保留同步前的指纹：内容没变时首屏仍可跳过整份快照，变了自然失效重比
          const cached = await readCachedCompare(baseUrl);
          writeCachedCompare(baseUrl, applyPostSyncTruth(cached?.compare ?? deps.getDashboard().compare), {
            manifestChecksum: cached?.manifestChecksum,
            localChecksum: cached?.localChecksum,
          });
        } catch {
          /* 缓存写失败不影响同步结果 */
        }
      })();
    },
    setLastSyncedAt: (value, durationMs) => {
      updateDashboard((dashboard) => ({
        ...dashboard,
        syncState: {
          ...dashboard.syncState,
          lastSyncedAt: value,
          ...(typeof durationMs === 'number' ? { lastDurationMs: durationMs } : {}),
        },
      }));
    },
    setSyncProgress: (progress, action) => {
      updateDashboard((dashboard) => ({
        ...dashboard,
        syncState: {
          ...dashboard.syncState,
          progress,
        },
      }));
      // 同步中心的「同步中」块读的是 storage 里的 syncRuntime：页面状态只在同步结束后才刷新，
      // 只写内存快照的话阶段标签和进度条永远看不到。
      writeSyncRuntime(progress
        ? { syncing: true, action, phase: progress.phase, processed: progress.processed, total: progress.total }
        : { syncing: false, action });
    },
    pushLog: deps.pushLog,
  });

  const autoOrganizeEntryActions = buildAutoOrganizeEntryActions({
    storageAdapter: deps.storageAdapter,
    updateBookmark: (bookmarkId, payload) => deps.bookmarkAdapter.updateBookmark(bookmarkId, payload),
    moveBookmark: (bookmarkId, parentId) => deps.bookmarkAdapter.moveBookmark(bookmarkId, parentId),
    pushLog: deps.pushLog,
  });

  const suggestionGenerationAction = buildSuggestionGenerationAction({
    getSettings: () => deps.storageAdapter.getSettings(),
    loadTaskResults: deps.loadTaskResults,
    getTree: () => deps.bookmarkAdapter.getTree(),
    pickScopedNodes: runPickScopedNodes,
    getScopeIds: deps.getScopeIds,
    setAbortController: deps.setAbortController,
    getSuggestions: () => deps.storageAdapter.getSuggestions(),
    setSuggestions: (suggestions) => deps.storageAdapter.setSuggestions(suggestions),
    restoreSuggestions: (suggestions) => deps.storageAdapter.setSuggestions(suggestions),
    setCurrentSuggestions,
    clearSuggestions: deps.clearSuggestions,
    updateReviewStage: deps.updateReviewStage,
    pushLog: deps.pushLog,
    throwIfAborted,
  });

  const externalUrlAction = buildExternalUrlAction();
  const taskResultSelectionActions = buildTaskResultSelectionActions({
    saveTaskResults: deps.saveTaskResults,
    getDashboard: deps.getDashboard,
    setDashboard: deps.setDashboard,
  });
  const taskResultApplyAction = createTaskResultApplyAction({
    loadTaskResults: deps.loadTaskResults,
    createBackup: backupEntryActions.createBackup,
    deleteBookmark: (bookmarkId) => deps.bookmarkAdapter.deleteBookmark(bookmarkId),
    clearTaskResults: reviewEntryActions.clearTaskResults,
  });
  const reviewScopeAction = buildReviewScopeAction({
    getTree: () => deps.bookmarkAdapter.getTree(),
    buildGroups: buildReviewScopeGroups,
  });

  const bookmarkMaintenanceActions = createBookmarkMaintenanceActions({
    bookmarkAdapter: deps.bookmarkAdapter as unknown as BookmarkAdapter,
    pushLog: deps.pushLog,
    clearSyncBaseline: async () => {
      await deps.storageAdapter.clearSyncBaseline?.();
    },
  });

  const configBackupEntryActions = createConfigBackupEntryActions({
    storageAdapter: deps.storageAdapter as unknown as StorageAdapter,
    bookmarkAdapter: deps.bookmarkAdapter as unknown as BookmarkAdapter,
    pushLog: deps.pushLog,
  });

  return {
    connectionTestActions,
    settingsActions,
    syncMergeAction,
    reviewEntryActions,
    reviewResetAction,
    reviewWorkspaceClearAction,
    suggestionEntryActions,
    reviewStartEntryActions,
    duplicateCheckAction,
    brokenLinkCheckAction,
    syncEntryActions,
    backupEntryActions,
    configBackupEntryActions,
    bookmarkMaintenanceActions,
    autoOrganizeEntryActions,
    suggestionGenerationAction,
    externalUrlAction,
    taskResultSelectionActions,
    taskResultApplyAction,
    reviewScopeAction: reviewScopeAction as { getGroups: () => Promise<ReviewScopeGroup[]> },
  };
};
