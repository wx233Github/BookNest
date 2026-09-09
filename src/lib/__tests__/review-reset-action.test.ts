import test from 'node:test';
import assert from 'node:assert/strict';

import { createEmptyReviewWorkflow, createMockDashboardData } from '../dashboard-defaults';
import { createReviewResetAction } from '../review-reset-action';
import type { DashboardData } from '../dashboard-types';
import type { ActionableSuggestion } from '@/core/types/suggestion';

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

test('createReviewResetAction 会重置 scope、工作流并写日志', async () => {
  const dashboard = createMockDashboardData();
  let currentDashboard = dashboard;
  let currentScopeIds = ['a', 'b'];
  const logs: Array<{ message: string; level?: string }> = [];
  let suggestionsCleared = 0;

  const action = createReviewResetAction({
    getDashboard: () => currentDashboard,
    setDashboard: (next) => {
      currentDashboard = next;
    },
    getScopeIds: () => currentScopeIds,
    setScopeIds: (next) => {
      currentScopeIds = next;
    },
    buildNextState: () => ({
      scopeIds: [],
      reviewWorkflow: createEmptyReviewWorkflow(),
      logMessage: 'reset ok',
    }),
    clearSuggestions: async () => {
      suggestionsCleared += 1;
    },
    pushLog: async (message, level) => {
      logs.push({ message, level });
    },
  });

  await action.run();

  assert.deepEqual(currentScopeIds, []);
  assert.equal(suggestionsCleared, 1);
  assert.equal(currentDashboard.reviewWorkflow.stage, 'idle');
  assert.deepEqual(logs, [{ message: 'reset ok', level: 'info' }]);
});

test('createReviewResetAction clearSuggestions 失败时不提交部分重置状态', async () => {
  const dashboard = createMockDashboardData();
  let currentDashboard: DashboardData = {
    ...dashboard,
    reviewWorkflow: {
      ...dashboard.reviewWorkflow,
      stage: 'folder_review' as const,
    },
  };
  let currentScopeIds = ['a', 'b'];
  let logCalls = 0;

  const action = createReviewResetAction({
    getDashboard: () => currentDashboard,
    setDashboard: (next) => {
      currentDashboard = next;
    },
    getScopeIds: () => currentScopeIds,
    setScopeIds: (next) => {
      currentScopeIds = next;
    },
    buildNextState: () => ({
      scopeIds: [],
      reviewWorkflow: createEmptyReviewWorkflow(),
      logMessage: 'reset ok',
    }),
    clearSuggestions: async () => {
      throw new Error('clear failed');
    },
    pushLog: async () => {
      logCalls += 1;
    },
  });

  await assert.rejects(() => action.run(), /clear failed/);
  assert.deepEqual(currentScopeIds, ['a', 'b']);
  assert.equal(currentDashboard.reviewWorkflow.stage, 'folder_review');
  assert.equal(logCalls, 0);
});

test('createReviewResetAction 成功后写日志失败时不把重置结果伪装成失败', async () => {
  const dashboard = createMockDashboardData();
  let currentDashboard: DashboardData = {
    ...dashboard,
    reviewWorkflow: {
      ...dashboard.reviewWorkflow,
      stage: 'folder_review' as const,
    },
  };
  let currentScopeIds = ['a', 'b'];
  let cleared = 0;

  const action = createReviewResetAction({
    getDashboard: () => currentDashboard,
    setDashboard: (next) => {
      currentDashboard = next;
    },
    getScopeIds: () => currentScopeIds,
    setScopeIds: (next) => {
      currentScopeIds = next;
    },
    buildNextState: () => ({
      scopeIds: [],
      reviewWorkflow: createEmptyReviewWorkflow(),
      logMessage: 'reset ok',
    }),
    clearSuggestions: async () => {
      cleared += 1;
    },
    pushLog: async (_message, level) => {
      if (level === 'info') {
        throw new Error('log failed');
      }
    },
  });

  await assert.doesNotReject(() => action.run());
  assert.equal(cleared, 1);
  assert.deepEqual(currentScopeIds, []);
  assert.equal(currentDashboard.reviewWorkflow.stage, 'idle');
});

test('createReviewResetAction 成功时会同步清空当前 dashboard.suggestions', async () => {
  let currentDashboard: DashboardData = {
    ...createMockDashboardData(),
    suggestions: [createSuggestion('s1')],
    reviewWorkflow: {
      ...createMockDashboardData().reviewWorkflow,
      stage: 'suggestions_ready',
    },
  };
  let currentScopeIds = ['a'];

  const action = createReviewResetAction({
    getDashboard: () => currentDashboard,
    setDashboard: (next) => {
      currentDashboard = next;
    },
    getScopeIds: () => currentScopeIds,
    setScopeIds: (next) => {
      currentScopeIds = next;
    },
    buildNextState: () => ({
      scopeIds: [],
      reviewWorkflow: createEmptyReviewWorkflow(),
      logMessage: 'reset ok',
    }),
    clearSuggestions: async () => {},
    pushLog: async () => {},
  });

  await action.run();

  assert.deepEqual(currentDashboard.suggestions, []);
  assert.equal(currentDashboard.reviewWorkflow.stage, 'idle');
});
