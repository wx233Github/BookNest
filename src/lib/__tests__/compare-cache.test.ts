import test from 'node:test';
import assert from 'node:assert/strict';

import { COMPARE_CACHE_KEY, COMPARE_CACHE_SCHEMA, readCachedCompare, writeCachedCompare } from '../compare-cache';

type FakeStorage = { get: (key: string) => Promise<Record<string, unknown>>; set: (value: Record<string, unknown>) => Promise<void> };

const withFakeChrome = async (run: () => Promise<void>) => {
  const stored: Record<string, unknown> = {};
  const local: FakeStorage = {
    get: async (key) => ({ [key]: stored[key] }),
    set: async (value) => {
      Object.assign(stored, value);
    },
  };
  const globalWithChrome = globalThis as { chrome?: unknown };
  globalWithChrome.chrome = { storage: { local } };

  try {
    await run();
  } finally {
    delete globalWithChrome.chrome;
  }
};

test('比对缓存能按 WebDAV 地址回读', async () => {
  await withFakeChrome(async () => {
    const compare = { status: 'in_sync' as const, differences: [] };

    assert.equal(await readCachedCompare('https://dav.example.com/'), null);

    writeCachedCompare('https://dav.example.com/', compare, { manifestChecksum: 'abc', localChecksum: 'def' });
    await new Promise((resolve) => setTimeout(resolve, 0));

    assert.deepEqual(await readCachedCompare('https://dav.example.com/'), {
      schemaVersion: COMPARE_CACHE_SCHEMA,
      baseUrl: 'https://dav.example.com/',
      compare,
      manifestChecksum: 'abc',
      localChecksum: 'def',
    });
  });
});

test('没有 schemaVersion 的旧缓存（口径不一致）会被丢弃', async () => {
  const stored: Record<string, unknown> = {
    // 模拟旧版本写入：remoteManifest.bookmarkCount 是含文件夹的节点总数
    [COMPARE_CACHE_KEY]: {
      baseUrl: 'https://dav.example.com/',
      compare: { status: 'remote_ahead', differences: [] },
      manifestChecksum: 'abc',
      localChecksum: 'def',
    },
  };
  const local: FakeStorage = {
    get: async (key) => ({ [key]: stored[key] }),
    set: async (value) => {
      Object.assign(stored, value);
    },
  };
  const globalWithChrome = globalThis as { chrome?: unknown };
  globalWithChrome.chrome = { storage: { local } };

  try {
    assert.equal(await readCachedCompare('https://dav.example.com/'), null);
  } finally {
    delete globalWithChrome.chrome;
  }
});

test('换了 WebDAV 地址后旧缓存不成立', async () => {
  await withFakeChrome(async () => {
    writeCachedCompare('https://old.example.com/', { status: 'in_sync', differences: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    assert.equal(await readCachedCompare('https://new.example.com/'), null);
  });
});

test('非扩展环境读缓存返回 null 而不抛错', async () => {
  assert.equal(await readCachedCompare('https://dav.example.com/'), null);
  assert.doesNotThrow(() => writeCachedCompare('https://dav.example.com/', { status: 'in_sync', differences: [] }));
});

test('缓存键名固定，页面监听据此跳过重载', () => {
  assert.equal(COMPARE_CACHE_KEY, 'compareCache');
});
