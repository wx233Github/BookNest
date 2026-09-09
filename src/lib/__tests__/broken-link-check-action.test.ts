import test from 'node:test';
import assert from 'node:assert/strict';

import { createMockDashboardData } from '../dashboard-defaults';
import { createBrokenLinkCheckAction } from '../broken-link-check-action';
import type { DashboardData } from '@/lib/dashboard-types';
import type { BookmarkNode } from '@/core/types/bookmark';
import type { TaskResultsState } from '@/core/types/task-results';
import type { ReviewProgressUpdate } from '../suggestion-generation';

test('createBrokenLinkCheckAction 会写入异常链接结果并记录 warning 日志', async () => {
  let saved: TaskResultsState = { brokenLinks: null, duplicateBookmarks: null };
  const logs: Array<{ message: string; level?: string }> = [];
  const progress: ReviewProgressUpdate[] = [];
  const tree: BookmarkNode[] = [
    { id: '1', title: 'ok', url: 'chrome://bookmarks' },
    { id: '2', title: 'bad', url: 'https://bad.example.com' },
  ];

  const action = createBrokenLinkCheckAction({
    getTree: async () => tree,
    pickScopedNodes: (tree) => tree,
    networkAdapter: {
      fetch: async () => new Response(null, { status: 500 }),
    },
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

  assert.ok(saved.brokenLinks);
  assert.equal(saved.brokenLinks.total, 2);
  assert.equal(saved.brokenLinks.checked, 1);
  assert.equal(saved.brokenLinks.flagged, 1);
  assert.equal(saved.brokenLinks.items.length, 1);
  assert.ok(progress.length >= 2);
  assert.equal(progress[0]?.runtimeCard?.title, '正在检测失效链接');
  assert.equal(progress.at(-1)?.runtimeCard?.summaryHighlight, '已扫描 2 条');
  assert.deepEqual(logs, [
    { message: '失效链接检查完成，检查 1 条网页链接，发现 1 条异常链接，另跳过 1 条非网页链接', level: 'warning' },
  ]);
});

test('createBrokenLinkCheckAction 遇到 AbortError 会记录取消日志并继续抛出', async () => {
  const logs: Array<{ message: string; level?: string }> = [];

  const action = createBrokenLinkCheckAction({
    getTree: async () => [],
    pickScopedNodes: (tree) => tree,
    networkAdapter: {
      fetch: async () => new Response(null, { status: 200 }),
    },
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
  assert.deepEqual(logs, [{ message: '已取消失效链接检查', level: 'info' }]);
});

test('createBrokenLinkCheckAction 成功后写日志失败时不回滚已写入结果', async () => {
  let saved: TaskResultsState = { brokenLinks: null, duplicateBookmarks: null };
  const tree: BookmarkNode[] = [
    { id: '1', title: 'ok', url: 'chrome://bookmarks' },
    { id: '2', title: 'bad', url: 'https://bad.example.com' },
  ];

  const action = createBrokenLinkCheckAction({
    getTree: async () => tree,
    pickScopedNodes: (input) => input,
    networkAdapter: {
      fetch: async () => new Response(null, { status: 500 }),
    },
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
  assert.equal(saved.brokenLinks?.total, 2);
  assert.equal(saved.brokenLinks?.flagged, 1);
});

test('createBrokenLinkCheckAction 保存成功后会同步更新内存 taskResults', async () => {
  let currentDashboard: DashboardData = createMockDashboardData();
  let saved: TaskResultsState = { brokenLinks: null, duplicateBookmarks: null };
  const tree: BookmarkNode[] = [
    { id: '1', title: 'ok', url: 'chrome://bookmarks' },
    { id: '2', title: 'bad', url: 'https://bad.example.com' },
  ];

  const action = createBrokenLinkCheckAction({
    getTree: async () => tree,
    pickScopedNodes: (input) => input,
    networkAdapter: {
      fetch: async () => new Response(null, { status: 500 }),
    },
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

  assert.equal(currentDashboard.taskResults.brokenLinks?.total, 2);
  assert.equal(currentDashboard.taskResults.brokenLinks?.flagged, 1);
});

test('createBrokenLinkCheckAction 保存失败时不提交内存 taskResults', async () => {
  const originalTaskResults: TaskResultsState = {
    brokenLinks: {
      id: 'broken-old',
      type: 'broken_links',
      createdAt: '2026-04-09T00:00:00.000Z',
      total: 1,
      checked: 1,
      flagged: 0,
      confirmed: true,
      items: [
        { id: 'a', title: 'A', url: 'https://a.test', status: 'broken', message: '', selected: true },
      ],
    },
    duplicateBookmarks: null,
  };
  let currentDashboard: DashboardData = {
    ...createMockDashboardData(),
    taskResults: structuredClone(originalTaskResults),
  };

  const action = createBrokenLinkCheckAction({
    getTree: async () => [{ id: '2', title: 'bad', url: 'https://bad.example.com' }],
    pickScopedNodes: (input) => input,
    networkAdapter: {
      fetch: async () => new Response(null, { status: 500 }),
    },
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
