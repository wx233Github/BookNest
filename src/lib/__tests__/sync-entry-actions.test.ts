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

  // 末尾多一次显式「完成」：否则下载结束的瞬间卡片会直接消失，看不到收尾
  assert.equal(progressUpdates.length, 6);
  assert.deepEqual(progressUpdates[0], { phase: 'preparing', processed: 0, total: 0 });
  assert.deepEqual(progressUpdates[1], { phase: 'preparing', processed: 0, total: 100 });
  assert.deepEqual(progressUpdates[2], { phase: 'processing', processed: 50, total: 100 });
  assert.deepEqual(progressUpdates[3], { phase: 'finalizing', processed: 100, total: 100 });
  assert.deepEqual(progressUpdates[4], { phase: 'finalizing', processed: 100, total: 100 });
  assert.equal(progressUpdates[5], undefined);
});

test('createSyncEntryActions syncMerge 成功时会按冲突数切换日志等级', async () => {
  const logs: Array<{ message: string; level?: string }> = [];
  const actions = createSyncEntryActions({
    isReady: () => true,
    runPush: async () => {},
    runPull: async () => {},
    runMerge: async () => ({ conflictsCount: 2, count: 12 }),
    setCompareStatus: () => {},
    setLastSyncedAt: () => {},
    setSyncProgress: () => {},
    pushLog: async (message, level) => {
      logs.push({ message, level });
    },
    now: () => '2026-04-10T00:00:00.000Z',
  });

  await actions.syncMerge();

  assert.equal(logs.length, 1);
  assert.equal(logs[0]?.level, 'warning');
  // 日志要同时说清冲突数与本次涉及条数，而不是只报一个冲突数
  assert.match(logs[0]?.message ?? '', /^已执行合并同步，处理 2 项冲突（共 12 项书签）$/);
});

test('createSyncEntryActions syncMerge 无冲突时写实际动作而不是「处理 0 项冲突」', async () => {
  const compareStatuses: string[] = [];
  const syncTimes: string[] = [];
  const logs: Array<{ message: string; level?: string }> = [];
  const actions = createSyncEntryActions({
    isReady: () => true,
    runPush: async () => {},
    runPull: async () => {},
    runMerge: async () => ({ conflictsCount: 0, count: 5 }),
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
  assert.equal(logs.length, 1);
  assert.equal(logs[0]?.level, 'info');
  assert.match(logs[0]?.message ?? '', /^两端已一致，本次没有改动（共 5 项书签）$/);
});

test('createSyncEntryActions syncMerge 按上传/下载两个方向写进日志', async () => {
  const logs: Array<{ message: string }> = [];
  const actions = createSyncEntryActions({
    isReady: () => true,
    runPush: async () => {},
    runPull: async () => {},
    runMerge: async () => ({
      conflictsCount: 0,
      count: 142,
      summary: {
        uploaded: { added: 2, modified: 5, deleted: 0 },
        downloaded: { added: 0, modified: 0, deleted: 1 },
      },
    }),
    setCompareStatus: () => {},
    setLastSyncedAt: () => {},
    setSyncProgress: () => {},
    pushLog: async (message) => {
      logs.push({ message });
    },
    now: () => '2026-04-10T00:00:00.000Z',
  });

  await actions.syncMerge();

  assert.match(logs[0]?.message ?? '', /^已合并同步：上传 7 项（新增 2、更新 5）、下载 1 项（共 142 项书签）$/);
});

test('createSyncEntryActions syncMerge 会透传进度并带上 merge 动作', async () => {
  const progressUpdates: Array<{ progress: SyncProgress | undefined; action?: string }> = [];
  const actions = createSyncEntryActions({
    isReady: () => true,
    runPush: async () => {},
    runPull: async () => {},
    runMerge: async (onProgress) => {
      onProgress?.({ phase: 'processing', processed: 3, total: 10 });
      return { conflictsCount: 0, count: 10 };
    },
    setCompareStatus: () => {},
    setLastSyncedAt: () => {},
    setSyncProgress: (progress, action) => {
      progressUpdates.push({ progress, action });
    },
    pushLog: async () => {},
    now: () => '2026-04-10T00:00:00.000Z',
  });

  await actions.syncMerge();

  // 同步中心靠「动作 + 阶段 + 进度」渲染阶段标签与进度条，三者都得发出去
  assert.deepEqual(progressUpdates.map((item) => item.action), ['merge', 'merge', 'merge', undefined]);
  assert.deepEqual(progressUpdates[1]?.progress, { phase: 'processing', processed: 3, total: 10 });
  assert.deepEqual(progressUpdates[2]?.progress, { phase: 'finalizing', processed: 10, total: 10 });
  assert.equal(progressUpdates[3]?.progress, undefined);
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

test('createSyncEntryActions 成功日志带上下载数量', async () => {
  const logs: Array<{ message: string; level?: string }> = [];
  const actions = createSyncEntryActions({
    isReady: () => true,
    runPush: async () => {},
    runPull: async (onProgress) => {
      onProgress?.({ phase: 'processing', processed: 100, total: 100 });
    },
    runMerge: async () => ({ conflictsCount: 0 }),
    setCompareStatus: () => {},
    setLastSyncedAt: () => {},
    setSyncProgress: () => {},
    pushLog: async (message, level) => {
      logs.push({ message, level });
    },
    now: () => '2026-04-10T00:00:00.000Z',
  });

  await actions.syncPush();
  await actions.syncPull();

  // 上传没有回报条数时只写动作，不硬凑一个数字
  assert.equal(logs[0]?.message, '已上传本地变更到云端');
  assert.equal(logs[1]?.message, '已从云端下载最新书签（共 100 项书签）');
  assert.equal(logs[0]?.level, 'info');
  assert.equal(logs[1]?.level, 'info');
});

test('createSyncEntryActions 上传成功带上书签数，避免时间线显示「无改动」', async () => {
  const logs: Array<{ message: string; level?: string; meta?: { count?: number } }> = [];
  const actions = createSyncEntryActions({
    isReady: () => true,
    runPush: async (onProgress) => {
      onProgress?.({ phase: 'preparing', processed: 0, total: 150 });
      onProgress?.({ phase: 'processing', processed: 150, total: 150 });
      return { bookmarkCount: 150 };
    },
    runPull: async () => {},
    runMerge: async () => ({ conflictsCount: 0 }),
    setCompareStatus: () => {},
    setLastSyncedAt: () => {},
    setSyncProgress: () => {},
    pushLog: async (message, level, meta) => {
      logs.push({ message, level, meta });
    },
    now: () => '2026-04-10T00:00:00.000Z',
  });

  await actions.syncPush();

  // 上传要有「共 N 项」，时间线才不会因 count 缺失退回「无改动」
  assert.match(logs[0]?.message ?? '', /^已上传本地变更到云端（共 150 项书签）$/);
  assert.equal(logs[0]?.meta?.count, 150);
});
