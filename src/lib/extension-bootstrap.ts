import { createMockDashboardData } from '@/lib/dashboard-defaults';
import { ChromeStorageAdapter, ChromeBookmarkAdapter, ChromeNetworkAdapter } from '@/platforms/chrome/adapters';
import { FirefoxStorageAdapter, FirefoxBookmarkAdapter, FirefoxNetworkAdapter } from '@/platforms/firefox/adapters';
import { ConflictResolver, generateAutoOrganizeSuggestion as generateAutoOrganizeSuggestionService } from '@/core/services';
import { isFirefoxWebExtensionEnvironment } from '@/lib/extension-host';
import { createExtensionActionBundle } from '@/lib/extension-action-bundle';
import { createExtensionDashboardBundle } from '@/lib/extension-dashboard-bundle';
import { createExtensionReviewRuntime } from '@/lib/extension-review-runtime';
import { createExtensionApi } from '@/lib/extension-api';
import { createExtensionStorageActions } from '@/lib/extension-storage-actions';
import type { DashboardData, SettingsData } from '@/lib/dashboard-types';
import type { StorageAdapter } from '@/core/adapters/storage';
import type { BookmarkAdapter } from '@/core/adapters/bookmark';
import type { NetworkAdapter } from '@/core/adapters/network';

export const createExtensionBootstrap = (deps: {
  createStorageAdapter?: () => StorageAdapter;
  createBookmarkAdapter?: () => BookmarkAdapter;
  createNetworkAdapter?: () => NetworkAdapter;
  createConflictResolver?: () => ConflictResolver;
  createExtensionStorageActions?: typeof createExtensionStorageActions;
  createExtensionReviewRuntime?: typeof createExtensionReviewRuntime;
  createExtensionDashboardBundle?: typeof createExtensionDashboardBundle;
  createExtensionActionBundle?: typeof createExtensionActionBundle;
  createExtensionApi?: typeof createExtensionApi;
  generateAutoOrganizeSuggestion?: (payload: {
    bookmarkId: string;
    settings: SettingsData;
    storageAdapter: StorageAdapter;
    bookmarkAdapter: BookmarkAdapter;
  }) => Promise<unknown>;
} = {}) => {
  let mockData: DashboardData = createMockDashboardData();
  const setCurrentSuggestions = (suggestions: DashboardData['suggestions']) => {
    mockData = {
      ...mockData,
      suggestions,
    };
  };

  const storageAdapter = (deps.createStorageAdapter ?? (() => isFirefoxWebExtensionEnvironment() ? new FirefoxStorageAdapter() : new ChromeStorageAdapter()))();
  const bookmarkAdapter = (deps.createBookmarkAdapter ?? (() => isFirefoxWebExtensionEnvironment() ? new FirefoxBookmarkAdapter() : new ChromeBookmarkAdapter()))();
  const networkAdapter = (deps.createNetworkAdapter ?? (() => isFirefoxWebExtensionEnvironment() ? new FirefoxNetworkAdapter() : new ChromeNetworkAdapter()))();
  const conflictResolver = (deps.createConflictResolver ?? (() => new ConflictResolver()))();

  const buildExtensionStorageActions = deps.createExtensionStorageActions ?? createExtensionStorageActions;
  const buildExtensionReviewRuntime = deps.createExtensionReviewRuntime ?? createExtensionReviewRuntime;
  const buildExtensionDashboardBundle = deps.createExtensionDashboardBundle ?? createExtensionDashboardBundle;
  const buildExtensionActionBundle = deps.createExtensionActionBundle ?? createExtensionActionBundle;
  const buildExtensionApi = deps.createExtensionApi ?? createExtensionApi;
  const generateAutoOrganizeSuggestion = deps.generateAutoOrganizeSuggestion ?? generateAutoOrganizeSuggestionService;

  const extensionStorageActions = buildExtensionStorageActions({
    storageAdapter,
    onLoadTaskResultsError: (error) => {
      console.warn('[Extension] 加载检查结果失败:', error);
    },
  });

  const { pushLog, clearSuggestions, loadTaskResults, saveTaskResults } = extensionStorageActions;
  const persistSuggestions = async (suggestions: DashboardData['suggestions']) => {
    await storageAdapter.setSuggestions(suggestions);
    setCurrentSuggestions(suggestions);
  };
  const clearPersistedSuggestions = async () => {
    await clearSuggestions();
    setCurrentSuggestions([]);
  };

  const extensionReviewRuntime = buildExtensionReviewRuntime({
    getDashboard: () => mockData,
    setDashboard: (dashboard) => {
      mockData = dashboard;
    },
    clearSuggestions: clearPersistedSuggestions,
    getSuggestions: () => storageAdapter.getSuggestions(),
    restoreSuggestions: persistSuggestions,
  });

  const {
    getScopeIds,
    setScopeIds,
    setAbortController,
    cancelSuggestionGeneration,
    updateReviewStage,
    rerunSuggestions,
  } = extensionReviewRuntime;

  const {
    initializeServices,
    dashboardLoader,
    getSyncEngine,
    getBackupManager,
  } = buildExtensionDashboardBundle({
    storageAdapter,
    bookmarkAdapter,
    networkAdapter,
    conflictResolver,
    getDashboard: () => mockData,
    setDashboard: (dashboard) => {
      mockData = dashboard;
    },
    loadTaskResults,
  });

  const {
    connectionTestActions,
    settingsActions,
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
    taskResultApplyAction,
    taskResultSelectionActions,
    reviewScopeAction,
  } = buildExtensionActionBundle({
    storageAdapter,
    bookmarkAdapter,
    networkAdapter,
    conflictResolver,
    getDashboard: () => mockData,
    setDashboard: (dashboard) => {
      mockData = dashboard;
    },
    clearSuggestions: clearPersistedSuggestions,
    pushLog,
    getScopeIds,
    setScopeIds,
    setAbortController,
    updateReviewStage,
    loadTaskResults,
    saveTaskResults,
    initializeServices,
    getSyncEngine,
    getBackupManager,
  });

  const extensionApi = buildExtensionApi({
    externalUrlAction,
    reviewScopeAction,
    dashboardLoader,
    settingsActions,
    syncEntryActions,
    backupEntryActions,
    configBackupEntryActions,
    bookmarkMaintenanceActions,
    reviewEntryActions,
    reviewStartEntryActions,
    suggestionGenerationAction,
    suggestionEntryActions,
    reviewResetAction,
    reviewWorkspaceClearAction,
    duplicateCheckAction,
    brokenLinkCheckAction,
    taskResultApplyAction,
    taskResultSelectionActions,
    cancelSuggestionGeneration,
    rerunSuggestions,
    storageAdapter,
    generateAutoOrganizeSuggestion: async (bookmarkId: string) => {
      const settings = await storageAdapter.getSettings() ?? mockData.settings;
      return generateAutoOrganizeSuggestion({
        bookmarkId,
        settings,
        storageAdapter,
        bookmarkAdapter,
      });
    },
    bookmarkAdapter,
    autoOrganizeEntryActions,
    connectionTestActions,
  });

  return {
    extensionApi,
  };
};
