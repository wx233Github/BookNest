import { getCurrentAutoOrganizeSuggestion } from '@/lib/auto-organize-queue';
import { getRuntimePlatformState } from '@/lib/runtime-platform';
import { getAutoOrganizeFolderOptions as getAutoOrganizeFolderOptionsService, searchBookmarks } from '@/core/services';
import type { AutoOrganizeFolderOption } from '@/core/types/auto-organize';
import type { DashboardData } from '@/lib/dashboard-types';
import type { ReviewProgressUpdate } from '@/lib/suggestion-generation';
import type { ReviewScopeGroup } from '@/lib/review-workspace-types';
import type { SettingsData } from '@/lib/dashboard-types';
import type { StorageAdapter } from '@/core/adapters/storage';
import type { SyncProgress } from '@/core/types/sync';
import type { SaveSettingsResult } from '@/lib/settings-actions';
import type { SearchOptions, SearchResult } from '@/core/services/bookmark-search';
import type { ConfigBackupScope } from '@/core/types/config-backup';
import type { ConfigBackupImportSummary } from '@/lib/config-backup-entry-actions';

type ConnectionTestResult = {
  ok: boolean;
  message: string;
};

type RuntimePlatformState = Awaited<ReturnType<typeof getRuntimePlatformState>>;
type AutoOrganizeSuggestionReader = Pick<StorageAdapter, 'getAutoOrganizeSuggestions' | 'getAutoOrganizeRecentFolder'>;

export const createReviewProgressState = (title: string, percent: number, logs: string[]) => ({ title, percent, logs });

