import test from 'node:test';
import assert from 'node:assert/strict';

import { createMockDashboardData } from '../dashboard-defaults';
import { createReviewEntryActions } from '../review-entry-actions';
import type { TaskResultsState } from '@/core/types/task-results';

const createTaskResults = (): TaskResultsState => ({
  brokenLinks: {
    id: 'broken-1',
    type: 'broken_links',
    createdAt: '2026-04-18T00:00:00.000Z',
    total: 1,
    checked: 1,
    flagged: 1,
    confirmed: true,
    items: [{ id: 'item-1', title: 'Broken', url: 'https://broken.example.com', status: 'broken', message: '404', selected: true }],
  },
  duplicateBookmarks: null,
});

test('createReviewEntryActions clearLogs 会清空内存日志并清理存储', async () => {
  const dashboard = createMockDashboardData();
  dashboard.logs = [{ id: '1', at: 'now', message: 'x', level: 'info' }];
  let current = dashboard;
  let cleared = 0;

  const actions = createReviewEntryActions({
    getDashboard: () => current,
    setDashboard: (next) => {
      current = next;
    },
    clearLogsInStorage: async () => {
      cleared += 1;
    },
    clearTaskResultsInStorage: async () => {},
  });

  await actions.clearLogs();

  assert.equal(cleared, 1);
  assert.deepEqual(current.logs, []);
  assert.deepEqual(current.reviewWorkflow, dashboard.reviewWorkflow);
  assert.deepEqual(current.suggestions, dashboard.suggestions);
  assert.deepEqual(current.taskResults, dashboard.taskResults);
});

test('createReviewEntryActions clearTaskResults 会同步清空内存任务结果与存储', async () => {
  let cleared = 0;
  const dashboard = createMockDashboardData();
  dashboard.taskResults = createTaskResults();
  let current = dashboard;
  const actions = createReviewEntryActions({
    getDashboard: () => current,
    setDashboard: (next) => {
      current = next;
    },
    clearLogsInStorage: async () => {},
    clearTaskResultsInStorage: async () => {
      cleared += 1;
    },
  });

  await actions.clearTaskResults();

  assert.equal(cleared, 1);
  assert.deepEqual(current.taskResults, { brokenLinks: null, duplicateBookmarks: null });
  assert.deepEqual(current.logs, dashboard.logs);
});

test('createReviewEntryActions clearTaskResults 存储清理失败时不提交内存清空', async () => {
  const dashboard = createMockDashboardData();
  dashboard.taskResults = createTaskResults();
  let current = dashboard;

  const actions = createReviewEntryActions({
    getDashboard: () => current,
    setDashboard: (next) => {
      current = next;
    },
    clearLogsInStorage: async () => {},
    clearTaskResultsInStorage: async () => {
      throw new Error('clear task results failed');
    },
  });

  await assert.rejects(() => actions.clearTaskResults(), /clear task results failed/);
  assert.deepEqual(current.taskResults, dashboard.taskResults);
});

test('createReviewEntryActions clearLogs 存储清理失败时不提交内存清空', async () => {
  const dashboard = createMockDashboardData();
  dashboard.logs = [{ id: '1', at: 'now', message: 'x', level: 'info' }];
  let current = dashboard;

  const actions = createReviewEntryActions({
    getDashboard: () => current,
    setDashboard: (next) => {
      current = next;
    },
    clearLogsInStorage: async () => {
      throw new Error('clear logs failed');
    },
    clearTaskResultsInStorage: async () => {},
  });

  await assert.rejects(() => actions.clearLogs(), /clear logs failed/);
  assert.deepEqual(current.logs, dashboard.logs);
});

test('createReviewEntryActions 仅保留日志与任务结果入口', async () => {
  const actions = createReviewEntryActions({
    getDashboard: () => createMockDashboardData(),
    setDashboard: () => {},
    clearLogsInStorage: async () => {},
    clearTaskResultsInStorage: async () => {},
  });

  assert.equal(typeof actions.clearLogs, 'function');
  assert.equal(typeof actions.clearTaskResults, 'function');
  assert.equal('openReview' in actions, false);
  assert.equal('openReviewHistory' in actions, false);
});
