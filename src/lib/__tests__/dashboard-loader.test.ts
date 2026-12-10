import test from 'node:test';
import assert from 'node:assert/strict';

import { createDashboardLoader } from '../dashboard-loader';
import { writeCachedCompare } from '../compare-cache';
import { createMockDashboardData, defaultSettings } from '../dashboard-defaults';
import type { CompareResult, SyncManifest } from '@/core/types/sync';
import type { DashboardData } from '../dashboard-types';

const createCompareResult = (status: CompareResult['status']): CompareResult => ({
  status,
  localCount: 1,
  remoteCount: 1,
  differences: [],
});

const createManifest = (): SyncManifest => ({
  version: '1',
  schemaVersion: 'v2',
  lastModified: '2026-04-11T00:00:00.000Z',
  deviceId: 'device-1',
  devices: [],
  bookmarkCount: 3,
  checksum: 'abc',
});

test('createDashboardLoader 会加载 dashboard 数据并写回 compare', async () => {
  const calls: string[] = [];
  const compareResult = createCompareResult('in_sync');
  const remoteManifest = createManifest();
  const builtCompare: DashboardData['compare'] = { status: 'in_sync', differences: [], remoteManifest };
  const settings = defaultSettings;
  const builtResponse: DashboardData = {
    ...createMockDashboardData(),
    compare: builtCompare,
    snapshot: { counts: { bookmarks: 11 } },
    localChange: { change: 2, period: '刚刚' },
    syncState: { lastSyncedAt: 'sync-time' },
    logs: [{ id: 'log-1', at: '2026-04-11T00:00:00.000Z', message: 'log', level: 'info' }],
    settings,
    taskResults: { brokenLinks: null, duplicateBookmarks: null },
    suggestions: [],
  };
  let savedCompare: unknown = null;

  const loader = createDashboardLoader({
    loadSettings: async () => settings,
    initializeServices: async (value) => {
      calls.push(`initialize:${value === settings}`);
    },
    getBookmarkCount: async () => 11,
    getBookmarkChange: async () => ({ change: 2, period: '刚刚' }),
    getLastSyncTime: async () => 'sync-time',
    getLogs: async () => [{ id: 'log-1', at: '2026-04-11T00:00:00.000Z', message: 'log', level: 'info' }],
    getSuggestions: async () => [],
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    hasConfiguredWebdav: (value) => value === settings,
    getSyncEngine: () => ({
      compare: async () => compareResult,
      loadRemoteManifest: async () => createManifest(),
      getLocalState: async () => ({ bookmarks: [], checksum: 'local-1' }),
    }),
    buildCompare: (payload) => {
      calls.push(`buildCompare:${payload.compareResult?.status ?? 'fallback'}`);
      return builtCompare;
    },
    updateCompare: (value) => {
      savedCompare = value;
    },
    buildResponse: (payload) => {
      calls.push('buildResponse');
      assert.equal(payload.compare, builtCompare);
      assert.equal(payload.bookmarkCount, 11);
      assert.deepEqual(payload.bookmarkChange, { change: 2, period: '刚刚' });
      assert.equal(payload.lastSync, 'sync-time');
      assert.deepEqual(payload.logs, [{ id: 'log-1', at: '2026-04-11T00:00:00.000Z', message: 'log', level: 'info' }]);
      assert.deepEqual(payload.suggestions, []);
      assert.deepEqual(payload.settings, { ...settings, cloned: true });
      return {
        ...builtResponse,
        settings: payload.settings as DashboardData['settings'],
        taskResults: payload.taskResults,
      };
    },
    cloneSettings: () => ({ ...settings, cloned: true } as typeof settings & { cloned: true }),
    loadDefaultSettings: async () => defaultSettings,
    onCompareError: () => {
      throw new Error('should not be called');
    },
    getBaseData: () => createMockDashboardData(),
  });

  const result = await loader.getDashboard();

  assert.deepEqual(result, {
    ...builtResponse,
    settings: { ...settings, cloned: true },
  });
  assert.equal(savedCompare, builtCompare);
  assert.deepEqual(calls, ['initialize:true', 'buildCompare:in_sync', 'buildResponse']);
});

