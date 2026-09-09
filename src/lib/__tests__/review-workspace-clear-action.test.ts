import test from 'node:test';
import assert from 'node:assert/strict';

import { createMockDashboardData, createEmptyReviewWorkflow } from '../dashboard-defaults';
import { createReviewWorkspaceClearAction } from '../review-workspace-clear-action';
import type { DashboardData } from '../dashboard-types';
import type { ActionableSuggestion } from '@/core/types/suggestion';
import type { TaskResultsState } from '@/core/types/task-results';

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

test('createReviewWorkspaceClearAction 会清空 suggestions/taskResults 并重置 scope 与工作流', async () => {
  let currentDashboard: DashboardData = {
    ...createMockDashboardData(),
    reviewWorkflow: {
      ...createMockDashboardData().reviewWorkflow,
      stage: 'suggestions_ready',
    },
  };
  let currentScopeIds = ['folder-1'];
  let currentSuggestions: ActionableSuggestion[] = [createSuggestion('s1')];
  let currentTaskResults: TaskResultsState = createMockDashboardData().taskResults;
  let clearTaskResultsCount = 0;
  const logs: Array<{ message: string; level?: string }> = [];

  const action = createReviewWorkspaceClearAction({
    getDashboard: () => currentDashboard,
    setDashboard: (next: DashboardData) => {
      currentDashboard = next;
    },
    getScopeIds: () => currentScopeIds,
    setScopeIds: (next: string[]) => {
      currentScopeIds = next;
    },
    getSuggestions: async () => currentSuggestions,
    clearSuggestions: async () => {
      currentSuggestions = [];
    },
    restoreSuggestions: async (next: ActionableSuggestion[]) => {
      currentSuggestions = next;
    },
    loadTaskResults: async () => currentTaskResults,
    clearTaskResults: async () => {
      clearTaskResultsCount += 1;
      currentTaskResults = { brokenLinks: null, duplicateBookmarks: null };
    },
    restoreTaskResults: async (next: TaskResultsState) => {
      currentTaskResults = next;
    },
    pushLog: async (message: string, level?: 'info' | 'warning' | 'error') => {
      logs.push({ message, level });
    },
    buildNextState: () => ({
      scopeIds: [],
      reviewWorkflow: createEmptyReviewWorkflow(),
      logMessage: 'reset ok',
    }),
  });

  await action.run();

  assert.deepEqual(currentSuggestions, []);
  assert.equal(clearTaskResultsCount, 1);
  assert.deepEqual(currentScopeIds, []);
  assert.deepEqual(currentDashboard.suggestions, []);
  assert.deepEqual(currentDashboard.taskResults, { brokenLinks: null, duplicateBookmarks: null });
  assert.equal(currentDashboard.reviewWorkflow.stage, 'idle');
  assert.deepEqual(logs, [{ message: 'reset ok', level: 'info' }]);
});

test('createReviewWorkspaceClearAction clearTaskResults 失败时会回滚 suggestions 且不提交 workflow 重置', async () => {
  const dashboard = createMockDashboardData();
  let currentDashboard: DashboardData = {
    ...dashboard,
    reviewWorkflow: {
      ...dashboard.reviewWorkflow,
      stage: 'folder_review',
    },
  };
  let currentScopeIds = ['folder-1'];
  const originalSuggestions: ActionableSuggestion[] = [createSuggestion('s1'), createSuggestion('s2')];
  let currentSuggestions = structuredClone(originalSuggestions);
  const originalTaskResults: TaskResultsState = {
    brokenLinks: {
      id: 'broken-1',
      type: 'broken_links',
      createdAt: 'now',
      total: 1,
      checked: 1,
      flagged: 1,
      confirmed: true,
      items: [{ id: 'b1', title: 'Broken', url: 'https://broken.example.com', status: 'broken', message: '404', selected: true }],
    },
    duplicateBookmarks: null,
  };
  let currentTaskResults = structuredClone(originalTaskResults);
  let logCalls = 0;

  const action = createReviewWorkspaceClearAction({
    getDashboard: () => currentDashboard,
    setDashboard: (next: DashboardData) => {
      currentDashboard = next;
    },
    getScopeIds: () => currentScopeIds,
    setScopeIds: (next: string[]) => {
      currentScopeIds = next;
    },
    getSuggestions: async () => currentSuggestions,
    clearSuggestions: async () => {
      currentSuggestions = [];
    },
    restoreSuggestions: async (next: ActionableSuggestion[]) => {
      currentSuggestions = next;
    },
    loadTaskResults: async () => currentTaskResults,
    clearTaskResults: async () => {
      throw new Error('clear task results failed');
    },
    restoreTaskResults: async (next: TaskResultsState) => {
      currentTaskResults = next;
    },
    pushLog: async () => {
      logCalls += 1;
    },
    buildNextState: () => ({
      scopeIds: [],
      reviewWorkflow: createEmptyReviewWorkflow(),
      logMessage: 'reset ok',
    }),
  });

  await assert.rejects(() => action.run(), /clear task results failed/);
  assert.deepEqual(currentSuggestions, originalSuggestions);
  assert.deepEqual(currentTaskResults, originalTaskResults);
  assert.deepEqual(currentScopeIds, ['folder-1']);
  assert.equal(currentDashboard.reviewWorkflow.stage, 'folder_review');
  assert.equal(logCalls, 0);
});

test('createReviewWorkspaceClearAction 成功后写日志失败时不把清空结果伪装成失败', async () => {
  let currentDashboard: DashboardData = {
    ...createMockDashboardData(),
    reviewWorkflow: {
      ...createMockDashboardData().reviewWorkflow,
      stage: 'global_dedupe',
    },
  };
  let currentScopeIds = ['folder-1'];
  let currentSuggestions: ActionableSuggestion[] = [createSuggestion('s1')];
  let currentTaskResults: TaskResultsState = createMockDashboardData().taskResults;

  const action = createReviewWorkspaceClearAction({
    getDashboard: () => currentDashboard,
    setDashboard: (next: DashboardData) => {
      currentDashboard = next;
    },
    getScopeIds: () => currentScopeIds,
    setScopeIds: (next: string[]) => {
      currentScopeIds = next;
    },
    getSuggestions: async () => currentSuggestions,
    clearSuggestions: async () => {
      currentSuggestions = [];
    },
    restoreSuggestions: async (next: ActionableSuggestion[]) => {
      currentSuggestions = next;
    },
    loadTaskResults: async () => currentTaskResults,
    clearTaskResults: async () => {
      currentTaskResults = { brokenLinks: null, duplicateBookmarks: null };
    },
    restoreTaskResults: async (next: TaskResultsState) => {
      currentTaskResults = next;
    },
    pushLog: async (_message: string, level?: 'info' | 'warning' | 'error') => {
      if (level === 'info') {
        throw new Error('log failed');
      }
    },
    buildNextState: () => ({
      scopeIds: [],
      reviewWorkflow: createEmptyReviewWorkflow(),
      logMessage: 'reset ok',
    }),
  });

  await assert.doesNotReject(() => action.run());
  assert.deepEqual(currentSuggestions, []);
  assert.deepEqual(currentScopeIds, []);
  assert.equal(currentDashboard.reviewWorkflow.stage, 'idle');
});
