import test from 'node:test';
import assert from 'node:assert/strict';

import { createMockDashboardData } from '../dashboard-defaults';
import { createExtensionActionBundle } from '../extension-action-bundle';
import type { BookmarkNode } from '@/core/adapters/bookmark';
import type { ActionableSuggestion } from '@/core/types/suggestion';
import type { CompareResult, SyncResult } from '@/core/types/sync';

const createSuggestion = (id: string): ActionableSuggestion => ({
  id,
  type: 'rename',
  sourceId: `bookmark-${id}`,
  newName: `Title ${id}`,
  confidence: 1,
  reason: 'test',
  sourceTitle: `Source ${id}`,
  sourceUrl: `https://example.com/${id}`,
  selected: true,
  status: 'pending',
  origin: 'rule',
});

const createBookmarkAdapterMock = () => ({
  getTree: async () => [],
  createBookmark: async () => ({ id: 'b1', title: 'B1' } as BookmarkNode),
  updateBookmark: async () => ({ id: 'b1', title: 'B1' } as BookmarkNode),
  moveBookmark: async () => ({ id: 'b1', title: 'B1' } as BookmarkNode),
  deleteBookmark: async () => {},
});

test('createExtensionActionBundle 会装配核心 action 并透传关键行为', async () => {
  let dashboard = createMockDashboardData();
  let strategy = 'merge';
  let backupCalls = 0;
  let syncPushCalls = 0;

  const bundle = createExtensionActionBundle({
    storageAdapter: {
      getSettings: async () => dashboard.settings,
      setSettings: async () => {},
      clearLogs: async () => {},
      clearTaskResults: async () => {},
      getSuggestions: async () => [],
      setSuggestions: async () => {},
      getAutoOrganizeSuggestions: async () => [],
      setAutoOrganizeSuggestions: async () => {},
      setAutoOrganizeRecentFolder: async () => {},
      getLogs: async () => [],
      setLogs: async () => {},
      getLocalBookmarks: async () => null,
      setLocalBookmarks: async () => {},
    },
    bookmarkAdapter: createBookmarkAdapterMock(),
    networkAdapter: { fetch: fetch },
    conflictResolver: {
      setStrategy: (next: string) => {
        strategy = next;
      },
    },
    getDashboard: () => dashboard,
    setDashboard: (next) => {
      dashboard = next;
    },
    clearSuggestions: async () => {},
    pushLog: async () => {},
    getScopeIds: () => [],
    setScopeIds: () => {},
    setAbortController: () => {},
    updateReviewStage: () => {},
    loadTaskResults: async () => dashboard.taskResults,
    saveTaskResults: async (updater) => updater(dashboard.taskResults),
    initializeServices: async () => {},
    getSyncEngine: () => ({
      compare: async (): Promise<CompareResult> => ({ status: 'in_sync', localCount: 0, remoteCount: 0, differences: [] }),
      push: async () => {
        syncPushCalls += 1;
        return { success: true, pushed: 0, pulled: 0, conflicts: [] } as SyncResult;
      },
      pull: async () => ({ success: true, pushed: 0, pulled: 0, conflicts: [] } as SyncResult),
      merge: async () => ({ success: true, pushed: 0, pulled: 0, conflicts: [] } as SyncResult),
    }),
    getBackupManager: () => ({
      createBackup: async () => {
        backupCalls += 1;
        return { success: true };
      },
      restoreBackup: async () => ({ success: true }),
      deleteBackup: async () => true,
      listBackups: async () => [],
    }),
  });

  await bundle.syncEntryActions.syncPush();
  await bundle.backupEntryActions.createBackup();
  await bundle.settingsActions.saveSettings(dashboard.settings);

  assert.equal(syncPushCalls, 1);
  assert.equal(backupCalls, 1);
  assert.equal(strategy, dashboard.settings.general.syncStrategy);
});

