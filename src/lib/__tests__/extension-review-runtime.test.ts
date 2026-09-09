import test from 'node:test';
import assert from 'node:assert/strict';

import { createMockDashboardData } from '../dashboard-defaults';
import { createExtensionReviewRuntime } from '../extension-review-runtime';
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

test('createExtensionReviewRuntime 管理 scope ids 与 abort controller', () => {
  let dashboard = createMockDashboardData();
  const runtime = createExtensionReviewRuntime({
    getDashboard: () => dashboard,
    setDashboard: (next) => {
      dashboard = next;
    },
    clearSuggestions: async () => {},
    getSuggestions: async () => [],
    restoreSuggestions: async () => {},
  });

  runtime.setScopeIds(['a', 'b']);
  assert.deepEqual(runtime.getScopeIds(), ['a', 'b']);

  let aborted = false;
  runtime.setAbortController({
    abort: () => {
      aborted = true;
    },
  } as AbortController);
  runtime.cancelSuggestionGeneration();

  assert.equal(aborted, true);
});

test('createExtensionReviewRuntime updateReviewStage 会写回 reviewWorkflow', () => {
  let dashboard = createMockDashboardData();
  const runtime = createExtensionReviewRuntime({
    getDashboard: () => dashboard,
    setDashboard: (next) => {
      dashboard = next;
    },
    clearSuggestions: async () => {},
    getSuggestions: async () => [],
    restoreSuggestions: async () => {},
  });

  runtime.updateReviewStage('folder_review');

  assert.equal(dashboard.reviewWorkflow.stage, 'folder_review');
  assert.equal(typeof dashboard.reviewWorkflow.stages.folder_review, 'string');
  assert.equal(dashboard.reviewWorkflow.stages.global_dedupe, null);
});

test('createExtensionReviewRuntime rerunSuggestions 会先清理建议再重置阶段并执行生成', async () => {
  let dashboard = createMockDashboardData();
  dashboard.reviewWorkflow.stage = 'suggestions_ready';
  const calls: string[] = [];

  const runtime = createExtensionReviewRuntime({
    getDashboard: () => dashboard,
    setDashboard: (next) => {
      dashboard = next;
      calls.push(`stage:${next.reviewWorkflow.stage}`);
    },
    clearSuggestions: async () => {
      calls.push('clear');
    },
    getSuggestions: async () => [],
    restoreSuggestions: async () => {},
  });

  await runtime.rerunSuggestions(async () => {
    calls.push('run');
  });

  assert.deepEqual(calls, ['clear', 'stage:folder_review', 'run']);
  assert.equal(dashboard.reviewWorkflow.stage, 'folder_review');
});

test('createExtensionReviewRuntime rerunSuggestions 失败时会回滚 reviewWorkflow stage', async () => {
  let dashboard = createMockDashboardData();
  dashboard.reviewWorkflow.stage = 'suggestions_ready';
  const calls: string[] = [];
  const error = new Error('rerun failed');
  const originalSuggestions = [createSuggestion('s1'), createSuggestion('s2')];
  let currentSuggestions = structuredClone(originalSuggestions);

  const runtime = createExtensionReviewRuntime({
    getDashboard: () => dashboard,
    setDashboard: (next) => {
      dashboard = next;
      calls.push(`stage:${next.reviewWorkflow.stage}`);
    },
    clearSuggestions: async () => {
      calls.push('clear');
      currentSuggestions = [];
    },
    getSuggestions: async () => currentSuggestions,
    restoreSuggestions: async (next: ActionableSuggestion[]) => {
      currentSuggestions = next;
    },
  });

  await assert.rejects(() => runtime.rerunSuggestions(async () => {
    calls.push('run');
    throw error;
  }), (caught: unknown) => caught === error);

  assert.deepEqual(calls, ['clear', 'stage:folder_review', 'run', 'stage:suggestions_ready']);
  assert.equal(dashboard.reviewWorkflow.stage, 'suggestions_ready');
  assert.deepEqual(currentSuggestions, originalSuggestions);
});
