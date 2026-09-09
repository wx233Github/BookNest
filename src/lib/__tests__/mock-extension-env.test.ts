import test from 'node:test';
import assert from 'node:assert/strict';

import {
  clearMockExtensionEnv,
  mockChromeBookmarks,
  mockChromeRuntime,
  mockChromeStorage,
  resetMockExtensionEnv,
} from './helpers/mock-extension-env';

test.afterEach(() => {
  resetMockExtensionEnv();
});

test('mock extension helper 能安装 runtime/storage/bookmarks 并支持清空', async () => {
  const getCalls: string[] = [];

  mockChromeRuntime({
    getPlatformInfo: async () => ({ os: 'android' }),
  });
  mockChromeStorage({
    get: async (key) => {
      getCalls.push(String(key));
      return { [String(key)]: 'value' };
    },
    set: async () => undefined,
    remove: async () => undefined,
  });
  mockChromeBookmarks({
    getTree: async () => [{ id: 'root', title: 'Root' }],
    search: async (query) => [{ id: query, title: `match:${query}` }],
  });

  assert.equal((await globalThis.chrome.runtime.getPlatformInfo()).os, 'android');
  assert.deepEqual(await globalThis.chrome.storage.local.get('settings'), { settings: 'value' });
  assert.deepEqual(await globalThis.chrome.bookmarks.getTree(), [{ id: 'root', title: 'Root' }]);
  assert.deepEqual(await globalThis.chrome.bookmarks.search('abc'), [{ id: 'abc', title: 'match:abc' }]);
  assert.deepEqual(getCalls, ['settings']);

  clearMockExtensionEnv();

  assert.equal(globalThis.chrome, undefined);
  assert.equal(globalThis.browser, undefined);
});