export const createExtensionApi = (deps: {
  externalUrlAction: { open: (url: string) => Promise<void> };
  reviewScopeAction: { getGroups: () => Promise<ReviewScopeGroup[]> };
  dashboardLoader: {
    getDashboard: () => Promise<DashboardData>;
    getDashboardFromCache?: () => Promise<DashboardData | null>;
  };
  settingsActions: { saveSettings: (settings: SettingsData) => Promise<SaveSettingsResult> };
  syncEntryActions: { syncPush: () => Promise<void>; syncPull: () => Promise<void>; syncMerge: () => Promise<void> };
  backupEntryActions: {
    createBackup: () => Promise<void>;
    restoreBackup: (filename: string, onProgress?: (progress: SyncProgress) => void) => Promise<void>;
    deleteBackup: (filename: string) => Promise<void>;
    listBackups: () => Promise<{ filename: string; createdAt: string; size?: number; permanent?: boolean; bookmarkCount?: number; folderCount?: number }[]>;
    setBackupPermanent?: (filename: string, permanent: boolean) => Promise<void>;
  };
  bookmarkMaintenanceActions: {
    clearLocalBookmarks: () => Promise<{ removed: number }>;
  };
  configBackupEntryActions: {
    exportConfigBackup: (scope: ConfigBackupScope, fallbackSettings?: SettingsData) => Promise<string>;
    importConfigBackupFile: (text: string) => Promise<ConfigBackupImportSummary>;
    inspectConfigBackupFile: (text: string) => Promise<ConfigBackupImportSummary & { scopeLabel: string }>;
  };
  reviewEntryActions: {
    clearLogs: () => Promise<void>;
    clearTaskResults: () => Promise<void>;
  };
  reviewStartEntryActions: {
    startFolderReview: (scopeIds?: string[], signal?: AbortSignal) => Promise<void>;
    startGlobalReview: () => Promise<void>;
  };
  suggestionGenerationAction: {
    run: (signal?: AbortSignal, onProgress?: (state: ReviewProgressUpdate) => void) => Promise<void>;
  };
  suggestionEntryActions: {
    applySuggestions: (suggestionIds: string[], options?: { backupBeforeApply?: boolean }) => Promise<void>;
    updateSuggestionSelection: (suggestionId: string, selected: boolean) => Promise<void>;
    updateSuggestionSelections: (suggestionIds: string[], selected: boolean) => Promise<void>;
    updateSuggestionTargetFolder: (
      suggestionId: string,
      payload: { parentId: string; parentTitle: string },
    ) => Promise<void>;
  };
  reviewResetAction: { run: () => Promise<void> };
  reviewWorkspaceClearAction: { run: () => Promise<void> };
  duplicateCheckAction: { run: (scopeIds?: string[], signal?: AbortSignal, onProgress?: (state: ReviewProgressUpdate) => void) => Promise<void> };
  brokenLinkCheckAction: { run: (scopeIds?: string[], signal?: AbortSignal, onProgress?: (state: ReviewProgressUpdate) => void) => Promise<void> };
  taskResultSelectionActions: {
    updateBrokenLinkSelections: (selectedIds: string[], options?: { markConfirmed?: boolean }) => Promise<void>;
    updateDuplicateBookmarkSelections: (selectedIds: string[], options?: { markConfirmed?: boolean }) => Promise<void>;
  };
  taskResultApplyAction: {
    run: (options?: { backupBeforeApply?: boolean }) => Promise<void>;
  };
  cancelSuggestionGeneration: () => void;
  rerunSuggestions: (
    runSuggestions: (
      signal?: AbortSignal,
      onProgress?: (state: ReviewProgressUpdate) => void,
    ) => Promise<void>,
    signal?: AbortSignal,
    onProgress?: (state: ReviewProgressUpdate) => void,
  ) => Promise<void>;
  storageAdapter: AutoOrganizeSuggestionReader;
  generateAutoOrganizeSuggestion: (bookmarkId: string) => Promise<unknown>;
  bookmarkAdapter: Parameters<typeof getAutoOrganizeFolderOptionsService>[0];
  autoOrganizeEntryActions: {
    updateTarget: (payload: { suggestionId: string; parentId: string; parentPath: string }) => Promise<void>;
    updateTitle: (payload: { suggestionId: string; title: string }) => Promise<void>;
    apply: (suggestionId?: string | null) => Promise<void>;
    dismiss: (suggestionId?: string | null) => Promise<void>;
  };
  connectionTestActions: {
    testWebdavConnection: (settings: SettingsData) => Promise<ConnectionTestResult>;
    testAiConnection: (settings: SettingsData) => Promise<ConnectionTestResult>;
  };
}) => ({
  createReviewProgressState,
  openExternalUrl: async (url: string) => {
    await deps.externalUrlAction.open(url);
  },
  getReviewScopeGroups: async (): Promise<ReviewScopeGroup[]> => {
    return deps.reviewScopeAction.getGroups();
  },
  getDashboard: async () => {
    return deps.dashboardLoader.getDashboard();
  },
  // 首屏用：命中上次比对缓存才返回，否则 null，由调用方等真实加载
  getDashboardFromCache: async (): Promise<DashboardData | null> => {
    return deps.dashboardLoader.getDashboardFromCache ? deps.dashboardLoader.getDashboardFromCache() : null;
  },
  saveSettings: async (settings: SettingsData): Promise<SaveSettingsResult> => {
    return deps.settingsActions.saveSettings(settings);
  },
  syncPush: async () => {
    await deps.syncEntryActions.syncPush();
  },
  syncPull: async () => {
    await deps.syncEntryActions.syncPull();
  },
  syncMerge: async () => {
    await deps.syncEntryActions.syncMerge();
  },
  createBackup: async () => {
    await deps.backupEntryActions.createBackup();
  },
  restoreBackup: async (filename: string, onProgress?: (progress: SyncProgress) => void) => {
    await deps.backupEntryActions.restoreBackup(filename, onProgress);
  },
  deleteBackup: async (filename: string) => {
    await deps.backupEntryActions.deleteBackup(filename);
  },
  listBackups: async () => {
    return deps.backupEntryActions.listBackups();
  },
  exportConfigBackup: async (scope: ConfigBackupScope, fallbackSettings?: SettingsData): Promise<string> => {
    return deps.configBackupEntryActions.exportConfigBackup(scope, fallbackSettings);
  },
  importConfigBackupFile: async (text: string): Promise<ConfigBackupImportSummary> => {
    return deps.configBackupEntryActions.importConfigBackupFile(text);
  },
  inspectConfigBackupFile: async (text: string) => {
    return deps.configBackupEntryActions.inspectConfigBackupFile(text);
  },
  clearLocalBookmarks: async () => {
    return deps.bookmarkMaintenanceActions.clearLocalBookmarks();
  },
  setBackupPermanent: async (filename: string, permanent: boolean) => {
    if (!deps.backupEntryActions.setBackupPermanent) {
      throw new Error('当前版本不支持永久保留备份');
    }
    await deps.backupEntryActions.setBackupPermanent(filename, permanent);
  },
  clearLogs: async () => {
    await deps.reviewEntryActions.clearLogs();
  },
  startFolderReview: async (scopeIds?: string[], signal?: AbortSignal) => {
    await deps.reviewStartEntryActions.startFolderReview(scopeIds, signal);
  },
  startGlobalReview: async () => {
    await deps.reviewStartEntryActions.startGlobalReview();
  },
  generateSuggestions: async (signal?: AbortSignal, onProgress?: (state: ReviewProgressUpdate) => void) => {
    await deps.suggestionGenerationAction.run(signal, onProgress);
  },
  applySuggestions: async (suggestionIds: string[], options?: { backupBeforeApply?: boolean }) => {
    await deps.suggestionEntryActions.applySuggestions(suggestionIds, options);
  },
  updateSuggestionSelection: async (suggestionId: string, selected: boolean) => {
    await deps.suggestionEntryActions.updateSuggestionSelection(suggestionId, selected);
  },
  updateSuggestionSelections: async (suggestionIds: string[], selected: boolean) => {
    await deps.suggestionEntryActions.updateSuggestionSelections(suggestionIds, selected);
  },
  updateSuggestionTargetFolder: async (suggestionId: string, payload: { parentId: string; parentTitle: string }) => {
    await deps.suggestionEntryActions.updateSuggestionTargetFolder(suggestionId, payload);
  },
  resetReviewWorkflow: async () => {
    await deps.reviewResetAction.run();
  },
  clearReviewWorkspace: async () => {
    await deps.reviewWorkspaceClearAction.run();
  },
  runDuplicateCheck: async (scopeIds?: string[], signal?: AbortSignal, onProgress?: (state: ReviewProgressUpdate) => void) => {
    await deps.duplicateCheckAction.run(scopeIds, signal, onProgress);
  },
  runBrokenLinkCheck: async (scopeIds?: string[], signal?: AbortSignal, onProgress?: (state: ReviewProgressUpdate) => void) => {
    await deps.brokenLinkCheckAction.run(scopeIds, signal, onProgress);
  },
  clearTaskResults: async () => {
    await deps.reviewEntryActions.clearTaskResults();
  },
  updateBrokenLinkSelections: async (selectedIds: string[], options?: { markConfirmed?: boolean }) => {
    await deps.taskResultSelectionActions.updateBrokenLinkSelections(selectedIds, options);
  },
  updateDuplicateBookmarkSelections: async (selectedIds: string[], options?: { markConfirmed?: boolean }) => {
    await deps.taskResultSelectionActions.updateDuplicateBookmarkSelections(selectedIds, options);
  },
  applyTaskResults: async (options?: { backupBeforeApply?: boolean }) => {
    await deps.taskResultApplyAction.run(options);
  },
  cancelGenerateSuggestions: async () => {
    deps.cancelSuggestionGeneration();
  },
  rerunSuggestions: async (signal?: AbortSignal, onProgress?: (state: ReviewProgressUpdate) => void) => {
    await deps.rerunSuggestions(
      (nextSignal, nextOnProgress) => deps.suggestionGenerationAction.run(nextSignal, nextOnProgress),
      signal,
      onProgress,
    );
  },
  generateAutoOrganizeSuggestion: async (bookmarkId: string) => {
    return deps.generateAutoOrganizeSuggestion(bookmarkId);
  },
  getRuntimePlatform: async (): Promise<RuntimePlatformState> => getRuntimePlatformState(),
  getAutoOrganizeSuggestions: async () => deps.storageAdapter.getAutoOrganizeSuggestions(),
  getAutoOrganizeSuggestion: async (suggestionId?: string | null) => {
    return getCurrentAutoOrganizeSuggestion(deps.storageAdapter, suggestionId);
  },
  getAutoOrganizeRecentFolder: async () => deps.storageAdapter.getAutoOrganizeRecentFolder(),
  getAutoOrganizeFolderOptions: async (): Promise<AutoOrganizeFolderOption[]> => getAutoOrganizeFolderOptionsService(deps.bookmarkAdapter),
  updateAutoOrganizeSuggestionTarget: async (payload: { suggestionId: string; parentId: string; parentPath: string }) => {
    await deps.autoOrganizeEntryActions.updateTarget(payload);
  },
  updateAutoOrganizeSuggestionTitle: async (payload: { suggestionId: string; title: string }) => {
    await deps.autoOrganizeEntryActions.updateTitle(payload);
  },
  applyAutoOrganizeSuggestion: async (suggestionId?: string | null) => {
    await deps.autoOrganizeEntryActions.apply(suggestionId);
  },
  dismissAutoOrganizeSuggestion: async (suggestionId?: string | null) => {
    await deps.autoOrganizeEntryActions.dismiss(suggestionId);
  },
  testWebdavConnection: async (settings: SettingsData): Promise<ConnectionTestResult> => {
    return deps.connectionTestActions.testWebdavConnection(settings);
  },
  testAiConnection: async (settings: SettingsData): Promise<ConnectionTestResult> => {
    return deps.connectionTestActions.testAiConnection(settings);
  },
  searchBookmarks: async (query: string, options?: SearchOptions): Promise<SearchResult[]> => {
    return searchBookmarks(deps.bookmarkAdapter, query, options);
  },
});