test('createDashboardLoader 无 syncEngine 时回退到默认 compare，并在无设置时加载默认 settings', async () => {
  const fallbackCompare: DashboardData['compare'] = { status: 'remote_error', differences: [] };

  const loader = createDashboardLoader({
    loadSettings: async () => null,
    initializeServices: async () => {
      throw new Error('should not init');
    },
    getBookmarkCount: async () => 0,
    getBookmarkChange: async () => ({ change: 0, period: '今天' }),
    getLastSyncTime: async () => null,
    getLogs: async () => [],
    getSuggestions: async () => [],
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    hasConfiguredWebdav: () => true,
    getSyncEngine: () => null,
    buildCompare: (payload) => {
      assert.equal(payload.settings, null);
      assert.equal(payload.compareResult, undefined);
      return fallbackCompare;
    },
    updateCompare: () => {},
    buildResponse: (payload) => {
      assert.equal(payload.compare, fallbackCompare);
      assert.deepEqual(payload.settings, defaultSettings);
      return {
        ...createMockDashboardData(),
        compare: payload.compare,
        snapshot: { counts: { bookmarks: payload.bookmarkCount } },
        localChange: payload.bookmarkChange,
        syncState: { lastSyncedAt: payload.lastSync },
        logs: payload.logs,
        suggestions: payload.suggestions,
        taskResults: payload.taskResults,
        settings: payload.settings,
      };
    },
    cloneSettings: () => {
      throw new Error('should not clone');
    },
    loadDefaultSettings: async () => defaultSettings,
    onCompareError: () => {
      throw new Error('should not report compare error');
    },
    getBaseData: () => createMockDashboardData(),
  });

  const result = await loader.getDashboard();

  assert.equal(result.compare, fallbackCompare);
});

test('createDashboardLoader compare 异常时会上报并回退', async () => {
  const compareErrors: unknown[] = [];
  const fallbackCompare: DashboardData['compare'] = { status: 'remote_error', differences: [] };

  const loader = createDashboardLoader({
    loadSettings: async () => defaultSettings,
    initializeServices: async () => {},
    getBookmarkCount: async () => 1,
    getBookmarkChange: async () => ({ change: 0, period: '今天' }),
    getLastSyncTime: async () => null,
    getLogs: async () => [],
    getSuggestions: async () => [],
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    hasConfiguredWebdav: () => true,
    getSyncEngine: () => ({
      compare: async () => { throw new Error('boom'); },
      loadRemoteManifest: async () => null,
      getLocalState: async () => ({ bookmarks: [], checksum: 'local-1' }),
    }),
    buildCompare: (payload) => {
      assert.equal(payload.compareResult, undefined);
      return fallbackCompare;
    },
    updateCompare: () => {},
    buildResponse: (payload) => ({
      ...createMockDashboardData(),
      compare: payload.compare,
      snapshot: { counts: { bookmarks: payload.bookmarkCount } },
      localChange: payload.bookmarkChange,
      syncState: { lastSyncedAt: payload.lastSync },
      logs: payload.logs,
      suggestions: payload.suggestions,
      taskResults: payload.taskResults,
      settings: payload.settings,
    }),
    cloneSettings: () => defaultSettings,
    loadDefaultSettings: async () => defaultSettings,
    onCompareError: (error) => {
      compareErrors.push(error);
    },
    getBaseData: () => createMockDashboardData(),
  });

  await loader.getDashboard();

  assert.equal(compareErrors.length, 1);
  assert.match(String(compareErrors[0]), /boom/);
});

test('createDashboardLoader 每次读取时都应返回最新 reviewWorkflow，而不是初始化快照', async () => {
  const baseData = createMockDashboardData();
  let currentBaseData: DashboardData = baseData;

  const loader = createDashboardLoader({
    loadSettings: async () => defaultSettings,
    initializeServices: async () => {},
    getBookmarkCount: async () => 1,
    getBookmarkChange: async () => ({ change: 0, period: '今天' }),
    getLastSyncTime: async () => null,
    getLogs: async () => [],
    getSuggestions: async () => [],
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    hasConfiguredWebdav: () => false,
    getSyncEngine: () => null,
    buildCompare: () => ({ status: 'not_configured', differences: [] }),
    updateCompare: () => {},
    buildResponse: (payload) => ({
      ...payload.baseData,
      compare: payload.compare,
      snapshot: { counts: { bookmarks: payload.bookmarkCount } },
      localChange: payload.bookmarkChange,
      syncState: { lastSyncedAt: payload.lastSync },
      logs: payload.logs,
      suggestions: payload.suggestions,
      taskResults: payload.taskResults,
      settings: payload.settings,
    }),
    cloneSettings: () => defaultSettings,
    loadDefaultSettings: async () => defaultSettings,
    onCompareError: () => {},
    getBaseData: () => currentBaseData,
  });

  currentBaseData = {
    ...currentBaseData,
    reviewWorkflow: {
      stage: 'folder_review',
      stages: {
        folder_review: '2026-04-18T00:00:00.000Z',
        global_dedupe: null,
        suggestions_ready: null,
      },
    },
  };

  const result = await loader.getDashboard();

  assert.equal(result.reviewWorkflow.stage, 'folder_review');
  assert.equal(result.reviewWorkflow.stages.folder_review, '2026-04-18T00:00:00.000Z');
});

