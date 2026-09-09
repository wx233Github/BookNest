import test from 'node:test';
import assert from 'node:assert/strict';

import { createExtensionBootstrap } from '../extension-bootstrap';
import { createExtensionStorageActions } from '../extension-storage-actions';
import { createExtensionReviewRuntime } from '../extension-review-runtime';
import { createExtensionDashboardBundle } from '../extension-dashboard-bundle';
import { createExtensionActionBundle } from '../extension-action-bundle';
import { createExtensionApi } from '../extension-api';
import { createMockDashboardData } from '../dashboard-defaults';
import type { DashboardData } from '../dashboard-types';
import type { SettingsData } from '../dashboard-types';
import type { StorageAdapter } from '@/core/adapters/storage';
import type { BookmarkAdapter } from '@/core/adapters/bookmark';
import type { NetworkAdapter } from '@/core/adapters/network';
import type { ConflictResolver } from '@/core/services';

const browserDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'browser');
const chromeDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'chrome');

test.afterEach(() => {
  if (browserDescriptor) {
    Object.defineProperty(globalThis, 'browser', browserDescriptor);
  } else {
    Reflect.deleteProperty(globalThis, 'browser');
  }

  if (chromeDescriptor) {
    Object.defineProperty(globalThis, 'chrome', chromeDescriptor);
  } else {
    Reflect.deleteProperty(globalThis, 'chrome');
  }
});

test('createExtensionBootstrap 会返回可用的 extensionApi', () => {
  const bootstrap = createExtensionBootstrap();

  assert.ok(bootstrap.extensionApi);
  assert.equal(typeof bootstrap.extensionApi.getDashboard, 'function');
  assert.equal(typeof bootstrap.extensionApi.saveSettings, 'function');
  assert.equal(typeof bootstrap.extensionApi.testAiConnection, 'function');
});

test('createExtensionBootstrap 在 Firefox 扩展环境默认选用 Firefox adapters', async () => {
  Object.defineProperty(globalThis, 'browser', {
    configurable: true,
    enumerable: true,
    writable: true,
    value: {
      runtime: {
        getBrowserInfo: async () => ({ name: 'Firefox' }),
      },
      storage: { local: { get: async () => ({}), set: async () => undefined, clear: async () => undefined } },
      bookmarks: {
        getTree: async () => [],
        getChildren: async () => [],
        create: async () => ({ id: '1', title: 'created' }),
        update: async () => ({ id: '1', title: 'updated' }),
        remove: async () => undefined,
        move: async () => ({ id: '1', title: 'moved' }),
        search: async () => [],
      },
    },
  });
  Reflect.deleteProperty(globalThis, 'chrome');

  const bootstrap = createExtensionBootstrap();
  const dashboard = await bootstrap.extensionApi.getDashboard();

  assert.ok(dashboard);
});

