import test from 'node:test';
import assert from 'node:assert/strict';

import { createDashboardLoader } from '../dashboard-loader';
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
    backups: [{ id: 'b1', createdAt: '2026-04-11T00:00:00.000Z', size: 1 }],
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
    loadBackups: async () => [{ id: 'b1', createdAt: '2026-04-11T00:00:00.000Z', reason: 'manual', snapshot: { counts: { bookmarks: 1 } } }],
    getLastSyncTime: async () => 'sync-time',
    getLogs: async () => [{ id: 'log-1', at: '2026-04-11T00:00:00.000Z', message: 'log', level: 'info' }],
    getSuggestions: async () => [],
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    hasConfiguredWebdav: (value) => value === settings,
    getSyncEngine: () => ({ compare: async () => compareResult }),
    getManifestManager: () => ({ loadManifest: async () => remoteManifest }),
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
      assert.deepEqual(payload.backups, [{ id: 'b1', createdAt: '2026-04-11T00:00:00.000Z', reason: 'manual', snapshot: { counts: { bookmarks: 1 } } }]);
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
    loadBackups: async () => [],
    getLastSyncTime: async () => null,
    getLogs: async () => [],
    getSuggestions: async () => [],
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    hasConfiguredWebdav: () => true,
    getSyncEngine: () => null,
    getManifestManager: () => ({ loadManifest: async () => createManifest() }),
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
        backups: payload.backups,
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
    loadBackups: async () => [],
    getLastSyncTime: async () => null,
    getLogs: async () => [],
    getSuggestions: async () => [],
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    hasConfiguredWebdav: () => true,
    getSyncEngine: () => ({ compare: async () => { throw new Error('boom'); } }),
    getManifestManager: () => null,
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
      backups: payload.backups,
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

test('createDashboardLoader 远端 manifest 读取失败时不触发 compare 错误并回退 remoteManifest 为 null', async () => {
  const compareErrors: unknown[] = [];
  const compareResult = createCompareResult('remote_ahead');
  const builtCompare: DashboardData['compare'] = {
    status: 'remote_ahead',
    differences: [],
  };

  const loader = createDashboardLoader({
    loadSettings: async () => defaultSettings,
    initializeServices: async () => {},
    getBookmarkCount: async () => 1,
    getBookmarkChange: async () => ({ change: 0, period: '今天' }),
    loadBackups: async () => [],
    getLastSyncTime: async () => null,
    getLogs: async () => [],
    getSuggestions: async () => [],
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    hasConfiguredWebdav: () => true,
    getSyncEngine: () => ({ compare: async () => compareResult }),
    getManifestManager: () => ({
      loadManifest: async () => {
        throw new Error('manifest boom');
      },
    }),
    buildCompare: (payload) => {
      assert.equal(payload.compareResult?.status, 'remote_ahead');
      assert.equal(payload.remoteManifest, null);
      return builtCompare;
    },
    updateCompare: () => {},
    buildResponse: (payload) => ({
      ...createMockDashboardData(),
      compare: payload.compare,
      snapshot: { counts: { bookmarks: payload.bookmarkCount } },
      localChange: payload.bookmarkChange,
      syncState: { lastSyncedAt: payload.lastSync },
      backups: payload.backups,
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

  const result = await loader.getDashboard();

  assert.equal(result.compare, builtCompare);
  assert.equal(compareErrors.length, 0);
});

test('createDashboardLoader 每次读取时都应返回最新 reviewWorkflow，而不是初始化快照', async () => {
  const baseData = createMockDashboardData();
  let currentBaseData: DashboardData = baseData;

  const loader = createDashboardLoader({
    loadSettings: async () => defaultSettings,
    initializeServices: async () => {},
    getBookmarkCount: async () => 1,
    getBookmarkChange: async () => ({ change: 0, period: '今天' }),
    loadBackups: async () => [],
    getLastSyncTime: async () => null,
    getLogs: async () => [],
    getSuggestions: async () => [],
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    hasConfiguredWebdav: () => false,
    getSyncEngine: () => null,
    getManifestManager: () => null,
    buildCompare: () => ({ status: 'not_configured', differences: [] }),
    updateCompare: () => {},
    buildResponse: (payload) => ({
      ...payload.baseData,
      compare: payload.compare,
      snapshot: { counts: { bookmarks: payload.bookmarkCount } },
      localChange: payload.bookmarkChange,
      syncState: { lastSyncedAt: payload.lastSync },
      backups: payload.backups,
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
