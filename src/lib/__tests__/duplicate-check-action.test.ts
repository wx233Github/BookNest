import test from 'node:test';
import assert from 'node:assert/strict';

import { createMockDashboardData } from '../dashboard-defaults';
import { createDuplicateCheckAction } from '../duplicate-check-action';
import type { DashboardData } from '@/lib/dashboard-types';
import type { BookmarkNode } from '@/core/types/bookmark';
import type { TaskResultsState } from '@/core/types/task-results';
import type { ReviewProgressUpdate } from '../suggestion-generation';

test('createDuplicateCheckAction 会写入重复书签结果并记录 warning 日志', async () => {
  let saved: TaskResultsState = { brokenLinks: null, duplicateBookmarks: null };
  const logs: Array<{ message: string; level?: string }> = [];
  const progress: ReviewProgressUpdate[] = [];
  const tree: BookmarkNode[] = [
    { id: '1', title: 'A', url: 'https://a.com' },
    { id: '2', title: 'B', url: 'https://a.com' },
  ];

  const action = createDuplicateCheckAction({
    getTree: async () => tree,
    pickScopedNodes: (tree) => tree,
    saveTaskResults: async (updater) => {
      saved = updater(saved);
    },
    pushLog: async (message, level) => {
      logs.push({ message, level });
    },
    onProgress: (state) => {
      progress.push(state);
    },
    throwIfAborted: () => {},
    now: () => '2026-04-10T00:00:00.000Z',
  });

  await action.run();

  assert.ok(saved.duplicateBookmarks);
  assert.equal(saved.duplicateBookmarks.groups, 1);
  assert.equal(saved.duplicateBookmarks.total, 2);
  assert.equal(saved.duplicateBookmarks.items.length, 1);
  assert.ok(progress.length >= 2);
  assert.equal(progress[0]?.runtimeCard?.title, '正在检测重复书签');
  assert.equal(progress.at(-1)?.runtimeCard?.summaryHighlight, '已发现 1 组');
  assert.deepEqual(logs, [{ message: '重复书签检查完成，发现 1 组重复书签（共 2 个重复项）', level: 'warning' }]);
});

test('createDuplicateCheckAction 遇到 AbortError 会记录取消日志并继续抛出', async () => {
  const logs: Array<{ message: string; level?: string }> = [];

  const action = createDuplicateCheckAction({
    getTree: async () => [],
    pickScopedNodes: (tree) => tree,
    saveTaskResults: async () => {
      throw new Error('should not save');
    },
    pushLog: async (message, level) => {
      logs.push({ message, level });
    },
    throwIfAborted: () => {
      throw new DOMException('stop', 'AbortError');
    },
  });

  await assert.rejects(() => action.run(), (error: unknown) => error instanceof DOMException && error.name === 'AbortError');
  assert.deepEqual(logs, [{ message: '已取消重复书签检查', level: 'info' }]);
});

test('createDuplicateCheckAction 成功后写日志失败时不回滚已写入结果', async () => {
  let saved: TaskResultsState = { brokenLinks: null, duplicateBookmarks: null };
  const tree: BookmarkNode[] = [
    { id: '1', title: 'A', url: 'https://a.com' },
    { id: '2', title: 'B', url: 'https://a.com' },
  ];

  const action = createDuplicateCheckAction({
    getTree: async () => tree,
    pickScopedNodes: (input) => input,
    saveTaskResults: async (updater) => {
      saved = updater(saved);
    },
    pushLog: async (_message, level) => {
      if (level === 'warning') {
        throw new Error('log failed');
      }
    },
    throwIfAborted: () => {},
    now: () => '2026-04-10T00:00:00.000Z',
  });

  await assert.doesNotReject(() => action.run());
  assert.equal(saved.duplicateBookmarks?.groups, 1);
  assert.equal(saved.duplicateBookmarks?.total, 2);
});

test('createDuplicateCheckAction 保存成功后会同步更新内存 taskResults', async () => {
  let currentDashboard: DashboardData = createMockDashboardData();
  let saved: TaskResultsState = { brokenLinks: null, duplicateBookmarks: null };
  const tree: BookmarkNode[] = [
    { id: '1', title: 'A', url: 'https://a.com' },
    { id: '2', title: 'B', url: 'https://a.com' },
  ];

  const action = createDuplicateCheckAction({
    getTree: async () => tree,
    pickScopedNodes: (input) => input,
    saveTaskResults: async (updater) => {
      saved = updater(saved);
      return saved;
    },
    getDashboard: () => currentDashboard,
    setDashboard: (next: DashboardData) => {
      currentDashboard = next;
    },
    pushLog: async () => {},
    throwIfAborted: () => {},
    now: () => '2026-04-10T00:00:00.000Z',
  });

  await action.run();

  assert.equal(currentDashboard.taskResults.duplicateBookmarks?.groups, 1);
  assert.equal(currentDashboard.taskResults.duplicateBookmarks?.total, 2);
});

test('createDuplicateCheckAction 保存失败时不提交内存 taskResults', async () => {
  const originalTaskResults: TaskResultsState = {
    brokenLinks: null,
    duplicateBookmarks: {
      id: 'dup-old',
      type: 'duplicate_bookmarks',
      createdAt: '2026-04-09T00:00:00.000Z',
      total: 2,
      groups: 1,
      confirmed: true,
      items: [
        {
          id: 'group-old',
          url: 'https://same.test',
          count: 2,
          items: [
            { id: 'a', title: 'A', url: 'https://same.test', parentTitle: 'P', dateAdded: 1, selected: true },
            { id: 'b', title: 'B', url: 'https://same.test', parentTitle: 'P', dateAdded: 2, selected: false },
          ],
        },
      ],
    },
  };
  let currentDashboard: DashboardData = {
    ...createMockDashboardData(),
    taskResults: structuredClone(originalTaskResults),
  };

  const action = createDuplicateCheckAction({
    getTree: async () => [{ id: '2', title: 'B', url: 'https://a.com' }],
    pickScopedNodes: (input) => input,
    saveTaskResults: async () => {
      throw new Error('save failed');
    },
    getDashboard: () => currentDashboard,
    setDashboard: (next: DashboardData) => {
      currentDashboard = next;
    },
    pushLog: async () => {},
    throwIfAborted: () => {},
    now: () => '2026-04-10T00:00:00.000Z',
  });

  await assert.rejects(() => action.run(), /save failed/);
  assert.deepEqual(currentDashboard.taskResults, originalTaskResults);
});
