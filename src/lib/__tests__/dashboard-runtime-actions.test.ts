import test from 'node:test';
import assert from 'node:assert/strict';

import { createDashboardRuntimeActions } from '../dashboard-runtime-actions';

test('createDashboardRuntimeActions getBookmarkCount 成功时返回递归统计结果', async () => {
  const action = createDashboardRuntimeActions({
    getTree: async () => [
      { id: '1', title: '根', children: [{ id: '2', title: 'A', url: 'https://a.com' }] },
      { id: '3', title: 'B', url: 'https://b.com' },
    ],
    getFallbackBookmarkCount: () => 99,
    getLastSyncTime: async () => null,
    getPreviousCount: () => null,
    setPreviousCount: () => {},
    getBackupManager: () => null,
    onBookmarkCountError: () => {
      throw new Error('should not run');
    },
    onBookmarkChangeError: () => {},
    onLoadBackupsError: () => {},
  });

  assert.equal(await action.getBookmarkCount(), 2);
});

test('createDashboardRuntimeActions getBookmarkChange 会更新 previousCount', async () => {
  let previousCount: number | null = null;
  const action = createDashboardRuntimeActions({
    getTree: async () => [{ id: '1', title: 'A', url: 'https://a.com' }],
    getFallbackBookmarkCount: () => 99,
    getLastSyncTime: async () => '2026-04-10T10:00:00.000Z',
    getPreviousCount: () => previousCount,
    setPreviousCount: (count) => {
      previousCount = count;
    },
    getBackupManager: () => null,
    onBookmarkCountError: () => {
      throw new Error('should not run');
    },
    onBookmarkChangeError: () => {
      throw new Error('should not run');
    },
    onLoadBackupsError: () => {},
  });

  const result = await action.getBookmarkChange();
  assert.deepEqual(result, { change: 1, period: '上次同步' });
  assert.equal(previousCount, 1);
});

test('createDashboardRuntimeActions loadBackupsList 无 manager 时返回空数组，失败时回退空数组', async () => {
  const errors: unknown[] = [];
  const withoutManager = createDashboardRuntimeActions({
    getTree: async () => [],
    getFallbackBookmarkCount: () => 0,
    getLastSyncTime: async () => null,
    getPreviousCount: () => null,
    setPreviousCount: () => {},
    getBackupManager: () => null,
    onBookmarkCountError: () => {},
    onBookmarkChangeError: () => {},
    onLoadBackupsError: (error) => {
      errors.push(error);
    },
  });

  assert.deepEqual(await withoutManager.loadBackupsList(), []);

  const withFailure = createDashboardRuntimeActions({
    getTree: async () => [],
    getFallbackBookmarkCount: () => 0,
    getLastSyncTime: async () => null,
    getPreviousCount: () => null,
    setPreviousCount: () => {},
    getBackupManager: () => ({
      listBackups: async () => {
        throw new Error('boom');
      },
    }),
    onBookmarkCountError: () => {},
    onBookmarkChangeError: () => {},
    onLoadBackupsError: (error) => {
      errors.push(error);
    },
  });

  assert.deepEqual(await withFailure.loadBackupsList(), []);
  assert.equal(errors.length, 1);
});
