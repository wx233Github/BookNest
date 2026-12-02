import test from 'node:test';
import assert from 'node:assert/strict';

import { defaultSettings } from '../dashboard-defaults';
import { createSyncMergeAction } from '../sync-merge-action';
import type { SettingsData } from '../dashboard-types';
import { SyncEngine } from '@/core/services/sync-engine';
import { ConflictResolver } from '@/core/services/conflict-resolver';

const createSettings = (syncStrategy: SettingsData['general']['syncStrategy']): SettingsData => ({
  ...defaultSettings,
  general: {
    ...defaultSettings.general,
    syncStrategy,
  },
});

test('createSyncMergeAction 成功时会临时切到 merge 并恢复原策略', async () => {
  const strategyCalls: SettingsData['general']['syncStrategy'][] = [];
  const action = createSyncMergeAction({
    getSettings: async () => createSettings('push_local'),
    setStrategy: (strategy) => {
      strategyCalls.push(strategy);
    },
    runMerge: async () => ({ conflicts: [{}, {}], pushed: 12 }),
  });

  const result = await action.run();

  assert.equal(result.conflictsCount, 2);
  assert.deepEqual(strategyCalls, ['merge', 'push_local']);
});

test('createSyncMergeAction 失败时也会恢复原策略', async () => {
  const strategyCalls: SettingsData['general']['syncStrategy'][] = [];
  const action = createSyncMergeAction({
    getSettings: async () => createSettings('pull_remote'),
    setStrategy: (strategy) => {
      strategyCalls.push(strategy);
    },
    runMerge: async () => {
      throw new Error('boom');
    },
  });

  await assert.rejects(() => action.run(), /boom/);
  assert.deepEqual(strategyCalls, ['merge', 'pull_remote']);
});

test('createSyncMergeAction 无已保存策略时回退 merge', async () => {
  const strategyCalls: SettingsData['general']['syncStrategy'][] = [];
  const action = createSyncMergeAction({
    getSettings: async () => null,
    setStrategy: (strategy) => {
      strategyCalls.push(strategy);
    },
    runMerge: async () => ({ conflicts: [], pushed: 0 }),
  });

  const result = await action.run();

  assert.equal(result.conflictsCount, 0);
  assert.deepEqual(strategyCalls, ['merge', 'merge']);
});

test('SyncEngine.merge 保留云端独有书签并将完整结果应用到本地', async () => {
  const localBookmark = {
    id: 'local-stable',
    localId: 'local-1',
    type: 'bookmark' as const,
    title: '本地书签',
    url: 'https://local.example',
    parentId: 'toolbar:__root__',
    root: 'toolbar' as const,
    parentPath: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    modifiedAt: '2026-01-01T00:00:00.000Z',
    platform: 'chrome' as const,
  };
  const remoteBookmarks = [
    {
      ...localBookmark,
      id: 'remote-only-1',
      localId: undefined,
      title: '云端书签 1',
      url: 'https://remote-1.example',
    },
    {
      ...localBookmark,
      id: 'remote-only-2',
      localId: undefined,
      title: '云端书签 2',
      url: 'https://remote-2.example',
    },
  ];
  let savedRemote: typeof remoteBookmarks = [];
  let createdLocalTitles: string[] = [];
  const storage = {
    getLocalBookmarks: async () => null,
    setLocalBookmarks: async () => undefined,
    getDeviceId: async () => 'test-device',
    setLastSyncTime: async () => undefined,
    getSettings: async () => null,
  } as never;
  const bookmarkAdapter = {
    getTree: async () => [{ id: 'root', title: 'root', children: [{ id: 'toolbar', title: '书签栏', children: [{ id: 'local-1', title: '本地书签', url: 'https://local.example' }] }] }],
    createBookmark: async ({ title }: { title: string }) => {
      createdLocalTitles.push(title);
      return { id: `created-${title}`, title, url: '', children: [] };
    },
    updateBookmark: async (id: string) => ({ id, title: '', url: '' }),
    moveBookmark: async (id: string) => ({ id, title: '', url: '' }),
  } as never;
  const manifestManager = {
    loadBookmarks: async () => remoteBookmarks,
    saveBookmarks: async (bookmarks: typeof remoteBookmarks) => {
      savedRemote = bookmarks;
    },
    loadManifest: async () => null,
    saveManifest: async () => undefined,
  } as never;
  const engine = new SyncEngine(storage, bookmarkAdapter, manifestManager, new ConflictResolver());
  await engine.initialize();

  const result = await engine.merge();

  assert.equal(result.conflicts.length, 0);
  assert.equal(savedRemote.length, 3);
  assert.deepEqual(createdLocalTitles, ['云端书签 1', '云端书签 2']);
});
