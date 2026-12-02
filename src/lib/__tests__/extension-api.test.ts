import test from 'node:test';
import assert from 'node:assert/strict';

import { createExtensionApi, createReviewProgressState } from '../extension-api';
import { defaultSettings } from '../dashboard-defaults';
import type { ReviewScopeGroup } from '../review-workspace-types';
import type { DashboardData } from '../dashboard-types';
import type { AutoOrganizeRecentFolder, AutoOrganizeSuggestion } from '@/core/types/auto-organize';
import type { ReviewProgressUpdate } from '../suggestion-generation';
import type { BookmarkAdapter } from '@/core/adapters/bookmark';
import type { BookmarkNode } from '@/core/types';

const createBookmarkNode = (id: string, title: string): BookmarkNode => ({ id, title });

test('createReviewProgressState 返回稳定结构', () => {
  assert.deepEqual(createReviewProgressState('x', 10, ['a']), {
    title: 'x',
    percent: 10,
    logs: ['a'],
  });
});

test('createExtensionApi 会转发核心动作', async () => {
  const calls: string[] = [];
  const groups: ReviewScopeGroup[] = [{
    id: 'toolbar',
    title: '工具栏',
    description: 'desc',
    options: [],
  }];
  const dashboard: DashboardData = {
    snapshot: { counts: { bookmarks: 1 } },
    localChange: { change: 0, period: '今天' },
    compare: { status: 'not_configured', differences: [] },
    syncState: { lastSyncedAt: null },
    logs: [],
    reviewWorkflow: {
      stage: 'idle',
      stages: { folder_review: null, global_dedupe: null, suggestions_ready: null },
    },
    suggestions: [],
    taskResults: { brokenLinks: null, duplicateBookmarks: null },
    settings: defaultSettings,
  };
  const autoOrganizeSuggestions: AutoOrganizeSuggestion[] = [];
  const recentFolder: AutoOrganizeRecentFolder = {
    id: 'folder',
    title: 'Folder',
    path: '/Folder',
    usedAt: '2026-04-10T00:00:00.000Z',
  };
  const bookmarkAdapter: BookmarkAdapter = {
    getTree: async () => [],
    getBookmarks: async () => [],
    createBookmark: async () => createBookmarkNode('new', 'New'),
    updateBookmark: async () => createBookmarkNode('updated', 'Updated'),
    deleteBookmark: async () => {},
    moveBookmark: async () => createBookmarkNode('moved', 'Moved'),
    searchBookmarks: async () => [],
  };
  const checkProgress: ReviewProgressUpdate[] = [];
  const api = createExtensionApi({
    externalUrlAction: { open: async () => { calls.push('openExternalUrl'); } },
    reviewScopeAction: { getGroups: async () => groups },
    dashboardLoader: { getDashboard: async () => dashboard },
    settingsActions: { saveSettings: async () => { calls.push('saveSettings'); return { saved: true, serviceInitialized: true }; } },
    syncEntryActions: {
      syncPush: async () => { calls.push('syncPush'); },
      syncPull: async () => { calls.push('syncPull'); },
      syncMerge: async () => { calls.push('syncMerge'); },
    },
    bookmarkMaintenanceActions: { clearLocalBookmarks: async () => ({ removed: 0 }) },
    configBackupEntryActions: {
      exportConfigBackup: async () => 'file',
      importConfigBackupFile: async () => ({ scope: 'settings', bookmarkCount: 0, logCount: 0, suggestionCount: 0 }),
      inspectConfigBackupFile: async () => ({ scope: 'settings', scopeLabel: '仅设置', bookmarkCount: 0, logCount: 0, suggestionCount: 0 }),
    },
    backupEntryActions: {
      createBackup: async () => { calls.push('createBackup'); },
      restoreBackup: async () => { calls.push('restoreBackup'); },
      deleteBackup: async () => { calls.push('deleteBackup'); },
      listBackups: async () => [],
    },
    reviewEntryActions: {
      clearLogs: async () => { calls.push('clearLogs'); },
      clearTaskResults: async () => { calls.push('clearTaskResults'); },
    },
    reviewStartEntryActions: {
      startFolderReview: async () => { calls.push('startFolderReview'); },
      startGlobalReview: async () => { calls.push('startGlobalReview'); },
    },
    suggestionGenerationAction: {
      run: async () => { calls.push('generateSuggestions'); },
    },
    suggestionEntryActions: {
      applySuggestions: async () => { calls.push('applySuggestions'); },
      updateSuggestionSelection: async () => { calls.push('updateSuggestionSelection'); },
      updateSuggestionSelections: async () => { calls.push('updateSuggestionSelections'); },
      updateSuggestionTargetFolder: async () => { calls.push('updateSuggestionTargetFolder'); },
    },
    reviewResetAction: { run: async () => { calls.push('resetReviewWorkflow'); } },
    reviewWorkspaceClearAction: { run: async () => { calls.push('clearReviewWorkspace'); } },
    duplicateCheckAction: { run: async (_scopeIds, _signal, onProgress) => { calls.push('runDuplicateCheck'); onProgress?.({ title: 'dup', logs: [], percent: 60 }); } },
    brokenLinkCheckAction: { run: async (_scopeIds, _signal, onProgress) => { calls.push('runBrokenLinkCheck'); onProgress?.({ title: 'broken', logs: [], percent: 40 }); } },
    taskResultSelectionActions: {
      updateBrokenLinkSelections: async () => { calls.push('updateBrokenLinkSelections'); },
      updateDuplicateBookmarkSelections: async () => { calls.push('updateDuplicateBookmarkSelections'); },
    },
    taskResultApplyAction: {
      run: async () => { calls.push('applyTaskResults'); },
    },
    cancelSuggestionGeneration: () => { calls.push('cancelGenerateSuggestions'); },
    rerunSuggestions: async (run) => {
      calls.push('rerunSuggestions');
      await run();
    },
    storageAdapter: {
      getAutoOrganizeSuggestions: async () => autoOrganizeSuggestions,
      getAutoOrganizeRecentFolder: async () => recentFolder,
    },
    generateAutoOrganizeSuggestion: async () => {
      calls.push('generateAutoOrganizeSuggestion');
      return { ok: true };
    },
    bookmarkAdapter,
    autoOrganizeEntryActions: {
      updateTarget: async () => { calls.push('updateAutoOrganizeSuggestionTarget'); },
      updateTitle: async () => { calls.push('updateAutoOrganizeSuggestionTitle'); },
      apply: async () => { calls.push('applyAutoOrganizeSuggestion'); },
      dismiss: async () => { calls.push('dismissAutoOrganizeSuggestion'); },
    },
    connectionTestActions: {
      testWebdavConnection: async () => {
        calls.push('testWebdavConnection');
        return { ok: true, message: 'w' };
      },
      testAiConnection: async () => {
        calls.push('testAiConnection');
        return { ok: true, message: 'a' };
      },
    },
  });

  assert.deepEqual(await api.getReviewScopeGroups(), groups);
  assert.deepEqual(await api.getDashboard(), dashboard);
  await api.openExternalUrl('https://example.com');
  await api.saveSettings(defaultSettings);
  await api.syncPush();
  await api.syncPull();
  await api.syncMerge();
  await api.createBackup();
  await api.restoreBackup('b1');
  await api.deleteBackup('b1');
  await api.clearLogs();
  await api.startFolderReview(['x']);
  await api.startGlobalReview();
  await api.generateSuggestions();
  await api.applySuggestions(['s1']);
  await api.updateSuggestionSelection('s1', true);
  await api.updateSuggestionSelections(['s1', 's2'], false);
  await api.updateSuggestionTargetFolder('s1', { parentId: 'p', parentTitle: 'P' });
  await api.resetReviewWorkflow();
  await api.clearReviewWorkspace();
  await api.runDuplicateCheck(['x'], undefined, (state) => checkProgress.push(state));
  await api.runBrokenLinkCheck(['x'], undefined, (state) => checkProgress.push(state));
  await api.clearTaskResults();
  await api.updateBrokenLinkSelections(['x']);
  await api.updateDuplicateBookmarkSelections(['x']);
  await api.applyTaskResults({ backupBeforeApply: true });
  await api.cancelGenerateSuggestions();
  await api.rerunSuggestions();
  assert.deepEqual(await api.getAutoOrganizeSuggestions(), autoOrganizeSuggestions);
  assert.deepEqual(await api.getAutoOrganizeRecentFolder(), recentFolder);
  assert.equal((await api.getRuntimePlatform()).isAndroid, false);
  assert.deepEqual(await api.generateAutoOrganizeSuggestion('b1'), { ok: true });
  await api.updateAutoOrganizeSuggestionTarget({ suggestionId: 's1', parentId: 'p', parentPath: '/P' });
  await api.updateAutoOrganizeSuggestionTitle({ suggestionId: 's1', title: 'T' });
  await api.applyAutoOrganizeSuggestion('s1');
  await api.dismissAutoOrganizeSuggestion('s1');
  assert.deepEqual(await api.testWebdavConnection(defaultSettings), { ok: true, message: 'w' });
  assert.deepEqual(await api.testAiConnection(defaultSettings), { ok: true, message: 'a' });

  assert.ok(calls.includes('rerunSuggestions'));
  assert.ok(calls.includes('generateSuggestions'));
  assert.ok(calls.includes('applyTaskResults'));
  assert.ok(calls.includes('testAiConnection'));
  assert.equal(checkProgress.length, 2);
  assert.equal(checkProgress[0]?.title, 'dup');
  assert.equal(checkProgress[1]?.title, 'broken');
});