test('createExtensionActionBundle 会优先使用注入的 action factories', async () => {
  let dashboard = createMockDashboardData();
  let externalOpenCalls = 0;
  let reviewGroupCalls = 0;
  let aiTestCalls = 0;

  const bundle = createExtensionActionBundle({
    storageAdapter: {
      getSettings: async () => dashboard.settings,
      setSettings: async () => {},
      clearLogs: async () => {},
      clearTaskResults: async () => {},
      getSuggestions: async () => [],
      setSuggestions: async () => {},
      getAutoOrganizeSuggestions: async () => [],
      setAutoOrganizeSuggestions: async () => {},
      setAutoOrganizeRecentFolder: async () => {},
      getLogs: async () => [],
      setLogs: async () => {},
      getLocalBookmarks: async () => null,
      setLocalBookmarks: async () => {},
    },
    bookmarkAdapter: createBookmarkAdapterMock(),
    networkAdapter: { fetch: fetch },
    conflictResolver: {
      setStrategy: () => undefined,
    },
    getDashboard: () => dashboard,
    setDashboard: (next) => {
      dashboard = next;
    },
    clearSuggestions: async () => {},
    pushLog: async () => {},
    getScopeIds: () => [],
    setScopeIds: () => {},
    setAbortController: () => {},
    updateReviewStage: () => {},
    loadTaskResults: async () => dashboard.taskResults,
    saveTaskResults: async (updater) => updater(dashboard.taskResults),
    initializeServices: async () => {},
    getSyncEngine: () => null,
    getBackupManager: () => null,
    createConnectionTestActions: () => ({
      testWebdavConnection: async () => ({ ok: true, message: 'w' }),
      testAiConnection: async () => {
        aiTestCalls += 1;
        return { ok: true, message: 'a' };
      },
      __debug: {
        networkAdapter: { fetch },
        pushLog: async () => undefined,
      },
    }),
    createExternalUrlAction: () => ({
      open: async () => {
        externalOpenCalls += 1;
      },
    }),
    createReviewScopeAction: () => ({
      getGroups: async () => {
        reviewGroupCalls += 1;
        return [];
      },
    }),
  });

  await bundle.externalUrlAction.open('https://example.com');
  assert.deepEqual(await bundle.reviewScopeAction.getGroups(), []);
  assert.deepEqual(await bundle.connectionTestActions.testAiConnection(dashboard.settings), { ok: true, message: 'a' });

  assert.equal(externalOpenCalls, 1);
  assert.equal(reviewGroupCalls, 1);
  assert.equal(aiTestCalls, 1);
});

test('createExtensionActionBundle 会优先使用注入的 review/suggestion/sync factories', async () => {
  let dashboard = createMockDashboardData();
  let reviewStartCalls = 0;
  let suggestionRunCalls = 0;
  let syncMergeCalls = 0;

  const bundle = createExtensionActionBundle({
    storageAdapter: {
      getSettings: async () => dashboard.settings,
      setSettings: async () => {},
      clearLogs: async () => {},
      clearTaskResults: async () => {},
      getSuggestions: async () => [],
      setSuggestions: async () => {},
      getAutoOrganizeSuggestions: async () => [],
      setAutoOrganizeSuggestions: async () => {},
      setAutoOrganizeRecentFolder: async () => {},
      getLogs: async () => [],
      setLogs: async () => {},
      getLocalBookmarks: async () => null,
      setLocalBookmarks: async () => {},
    },
    bookmarkAdapter: createBookmarkAdapterMock(),
    networkAdapter: { fetch: fetch },
    conflictResolver: {
      setStrategy: () => undefined,
    },
    getDashboard: () => dashboard,
    setDashboard: (next) => {
      dashboard = next;
    },
    clearSuggestions: async () => {},
    pushLog: async () => {},
    getScopeIds: () => [],
    setScopeIds: () => {},
    setAbortController: () => {},
    updateReviewStage: () => {},
    loadTaskResults: async () => dashboard.taskResults,
    saveTaskResults: async (updater) => updater(dashboard.taskResults),
    initializeServices: async () => {},
    getSyncEngine: () => null,
    getBackupManager: () => null,
    createReviewStartEntryActions: () => ({
      startFolderReview: async () => {
        reviewStartCalls += 1;
      },
      startGlobalReview: async () => undefined,
    }),
    createSuggestionGenerationAction: () => ({
      run: async () => {
        suggestionRunCalls += 1;
      },
    }),
    createSyncEntryActions: () => ({
      syncPush: async () => undefined,
      syncPull: async () => undefined,
      syncMerge: async () => {
        syncMergeCalls += 1;
      },
    }),
  });

  await bundle.reviewStartEntryActions.startFolderReview(['folder']);
  await bundle.suggestionGenerationAction.run();
  await bundle.syncEntryActions.syncMerge();

  assert.equal(reviewStartCalls, 1);
  assert.equal(suggestionRunCalls, 1);
  assert.equal(syncMergeCalls, 1);
});