test('createExtensionBootstrap 会把运行时依赖注入各 bundle，并在 generateAutoOrganizeSuggestion 时读取最新 settings', async () => {
  const dashboard = createMockDashboardData();
  const settingsQueue: SettingsData[] = [
    {
      ...dashboard.settings,
      ai: {
        ...dashboard.settings.ai,
        provider: 'openai',
      },
    },
    {
      ...dashboard.settings,
      ai: {
        ...dashboard.settings.ai,
        provider: 'gemini',
      },
    },
  ];
  const seen: {
    dashboardBundleDeps?: object;
    actionBundleDeps?: object;
    apiDeps?: object;
    suggestionSettings: string[];
  } = { suggestionSettings: [] };

  const storageAdapter = {
    getSettings: async () => settingsQueue.shift() ?? dashboard.settings,
    getAutoOrganizeSuggestions: async () => [],
    getAutoOrganizeRecentFolder: async () => null,
  } as unknown as StorageAdapter;

  const bookmarkAdapter = {
    getTree: async () => [],
    getBookmarks: async () => [],
    createBookmark: async () => ({ id: '1', title: 'created' }),
    updateBookmark: async () => ({ id: '1', title: 'updated' }),
    deleteBookmark: async () => undefined,
    moveBookmark: async () => ({ id: '1', title: 'moved' }),
    searchBookmarks: async () => [],
  } as BookmarkAdapter;

  const networkAdapter = {
    fetch: async (url: string, options?: RequestInit) => fetch(url, options),
    get: async () => new Response(),
    post: async () => new Response(),
    put: async () => new Response(),
    delete: async () => new Response(),
    head: async () => ({}),
  } as NetworkAdapter;

  const conflictResolver = {
    setStrategy: () => undefined,
  } as unknown as ConflictResolver;

  const stubStorageActions = (({ storageAdapter: currentStorageAdapter }: Parameters<typeof createExtensionStorageActions>[0]) => ({
    pushLog: async () => undefined,
    clearSuggestions: async () => undefined,
    loadTaskResults: async () => dashboard.taskResults,
    saveTaskResults: async (updater: (current: DashboardData['taskResults']) => DashboardData['taskResults']) =>
      updater(dashboard.taskResults),
    storageAdapter: currentStorageAdapter,
  })) as unknown as typeof createExtensionStorageActions;

  const stubReviewRuntime = (() => ({
    getScopeIds: () => [],
    setScopeIds: () => undefined,
    setAbortController: () => undefined,
    cancelSuggestionGeneration: () => undefined,
    updateReviewStage: () => undefined,
    rerunSuggestions: async (run: () => Promise<void>) => run(),
  })) as unknown as typeof createExtensionReviewRuntime;

  const stubDashboardBundle = ((deps: Parameters<typeof createExtensionDashboardBundle>[0]) => {
    seen.dashboardBundleDeps = deps;
    return {
      initializeServices: async () => undefined,
      dashboardRuntimeActions: {
        getBookmarkCount: async () => 0,
        getBookmarkChange: async () => ({ change: 0, period: '今天' }),
        loadBackupsList: async () => [],
      },
      dashboardLoader: { getDashboard: async () => dashboard },
      getSyncEngine: () => null,
      getBackupManager: () => null,
    };
  }) as unknown as typeof createExtensionDashboardBundle;

  const stubActionBundle = ((deps: Parameters<typeof createExtensionActionBundle>[0]) => {
    seen.actionBundleDeps = deps;
    return {
      connectionTestActions: {
        testWebdavConnection: async () => ({ ok: true, message: 'w' }),
        testAiConnection: async () => ({ ok: true, message: 'a' }),
        __debug: {
          networkAdapter: deps.networkAdapter,
          pushLog: deps.pushLog,
        },
      },
      settingsActions: { saveSettings: async () => undefined },
      syncMergeAction: { run: async () => ({ conflictsCount: 0 }) },
      reviewEntryActions: {
        openReview: async () => undefined,
        clearLogs: async () => undefined,
        openReviewHistory: async () => undefined,
        clearTaskResults: async () => undefined,
      },
      reviewResetAction: { run: async () => undefined },
      reviewWorkspaceClearAction: { run: async () => undefined },
      suggestionEntryActions: {
        applySuggestions: async () => undefined,
        updateSuggestionSelection: async () => undefined,
        updateSuggestionTargetFolder: async () => undefined,
      },
      reviewStartEntryActions: {
        startFolderReview: async () => undefined,
        startGlobalReview: async () => undefined,
      },
      duplicateCheckAction: { run: async () => undefined },
      brokenLinkCheckAction: { run: async () => undefined },
      syncEntryActions: {
        syncPush: async () => undefined,
        syncPull: async () => undefined,
        syncMerge: async () => undefined,
      },
      backupEntryActions: {
        createBackup: async () => undefined,
        restoreBackup: async () => undefined,
        deleteBackup: async () => undefined,
      },
      autoOrganizeEntryActions: {
        updateTarget: async () => undefined,
        updateTitle: async () => undefined,
        apply: async () => undefined,
        dismiss: async () => undefined,
      },
      suggestionGenerationAction: { run: async () => undefined },
      externalUrlAction: { open: async () => undefined },
      taskResultSelectionActions: {
        updateBrokenLinkSelections: async () => undefined,
        updateDuplicateBookmarkSelections: async () => undefined,
      },
      taskResultApplyAction: {
        run: async () => undefined,
      },
      reviewScopeAction: { getGroups: async () => [] },
    };
  }) as unknown as typeof createExtensionActionBundle;

  const stubExtensionApi = ((deps: Parameters<typeof createExtensionApi>[0]) => {
    seen.apiDeps = deps;
    return {
      openExternalUrl: async (url: string) => deps.externalUrlAction.open(url),
      getReviewScopeGroups: async () => deps.reviewScopeAction.getGroups(),
      getDashboard: async () => deps.dashboardLoader.getDashboard(),
      saveSettings: async (settings: SettingsData) => deps.settingsActions.saveSettings(settings),
      syncPush: async () => deps.syncEntryActions.syncPush(),
      syncPull: async () => deps.syncEntryActions.syncPull(),
      syncMerge: async () => deps.syncEntryActions.syncMerge(),
      createBackup: async () => deps.backupEntryActions.createBackup(),
      restoreBackup: async (backupId: string) => deps.backupEntryActions.restoreBackup(backupId),
      deleteBackup: async (backupId: string) => deps.backupEntryActions.deleteBackup(backupId),
      clearLogs: async () => deps.reviewEntryActions.clearLogs(),
      startFolderReview: async () => deps.reviewStartEntryActions.startFolderReview(),
      startGlobalReview: async () => deps.reviewStartEntryActions.startGlobalReview(),
      generateSuggestions: async () => deps.suggestionGenerationAction.run(),
      applySuggestions: async (suggestionIds: string[]) => deps.suggestionEntryActions.applySuggestions(suggestionIds),
      updateSuggestionSelection: async (suggestionId: string, selected: boolean) =>
        deps.suggestionEntryActions.updateSuggestionSelection(suggestionId, selected),
      updateSuggestionTargetFolder: async (suggestionId: string, payload: { parentId: string; parentTitle: string }) =>
        deps.suggestionEntryActions.updateSuggestionTargetFolder(suggestionId, payload),
      resetReviewWorkflow: async () => deps.reviewResetAction.run(),
      clearReviewWorkspace: async () => deps.reviewWorkspaceClearAction.run(),
      runDuplicateCheck: async () => deps.duplicateCheckAction.run(),
      runBrokenLinkCheck: async () => deps.brokenLinkCheckAction.run(),
      clearTaskResults: async () => deps.reviewEntryActions.clearTaskResults(),
      updateBrokenLinkSelections: async (selectedIds: string[]) => deps.taskResultSelectionActions.updateBrokenLinkSelections(selectedIds),
      updateDuplicateBookmarkSelections: async (selectedIds: string[]) => deps.taskResultSelectionActions.updateDuplicateBookmarkSelections(selectedIds),
      applyTaskResults: async (options?: { backupBeforeApply?: boolean }) => deps.taskResultApplyAction.run(options),
      cancelGenerateSuggestions: async () => deps.cancelSuggestionGeneration(),
      rerunSuggestions: async () => deps.rerunSuggestions((signal?: AbortSignal, onProgress?: Parameters<typeof deps.suggestionGenerationAction.run>[1]) =>
        deps.suggestionGenerationAction.run(signal, onProgress)),
      testAiConnection: async (settings: SettingsData) => deps.connectionTestActions.testAiConnection(settings),
      testWebdavConnection: async (settings: SettingsData) => deps.connectionTestActions.testWebdavConnection(settings),
      generateAutoOrganizeSuggestion: async (bookmarkId: string) => deps.generateAutoOrganizeSuggestion(bookmarkId),
      getRuntimePlatform: async () => ({ isAndroid: false, isMobile: false, platform: 'unknown', source: 'fallback' as const }),
      getAutoOrganizeSuggestions: async () => deps.storageAdapter.getAutoOrganizeSuggestions(),
      getAutoOrganizeSuggestion: async () => null,
      getAutoOrganizeRecentFolder: async () => deps.storageAdapter.getAutoOrganizeRecentFolder(),
      getAutoOrganizeFolderOptions: async () => [],
      updateAutoOrganizeSuggestionTarget: async (payload: { suggestionId: string; parentId: string; parentPath: string }) =>
        deps.autoOrganizeEntryActions.updateTarget(payload),
      updateAutoOrganizeSuggestionTitle: async (payload: { suggestionId: string; title: string }) =>
        deps.autoOrganizeEntryActions.updateTitle(payload),
      applyAutoOrganizeSuggestion: async (suggestionId?: string | null) =>
        deps.autoOrganizeEntryActions.apply(suggestionId),
      dismissAutoOrganizeSuggestion: async (suggestionId?: string | null) =>
        deps.autoOrganizeEntryActions.dismiss(suggestionId),
    };
  }) as unknown as typeof createExtensionApi;

  const bootstrap = createExtensionBootstrap({
    createStorageAdapter: () => storageAdapter,
    createBookmarkAdapter: () => bookmarkAdapter,
    createNetworkAdapter: () => networkAdapter,
    createConflictResolver: () => conflictResolver,
    createExtensionStorageActions: stubStorageActions,
    createExtensionReviewRuntime: stubReviewRuntime,
    createExtensionDashboardBundle: stubDashboardBundle,
    createExtensionActionBundle: stubActionBundle,
    createExtensionApi: stubExtensionApi,
    generateAutoOrganizeSuggestion: async ({ settings }) => {
      seen.suggestionSettings.push(settings.ai.provider);
      return { ok: true, provider: settings.ai.provider };
    },
  });

  const firstResult = await bootstrap.extensionApi.generateAutoOrganizeSuggestion('bookmark-1');
  const secondResult = await bootstrap.extensionApi.generateAutoOrganizeSuggestion('bookmark-2');

  assert.ok(seen.dashboardBundleDeps);
  assert.ok(seen.actionBundleDeps);
  assert.ok(seen.apiDeps);
  assert.deepEqual(seen.suggestionSettings, ['openai', 'gemini']);
  assert.deepEqual(firstResult, { ok: true, provider: 'openai' });
  assert.deepEqual(secondResult, { ok: true, provider: 'gemini' });
});
