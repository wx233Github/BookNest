import test from 'node:test';
import assert from 'node:assert/strict';

import { createEmptyTaskResults, createExtensionStorageActions } from '../extension-storage-actions';
import type { DashboardData } from '../dashboard-types';
import type { TaskResultsState } from '@/core/types/task-results';

test('createEmptyTaskResults 返回空结果', () => {
  assert.deepEqual(createEmptyTaskResults(), {
    brokenLinks: null,
    duplicateBookmarks: null,
  });
});

test('pushLog 会追加日志并递增 id', async () => {
  let savedLogs: DashboardData['logs'] = [];
  const createActions = () => createExtensionStorageActions({
    storageAdapter: {
      getLogs: async () => savedLogs,
      setLogs: async (logs) => {
        savedLogs = logs;
      },
      clearSuggestions: async () => {},
      getTaskResults: async () => createEmptyTaskResults(),
      setTaskResults: async () => {},
    },
    initialLogSeed: 7,
  });
  const actions = createActions();

  await actions.pushLog('first');
  await actions.pushLog('second', 'warning');

  assert.equal(savedLogs.length, 2);
  assert.match(savedLogs[0]?.id ?? '', /^log-[a-z0-9]+-8$/);
  assert.equal(savedLogs[0]?.level, 'warning');
  assert.match(savedLogs[1]?.id ?? '', /^log-[a-z0-9]+-7$/);

  // 模拟扩展上下文重启：计数器归零后新日志也不能与已存日志撞号。
  await new Promise((resolve) => setTimeout(resolve, 2));
  await createActions().pushLog('after restart');
  assert.equal(savedLogs.length, 3);
  assert.equal(new Set(savedLogs.map((log) => log.id)).size, 3);
});

test('loadTaskResults 失败时回退空结果并上报错误', async () => {
  const errors: unknown[] = [];
  const actions = createExtensionStorageActions({
    storageAdapter: {
      getLogs: async () => [],
      setLogs: async () => {},
      clearSuggestions: async () => {},
      getTaskResults: async () => {
        throw new Error('boom');
      },
      setTaskResults: async () => {},
    },
    onLoadTaskResultsError: (error) => {
      errors.push(error);
    },
  });

  const result = await actions.loadTaskResults();

  assert.deepEqual(result, createEmptyTaskResults());
  assert.equal(errors.length, 1);
});

test('saveTaskResults 会在读取失败后基于空结果保存', async () => {
  let savedState: TaskResultsState | null = null;
  const actions = createExtensionStorageActions({
    storageAdapter: {
      getLogs: async () => [],
      setLogs: async () => {},
      clearSuggestions: async () => {},
      getTaskResults: async () => {
        throw new Error('broken');
      },
      setTaskResults: async (state) => {
        savedState = state;
      },
    },
  });

  const next: TaskResultsState = await actions.saveTaskResults((current) => ({
    ...current,
    brokenLinks: {
      id: 'task-1',
      type: 'broken_links',
      createdAt: '2026-04-10T00:00:00.000Z',
      total: 1,
      checked: 1,
      flagged: 0,
      confirmed: false,
      items: [],
    },
  }));

  assert.deepEqual(savedState, next);
  assert.equal(next.brokenLinks?.checked, 1);
  assert.equal(next.duplicateBookmarks, null);
});