test('createExtensionActionBundle 会优先使用注入的 helper functions', async () => {
  let dashboard = createMockDashboardData();
  let preparedFolderCalls = 0;
  let preparedGlobalCalls = 0;
  let scopedPickCalls = 0;
  let executeApplicationsCalls = 0;

  const bundle = createExtensionActionBundle({
    storageAdapter: {
      getSettings: async () => dashboard.settings,
      setSettings: async () => {},
      clearLogs: async () => {},
      clearTaskResults: async () => {},
      getSuggestions: async () => [],
      setSuggestions: async () => {},
      getAutoOrganizeSuggestions: async () => [],
      setAutoOrganizeSuggestions: async () => {},
      setAutoOrganizeRecentFolder: async () => {},
      getLogs: async () => [],
      setLogs: async () => {},
      getLocalBookmarks: async () => null,
      setLocalBookmarks: async () => {},
    },
    bookmarkAdapter: createBookmarkAdapterMock(),
    networkAdapter: { fetch: fetch },
    conflictResolver: {
      setStrategy: () => undefined,
    },
    getDashboard: () => dashboard,
    setDashboard: (next) => {
      dashboard = next;
    },
    clearSuggestions: async () => {},
    pushLog: async () => {},
    getScopeIds: () => ['scope-a'],
    setScopeIds: () => {},
    setAbortController: () => {},
    updateReviewStage: () => {},
    loadTaskResults: async () => dashboard.taskResults,
    saveTaskResults: async (updater) => updater(dashboard.taskResults),
    initializeServices: async () => {},
    getSyncEngine: () => null,
    getBackupManager: () => null,
    prepareFolderReviewStart: () => {
      preparedFolderCalls += 1;
      return { scopeIds: ['prepared'], stage: 'folder_review' as const, summary: [] };
    },
    prepareGlobalReviewStart: () => {
      preparedGlobalCalls += 1;
      return {
        scopeIds: ['scope-a'],
        stage: 'global_dedupe' as const,
        summary: {
          duplicateGroups: 0,
          duplicateItems: 0,
          results: [],
        },
      };
    },
    pickScopedNodes: () => {
      scopedPickCalls += 1;
      return [];
    },
    executeSuggestionApplications: async ({ suggestions }) => {
      executeApplicationsCalls += 1;
      return {
        nextSuggestions: suggestions,
        appliedCount: 0,
      };
    },
  });

  await bundle.reviewStartEntryActions.startFolderReview(['scope-b']);
  await bundle.reviewStartEntryActions.startGlobalReview();
  await bundle.suggestionEntryActions.applySuggestions(['s1']);
  await bundle.duplicateCheckAction.run(['scope-b'], undefined, () => undefined);
  await bundle.brokenLinkCheckAction.run(['scope-b'], undefined, () => undefined);
  assert.equal(preparedFolderCalls, 1);
  assert.equal(preparedGlobalCalls, 1);
  assert.equal(scopedPickCalls, 2);
  assert.equal(executeApplicationsCalls, 1);
});

test('createExtensionActionBundle 会优先使用注入的 auto-organize/reset/task-result factories', async () => {
  let dashboard = createMockDashboardData();
  let autoOrganizeCalls = 0;
  let reviewResetCalls = 0;
  let reviewWorkspaceClearCalls = 0;
  let brokenSelectionCalls = 0;
  let duplicateSelectionCalls = 0;

  const bundle = createExtensionActionBundle({
    storageAdapter: {
      getSettings: async () => dashboard.settings,
      setSettings: async () => {},
      clearLogs: async () => {},
      clearTaskResults: async () => {},
      getSuggestions: async () => [],
      setSuggestions: async () => {},
      getAutoOrganizeSuggestions: async () => [],
      setAutoOrganizeSuggestions: async () => {},
      setAutoOrganizeRecentFolder: async () => {},
      getLogs: async () => [],
      setLogs: async () => {},
      getLocalBookmarks: async () => null,
      setLocalBookmarks: async () => {},
    },
    bookmarkAdapter: createBookmarkAdapterMock(),
    networkAdapter: { fetch: fetch },
    conflictResolver: {
      setStrategy: () => undefined,
    },
    getDashboard: () => dashboard,
    setDashboard: (next) => {
      dashboard = next;
    },
    clearSuggestions: async () => {},
    pushLog: async () => {},
    getScopeIds: () => [],
    setScopeIds: () => {},
    setAbortController: () => {},
    updateReviewStage: () => {},
    loadTaskResults: async () => dashboard.taskResults,
    saveTaskResults: async (updater) => updater(dashboard.taskResults),
    initializeServices: async () => {},
    getSyncEngine: () => null,
    getBackupManager: () => null,
    createAutoOrganizeEntryActions: () => ({
      updateTarget: async () => undefined,
      updateTitle: async () => undefined,
      apply: async () => {
        autoOrganizeCalls += 1;
      },
      dismiss: async () => undefined,
    }),
    createReviewResetAction: () => ({
      run: async () => {
        reviewResetCalls += 1;
      },
    }),
    createReviewWorkspaceClearAction: () => ({
      run: async () => {
        reviewWorkspaceClearCalls += 1;
      },
    }),
    createTaskResultSelectionActions: () => ({
      updateBrokenLinkSelections: async () => {
        brokenSelectionCalls += 1;
      },
      updateDuplicateBookmarkSelections: async () => {
        duplicateSelectionCalls += 1;
      },
    }),
  });

  await bundle.autoOrganizeEntryActions.apply('s1');
  await bundle.reviewResetAction.run();
  await bundle.reviewWorkspaceClearAction.run();
  await bundle.taskResultSelectionActions.updateBrokenLinkSelections(['b1']);
  await bundle.taskResultSelectionActions.updateDuplicateBookmarkSelections(['d1']);

  assert.equal(autoOrganizeCalls, 1);
  assert.equal(reviewResetCalls, 1);
  assert.equal(reviewWorkspaceClearCalls, 1);
  assert.equal(brokenSelectionCalls, 1);
  assert.equal(duplicateSelectionCalls, 1);
});

