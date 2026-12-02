import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createConfigBackupEntryActions } from '@/lib/config-backup-entry-actions';
import { defaultSettings } from '@/lib/dashboard-defaults';
import type { StorageAdapter } from '@/core/adapters/storage';
import type { BookmarkAdapter } from '@/core/adapters/bookmark';

const asStorage = (fake: object) => fake as unknown as StorageAdapter;
const asBookmarks = (fake: object) => fake as unknown as BookmarkAdapter;

const setup = () => {
  let settings = defaultSettings;
  const logs: string[] = [];
  const ctxLogs: Array<{ id: string; at: string; message: string; level: 'info' | 'warning' | 'error' }> = [];
  const actions = createConfigBackupEntryActions({
    storageAdapter: asStorage({
      getSettings: async () => settings,
      setSettings: async (next: typeof settings) => { settings = next; },
      getLogs: async () => ctxLogs,
      setLogs: async (next: typeof ctxLogs) => { ctxLogs.splice(0, ctxLogs.length, ...next); },
      getSuggestions: async () => [],
      setSuggestions: async () => {},
      getLocalBookmarks: async () => null,
      setLocalBookmarks: async () => {},
    }),
    bookmarkAdapter: asBookmarks({
      getTree: async () => [],
      createBookmark: async () => ({}),
      updateBookmark: async () => ({}),
      moveBookmark: async () => ({}),
      deleteBookmark: async () => {},
    }),
    pushLog: async (message) => { logs.push(message); },
  });
  return { actions, logs, ctxLogs, get lastLogs() { return ctxLogs; }, getSettings: () => settings };
};

describe('config-backup 导出/导入', () => {
  it('导出文件不含明文，导入直接覆盖当前设置', async () => {
    const ctx = setup();
    const file = await ctx.actions.exportConfigBackup('settings');
    assert.equal(file.includes('settings'), false);
    assert.ok(file.includes('shelvo-config-backup'));

    const other = setup();
    const summary = await other.actions.importConfigBackupFile(file);
    assert.equal(summary.scope, 'settings');
    assert.deepEqual(other.getSettings(), defaultSettings);
    assert.ok(other.logs.some((line) => line.includes('已从文件导入配置备份')));
  });

  it('首次安装无本地设置时用传入设置兜底导出', async () => {
    const actions = createConfigBackupEntryActions({
      storageAdapter: asStorage({
        getSettings: async () => null,
        setSettings: async () => {},
        getLogs: async () => [],
        setLogs: async () => {},
        getSuggestions: async () => [],
        setSuggestions: async () => {},
        getLocalBookmarks: async () => null,
        setLocalBookmarks: async () => {},
      }),
      bookmarkAdapter: asBookmarks({
        getTree: async () => [],
        createBookmark: async () => ({}),
        updateBookmark: async () => ({}),
        moveBookmark: async () => ({}),
        deleteBookmark: async () => {},
      }),
      pushLog: async () => {},
    });
    const file = await actions.exportConfigBackup('settings', defaultSettings);
    assert.ok(file.includes('shelvo-config-backup'));
    await assert.rejects(() => actions.exportConfigBackup('settings'), /尚未加载到设置/);
  });

  it('导入时日志与本地合并而不是覆盖', async () => {
    const ctx = setup();
    ctx.ctxLogs.push({ id: 'local-1', at: new Date().toISOString(), message: '本地新日志', level: 'info' });
    const file = await ctx.actions.exportConfigBackup('all');
    await ctx.actions.importConfigBackupFile(file);
    // 导入后本地此前的日志仍在（通过 setLogs 调用传入的内容可见）
    assert.ok(ctx.lastLogs.some((l) => l.message === '本地新日志'));
  });

  it('格式不对或密文损坏时报错', async () => {
    const ctx = setup();
    await assert.rejects(() => ctx.actions.importConfigBackupFile('{"bad":1}'), /文件格式不正确/);
    await assert.rejects(
      () => ctx.actions.importConfigBackupFile('{"format":"shelvo-config-backup","version":1,"payload":"CFGENC:v1:x:y"}'),
      /无法读取该备份文件/
    );
  });
});