test('云端与本地指纹都没变时跳过整份快照下载', async () => {
  const stored: Record<string, unknown> = {};
  const globalWithChrome = globalThis as { chrome?: unknown };
  globalWithChrome.chrome = {
    storage: {
      local: {
        get: async (key: string) => ({ [key]: stored[key] }),
        set: async (value: Record<string, unknown>) => {
          Object.assign(stored, value);
        },
      },
    },
  };

  try {
    const settings = { ...defaultSettings, webdav: { ...defaultSettings.webdav, enabled: true, baseUrl: 'https://dav.example.com/', password: 'p', username: 'u' } };
    const cachedCompare: DashboardData['compare'] = { status: 'in_sync', differences: [], remoteManifest: { bookmarkCount: 3 } };
    writeCachedCompare('https://dav.example.com/', cachedCompare, { manifestChecksum: 'same', localChecksum: 'same-local' });
    await new Promise((resolve) => setTimeout(resolve, 0));

    let compareCalls = 0;
    const loader = createDashboardLoader({
      loadSettings: async () => settings,
      initializeServices: async () => {},
      getBookmarkCount: async () => 3,
      getBookmarkChange: async () => ({ change: 0, period: '今天' }),
      getLastSyncTime: async () => null,
      getLogs: async () => [],
      getSuggestions: async () => [],
      loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
      hasConfiguredWebdav: () => true,
      getSyncEngine: () => ({
        compare: async () => {
          compareCalls += 1;
          return createCompareResult('in_sync');
        },
        loadRemoteManifest: async () => ({ ...createManifest(), checksum: 'same' }),
        getLocalState: async () => ({ bookmarks: [], checksum: 'same-local' }),
      }),
      buildCompare: () => cachedCompare,
      updateCompare: () => {},
      buildResponse: (payload) => ({
        ...createMockDashboardData(),
        compare: payload.compare,
        snapshot: { counts: { bookmarks: payload.bookmarkCount } },
        settings: payload.settings,
        logs: payload.logs,
        suggestions: payload.suggestions,
        taskResults: payload.taskResults,
      }),
      cloneSettings: () => settings,
      loadDefaultSettings: async () => settings,
      onCompareError: () => {},
      getBaseData: () => createMockDashboardData(),
    });

    const dashboard = await loader.getDashboard();
    assert.equal(compareCalls, 0);
    assert.deepEqual(dashboard?.compare, cachedCompare);
  } finally {
    delete globalWithChrome.chrome;
  }
});

