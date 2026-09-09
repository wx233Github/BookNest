import test from 'node:test';
import assert from 'node:assert/strict';

import { applyExtensionEnvStub, installPlaywrightExtensionEnv } from '../../../scripts/playwright/extension-env-stub';

test('applyExtensionEnvStub 会安装统一的扩展环境 stub 并支持基础读写', async () => {
  const target: Record<string, unknown> = {};

  applyExtensionEnvStub(target, {
    platformInfo: { os: 'android' },
    storage: {
      settings: { theme: 'dark' },
    },
    bookmarkTree: [{ id: 'root', title: 'Root' }],
    recentBookmarks: [{ id: 'recent-1', title: 'Recent 1' }],
    searchResults: [{ id: 'search-1', title: 'Search 1' }],
  });

  const chromeApi = (target as { chrome: any }).chrome;
  assert.ok(chromeApi);
  assert.equal((await chromeApi.runtime.getPlatformInfo()).os, 'android');
  assert.deepEqual(await chromeApi.storage.local.get('settings'), { settings: { theme: 'dark' } });

  await chromeApi.storage.local.set({ runtimeFlag: true });
  assert.deepEqual(await chromeApi.storage.local.get(['settings', 'runtimeFlag']), {
    settings: { theme: 'dark' },
    runtimeFlag: true,
  });

  await chromeApi.storage.local.remove('runtimeFlag');
  assert.deepEqual(await chromeApi.bookmarks.getTree(), [{ id: 'root', title: 'Root' }]);
  assert.deepEqual(await chromeApi.bookmarks.getRecent(5), [{ id: 'recent-1', title: 'Recent 1' }]);
  assert.deepEqual(await chromeApi.bookmarks.search('query'), [{ id: 'search-1', title: 'Search 1' }]);
  assert.equal(typeof chromeApi.tabs.create, 'function');
  assert.equal(typeof chromeApi.alarms.create, 'function');
  assert.ok((target as { browser: unknown }).browser);
});

test('applyExtensionEnvStub 的 bookmarks API 同时兼容 callback 风格调用', async () => {
  const target: Record<string, unknown> = {};

  applyExtensionEnvStub(target, {
    bookmarkTree: [{ id: 'root', title: 'Root' }],
    recentBookmarks: [{ id: 'recent-1', title: 'Recent 1' }],
    searchResults: [{ id: 'search-1', title: 'Search 1' }],
  });

  const chromeApi = (target as { chrome: any }).chrome;

  const tree = await new Promise<unknown>((resolve) => {
    chromeApi.bookmarks.getTree((value: unknown) => resolve(value));
  });
  const recent = await new Promise<unknown>((resolve) => {
    chromeApi.bookmarks.getRecent(5, (value: unknown) => resolve(value));
  });
  const search = await new Promise<unknown>((resolve) => {
    chromeApi.bookmarks.search('query', (value: unknown) => resolve(value));
  });

  assert.deepEqual(tree, [{ id: 'root', title: 'Root' }]);
  assert.deepEqual(recent, [{ id: 'recent-1', title: 'Recent 1' }]);
  assert.deepEqual(search, [{ id: 'search-1', title: 'Search 1' }]);
});

test('installPlaywrightExtensionEnv 会通过 addInitScript 注入统一 stub', async () => {
  const calls: unknown[][] = [];
  const page = {
    addInitScript: async (...args: unknown[]) => {
      calls.push(args);
    },
  };

  await installPlaywrightExtensionEnv(page, {
    platformInfo: { os: 'android' },
  });

  assert.equal(calls.length, 1);
  assert.equal(typeof calls[0]?.[0], 'function');
  assert.deepEqual(calls[0]?.[1], { platformInfo: { os: 'android' } });
});
