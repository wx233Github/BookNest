import test from 'node:test';
import assert from 'node:assert/strict';

import { createSyncEntryActions } from '../sync-entry-actions';
import type { SyncProgress } from '@/core/types/sync';

test('createSyncEntryActions 未初始化时会记录日志并抛出', async () => {
  const logs: Array<{ message: string; level?: string }> = [];
  const actions = createSyncEntryActions({
    isReady: () => false,
    runPush: async () => {},
    runPull: async () => {},
    runMerge: async () => ({ conflictsCount: 0 }),
    setCompareStatus: () => {},
    setLastSyncedAt: () => {},
    setSyncProgress: () => {},
    pushLog: async (message, level) => {
      logs.push({ message, level });
    },
  });

  await assert.rejects(() => actions.syncPush(), /同步失败：云同步尚未初始化/);
  assert.deepEqual(logs, [{
    message: '同步失败：云同步尚未初始化，请先完成 WebDAV 配置并检查连接',
    level: 'error',
  }]);
});

test('createSyncEntryActions syncPush/syncPull 成功时会更新状态并记录日志', async () => {
  const compareStatuses: string[] = [];
  const syncTimes: string[] = [];
  const logs: Array<{ message: string; level?: string }> = [];
  const actions = createSyncEntryActions({
    isReady: () => true,
    runPush: async () => {},
    runPull: async () => {},
    runMerge: async () => ({ conflictsCount: 0 }),
    setCompareStatus: (status) => {
      compareStatuses.push(status);
    },
    setLastSyncedAt: (value) => {
      syncTimes.push(value);
    },
    setSyncProgress: () => {},
    pushLog: async (message, level) => {
      logs.push({ message, level });
    },
    now: () => '2026-04-10T00:00:00.000Z',
  });

  await actions.syncPush();
  await actions.syncPull();

  assert.deepEqual(compareStatuses, ['in_sync', 'in_sync']);
  assert.deepEqual(syncTimes, ['2026-04-10T00:00:00.000Z', '2026-04-10T00:00:00.000Z']);
  assert.equal(logs.length, 2);
  assert.equal(logs[0]?.level, 'info');
  assert.equal(logs[1]?.level, 'info');
});

test('createSyncEntryActions syncPull 会传递进度回调并更新进度状态', async () => {
  const progressUpdates: (SyncProgress | undefined)[] = [];
  const actions = createSyncEntryActions({
    isReady: () => true,
    runPush: async () => {},
    runPull: async (onProgress) => {
      onProgress?.({ phase: 'preparing', processed: 0, total: 100 });
      onProgress?.({ phase: 'processing', processed: 50, total: 100 });
      onProgress?.({ phase: 'finalizing', processed: 100, total: 100 });
    },
    runMerge: async () => ({ conflictsCount: 0 }),
    setCompareStatus: () => {},
    setLastSyncedAt: () => {},
    setSyncProgress: (progress) => {
      progressUpdates.push(progress);
    },
    pushLog: async () => {},
    now: () => '2026-04-10T00:00:00.000Z',
  });

  await actions.syncPull();

  assert.equal(progressUpdates.length, 5);
  assert.deepEqual(progressUpdates[0], { phase: 'preparing', processed: 0, total: 0 });
  assert.deepEqual(progressUpdates[1], { phase: 'preparing', processed: 0, total: 100 });
  assert.deepEqual(progressUpdates[2], { phase: 'processing', processed: 50, total: 100 });
  assert.deepEqual(progressUpdates[3], { phase: 'finalizing', processed: 100, total: 100 });
  assert.equal(progressUpdates[4], undefined);
});

test('createSyncEntryActions syncMerge 成功时会按冲突数切换日志等级', async () => {
  const logs: Array<{ message: string; level?: string }> = [];
  const actions = createSyncEntryActions({
    isReady: () => true,
    runPush: async () => {},
    runPull: async () => {},
    runMerge: async () => ({ conflictsCount: 2 }),
    setCompareStatus: () => {},
    setLastSyncedAt: () => {},
    setSyncProgress: () => {},
    pushLog: async (message, level) => {
      logs.push({ message, level });
    },
    now: () => '2026-04-10T00:00:00.000Z',
  });

  await actions.syncMerge();

  assert.deepEqual(logs, [{ message: '已执行合并同步，处理 2 项冲突', level: 'warning' }]);
});

test('createSyncEntryActions syncMerge 无冲突时也会写回同步状态与时间', async () => {
  const compareStatuses: string[] = [];
  const syncTimes: string[] = [];
  const logs: Array<{ message: string; level?: string }> = [];
  const actions = createSyncEntryActions({
    isReady: () => true,
    runPush: async () => {},
    runPull: async () => {},
    runMerge: async () => ({ conflictsCount: 0 }),
    setCompareStatus: (status) => {
      compareStatuses.push(status);
    },
    setLastSyncedAt: (value) => {
      syncTimes.push(value);
    },
    setSyncProgress: () => {},
    pushLog: async (message, level) => {
      logs.push({ message, level });
    },
    now: () => '2026-04-10T00:00:00.000Z',
  });

  await actions.syncMerge();

  assert.deepEqual(compareStatuses, ['in_sync']);
  assert.deepEqual(syncTimes, ['2026-04-10T00:00:00.000Z']);
  assert.deepEqual(logs, [{ message: '已执行合并同步，处理 0 项冲突', level: 'info' }]);
});

test('createSyncEntryActions 失败时保留原始异常并记录失败日志', async () => {
  const logs: Array<{ message: string; level?: string }> = [];
  const error = new Error('boom');
  const actions = createSyncEntryActions({
    isReady: () => true,
    runPush: async () => {
      throw error;
    },
    runPull: async () => {},
    runMerge: async () => ({ conflictsCount: 0 }),
    setCompareStatus: () => {},
    setLastSyncedAt: () => {},
    setSyncProgress: () => {},
    pushLog: async (message, level) => {
      logs.push({ message, level });
    },
  });

  await assert.rejects(() => actions.syncPush(), (caught: unknown) => caught === error);
  assert.deepEqual(logs, [{ message: '同步失败: boom', level: 'error' }]);
});

test('createSyncEntryActions 成功后写日志失败时不回滚同步成功状态', async () => {
  const compareStatuses: string[] = [];
  const syncTimes: string[] = [];
  const actions = createSyncEntryActions({
    isReady: () => true,
    runPush: async () => {},
    runPull: async () => {},
    runMerge: async () => ({ conflictsCount: 0 }),
    setCompareStatus: (status) => {
      compareStatuses.push(status);
    },
    setLastSyncedAt: (value) => {
      syncTimes.push(value);
    },
    setSyncProgress: () => {},
    pushLog: async (_message, level) => {
      if (level === 'info') {
        throw new Error('log failed');
      }
    },
    now: () => '2026-04-10T00:00:00.000Z',
  });

  await assert.doesNotReject(() => actions.syncPush());
  assert.deepEqual(compareStatuses, ['in_sync']);
  assert.deepEqual(syncTimes, ['2026-04-10T00:00:00.000Z']);
});