test('任一侧指纹变了就必须重新比对', async () => {
  const stored: Record<string, unknown> = {};
  const globalWithChrome = globalThis as { chrome?: unknown };
  globalWithChrome.chrome = {
    storage: {
      local: {
        get: async (key: string) => ({ [key]: stored[key] }),
        set: async (value: Record<string, unknown>) => {
          Object.assign(stored, value);
        },
      },
    },
  };

  try {
    const settings = { ...defaultSettings, webdav: { ...defaultSettings.webdav, enabled: true, baseUrl: 'https://dav.example.com/', password: 'p', username: 'u' } };
    writeCachedCompare('https://dav.example.com/', { status: 'in_sync', differences: [] }, { manifestChecksum: 'old', localChecksum: 'old-local' });
    await new Promise((resolve) => setTimeout(resolve, 0));

    let compareCalls = 0;
    const fresh: DashboardData['compare'] = { status: 'local_ahead', differences: [] };
    const loader = createDashboardLoader({
      loadSettings: async () => settings,
      initializeServices: async () => {},
      getBookmarkCount: async () => 3,
      getBookmarkChange: async () => ({ change: 0, period: '今天' }),
      getLastSyncTime: async () => null,
      getLogs: async () => [],
      getSuggestions: async () => [],
      loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
      hasConfiguredWebdav: () => true,
      getSyncEngine: () => ({
        compare: async () => {
          compareCalls += 1;
          return createCompareResult('local_ahead');
        },
        loadRemoteManifest: async () => ({ ...createManifest(), checksum: 'new' }),
        getLocalState: async () => ({ bookmarks: [], checksum: 'new-local' }),
      }),
      buildCompare: () => fresh,
      updateCompare: () => {},
      buildResponse: (payload) => ({
        ...createMockDashboardData(),
        compare: payload.compare,
        snapshot: { counts: { bookmarks: payload.bookmarkCount } },
        settings: payload.settings,
        logs: payload.logs,
        suggestions: payload.suggestions,
        taskResults: payload.taskResults,
      }),
      cloneSettings: () => settings,
      loadDefaultSettings: async () => settings,
      onCompareError: () => {},
      getBaseData: () => createMockDashboardData(),
    });

    const dashboard = await loader.getDashboard();
    assert.equal(compareCalls, 1);
    assert.deepEqual(dashboard?.compare, fresh);
  } finally {
    delete globalWithChrome.chrome;
  }
});

test('本地改了、云端没变：复用缓存的云端快照重新比对，不再下载整份快照', async () => {
  const settings = {
    ...defaultSettings,
    webdav: { ...defaultSettings.webdav, enabled: true, baseUrl: 'https://dav.example.com/', password: 'pw' },
  };
  const remoteBookmarks = [{ id: 'r1', title: 'A', url: 'https://a.com', type: 'bookmark', parentPath: [] as string[] }];

  const stored: Record<string, unknown> = {};
  const local = {
    get: async (key: string) => ({ [key]: stored[key] }),
    set: async (value: Record<string, unknown>) => { Object.assign(stored, value); },
  };
  const globalWithChrome = globalThis as { chrome?: unknown };
  globalWithChrome.chrome = { storage: { local } };

  try {
    writeCachedCompare('https://dav.example.com/', { status: 'in_sync', differences: [] }, {
      manifestChecksum: 'abc',
      localChecksum: 'local-1',
      remoteBookmarks: remoteBookmarks as never,
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    let capturedRemote: unknown;
    let downloaded = false;
    const builtCompare: DashboardData['compare'] = { status: 'local_ahead', differences: [] };

    const loader = createDashboardLoader({
      loadSettings: async () => settings,
      initializeServices: async () => {},
      getBookmarkCount: async () => 1,
      getBookmarkChange: async () => ({ change: 0, period: '今天' }),
      getLastSyncTime: async () => null,
      getLogs: async () => [],
      getSuggestions: async () => [],
      loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
      hasConfiguredWebdav: () => true,
      getSyncEngine: () => ({
        compare: async (opts) => {
          capturedRemote = opts?.remote;
          return { status: 'local_ahead', localCount: 1, remoteCount: 1, differences: [] } as CompareResult;
        },
        loadRemoteManifest: async () => createManifest(), // checksum 'abc'：云端没变
        getLocalState: async () => ({ bookmarks: [], checksum: 'local-2' }), // 本地变了
        loadRemoteBookmarks: async () => { downloaded = true; return []; },
      }),
      buildCompare: () => builtCompare,
      updateCompare: () => {},
      buildResponse: (payload) => ({
        ...createMockDashboardData(),
        compare: payload.compare,
        snapshot: { counts: { bookmarks: payload.bookmarkCount } },
        localChange: payload.bookmarkChange,
        syncState: { lastSyncedAt: payload.lastSync },
        logs: payload.logs,
        suggestions: payload.suggestions,
        taskResults: payload.taskResults,
        settings: payload.settings,
      }),
      cloneSettings: () => settings,
      loadDefaultSettings: async () => defaultSettings,
      onCompareError: () => { throw new Error('不应走异常分支'); },
      getBaseData: () => createMockDashboardData(),
    });

    await loader.getDashboard();

    assert.equal(downloaded, false, '云端没变时不应再下载整份快照');
    assert.deepEqual(capturedRemote, remoteBookmarks, '应把缓存的云端快照传给 compare 复用');
  } finally {
    delete globalWithChrome.chrome;
  }
});
