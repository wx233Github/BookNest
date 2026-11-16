import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BaseStorageAdapter, type StorageDriver } from '../../core/adapters/storage-adapter-base';
import { STORAGE_KEYS } from '../../platforms/shared/storage-keys';

const createDriver = (initial: Record<string, unknown> = {}) => {
  const store: Record<string, unknown> = { ...initial };
  const writes: Array<Record<string, unknown>> = [];
  const driver: StorageDriver = {
    read: async (keys) => {
      const wanted = Array.isArray(keys) ? keys : [keys];
      return Object.fromEntries(wanted.filter((key) => key in store).map((key) => [key, store[key]]));
    },
    write: async (values) => {
      writes.push(values);
      Object.assign(store, values);
    },
    clear: async () => {
      for (const key of Object.keys(store)) delete store[key];
    },
    devicePrefix: 'test',
  };

  return { driver, store, writes };
};

describe('BaseStorageAdapter', () => {
  it('没有存过备份配置时返回默认值', async () => {
    const { driver } = createDriver();
    const adapter = new BaseStorageAdapter(driver);

    assert.deepEqual(await adapter.getBackupConfig(), { retention: 10, fullSyncInterval: 7, backupOnSync: true });
  });

  it('未设置过的设置项返回 null 而不是 undefined', async () => {
    const { driver } = createDriver();
    const adapter = new BaseStorageAdapter(driver);

    assert.equal(await adapter.getSettings(), null);
    assert.equal(await adapter.getLastSyncTime(), null);
  });

  it('设备 id 首次生成后复用同一个值，且带平台前缀', async () => {
    const { driver, writes } = createDriver();
    const adapter = new BaseStorageAdapter(driver);

    const first = await adapter.getDeviceId();
    const second = await adapter.getDeviceId();

    assert.match(first, /^test-[0-9a-f-]{36}$/);
    assert.equal(first, second);
    assert.equal(writes.length, 1);
  });

  it('写入日志时按保留策略裁剪，读取时同样裁剪', async () => {
    const { driver } = createDriver({
      [STORAGE_KEYS.LOGS]: [
        { id: 'old', at: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString(), message: '过期', level: 'info' },
      ],
    });
    const adapter = new BaseStorageAdapter(driver);

    const now = new Date().toISOString();
    await adapter.setLogs([{ id: 'new', at: now, message: '新日志', level: 'error' }]);

    const stored = await adapter.getLogs();
    assert.deepEqual(stored.map((log) => log.id), ['new']);
  });

  it('自动整理建议兼容旧的单条字段', async () => {
    const { driver } = createDriver({
      autoOrganizeSuggestion: { id: 'legacy', title: '旧建议', targetFolder: '工作', reason: '测试' },
    });
    const adapter = new BaseStorageAdapter(driver);

    const list = await adapter.getAutoOrganizeSuggestions();
    assert.equal(list.length, 1);
  });

  it('clear 会清空底层存储', async () => {
    const { driver, store } = createDriver({ [STORAGE_KEYS.SETTINGS]: { ai: {} } });
    const adapter = new BaseStorageAdapter(driver);

    await adapter.clear();
    assert.deepEqual(Object.keys(store), []);
  });
});