test('createExtensionActionBundle suggestionEntryActions 更新后会同步当前 dashboard.suggestions', async () => {
  let dashboard = {
    ...createMockDashboardData(),
    suggestions: [createSuggestion('s1')],
  };
  let storedSuggestions = dashboard.suggestions;

  const bundle = createExtensionActionBundle({
    storageAdapter: {
      getSettings: async () => dashboard.settings,
      setSettings: async () => {},
      clearLogs: async () => {},
      clearTaskResults: async () => {},
      getSuggestions: async () => storedSuggestions,
      setSuggestions: async (next) => {
        storedSuggestions = next;
      },
      getAutoOrganizeSuggestions: async () => [],
      setAutoOrganizeSuggestions: async () => {},
      setAutoOrganizeRecentFolder: async () => {},
      getLogs: async () => [],
      setLogs: async () => {},
      getLocalBookmarks: async () => null,
      setLocalBookmarks: async () => {},
    },
    bookmarkAdapter: createBookmarkAdapterMock(),
    networkAdapter: { fetch },
    conflictResolver: { setStrategy: () => undefined },
    getDashboard: () => dashboard,
    setDashboard: (next) => {
      dashboard = next;
    },
    clearSuggestions: async () => {
      storedSuggestions = [];
    },
    pushLog: async () => {},
    getScopeIds: () => [],
    setScopeIds: () => {},
    setAbortController: () => {},
    updateReviewStage: () => {},
    loadTaskResults: async () => dashboard.taskResults,
    saveTaskResults: async (updater) => updater(dashboard.taskResults),
    initializeServices: async () => {},
    getSyncEngine: () => null,
    getBackupManager: () => null,
  });

  await bundle.suggestionEntryActions.updateSuggestionSelection('s1', false);

  assert.equal(storedSuggestions[0]?.selected, false);
  assert.equal(dashboard.suggestions[0]?.selected, false);
});

test('createExtensionActionBundle suggestionGenerationAction 写回后会同步当前 dashboard.suggestions', async () => {
  let dashboard = {
    ...createMockDashboardData(),
    suggestions: [createSuggestion('old')],
  };
  let storedSuggestions = dashboard.suggestions;
  const nextSuggestions = [createSuggestion('new')];

  const bundle = createExtensionActionBundle({
    storageAdapter: {
      getSettings: async () => dashboard.settings,
      setSettings: async () => {},
      clearLogs: async () => {},
      clearTaskResults: async () => {},
      getSuggestions: async () => storedSuggestions,
      setSuggestions: async (next) => {
        storedSuggestions = next;
      },
      getAutoOrganizeSuggestions: async () => [],
      setAutoOrganizeSuggestions: async () => {},
      setAutoOrganizeRecentFolder: async () => {},
      getLogs: async () => [],
      setLogs: async () => {},
      getLocalBookmarks: async () => null,
      setLocalBookmarks: async () => {},
    },
    bookmarkAdapter: createBookmarkAdapterMock(),
    networkAdapter: { fetch },
    conflictResolver: { setStrategy: () => undefined },
    getDashboard: () => dashboard,
    setDashboard: (next) => {
      dashboard = next;
    },
    clearSuggestions: async () => {
      storedSuggestions = [];
    },
    pushLog: async () => {},
    getScopeIds: () => [],
    setScopeIds: () => {},
    setAbortController: () => {},
    updateReviewStage: () => {},
    loadTaskResults: async () => dashboard.taskResults,
    saveTaskResults: async (updater) => updater(dashboard.taskResults),
    initializeServices: async () => {},
    getSyncEngine: () => null,
    getBackupManager: () => null,
    createSuggestionGenerationAction: (deps) => ({
      run: async () => {
        await deps.setSuggestions(nextSuggestions);
        deps.setCurrentSuggestions?.(nextSuggestions);
      },
    }),
  });

  await bundle.suggestionGenerationAction.run();

  assert.deepEqual(storedSuggestions, nextSuggestions);
  assert.deepEqual(dashboard.suggestions, nextSuggestions);
});
