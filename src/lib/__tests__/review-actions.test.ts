import test from 'node:test';
import assert from 'node:assert/strict';

import { createMockDashboardData } from '../dashboard-defaults';
import { extensionActionMessages } from '../app-config';
import { clearDashboardLogs, buildResetReviewWorkflowState } from '../review-actions';

test('clearDashboardLogs 只清空 logs', () => {
  const current = createMockDashboardData(new Date('2026-04-10T10:00:00.000Z'));
  current.logs = [
    { id: 'log-1', at: '2026-04-10T10:00:00.000Z', message: 'a', level: 'info' },
  ];

  const next = clearDashboardLogs(current);

  assert.deepEqual(next.logs, []);
  assert.deepEqual(next.reviewWorkflow, current.reviewWorkflow);
  assert.deepEqual(next.snapshot, current.snapshot);
  assert.notEqual(next, current);
});

test('buildResetReviewWorkflowState 会清空 scope 并重置 review workflow', () => {
  const current = createMockDashboardData(new Date('2026-04-10T10:00:00.000Z'));
  current.reviewWorkflow = {
    stage: 'suggestions_ready',
    stages: {
      folder_review: '2026-04-10T10:00:00.000Z',
      global_dedupe: '2026-04-10T10:05:00.000Z',
      suggestions_ready: '2026-04-10T10:10:00.000Z',
    },
  };

  const next = buildResetReviewWorkflowState(current, ['a', 'b']);

  assert.deepEqual(next.scopeIds, []);
  assert.deepEqual(next.reviewWorkflow, {
    stage: 'idle',
    stages: {
      folder_review: null,
      global_dedupe: null,
      suggestions_ready: null,
    },
  });
  assert.equal(next.logMessage, extensionActionMessages.resetWorkflow);
});
