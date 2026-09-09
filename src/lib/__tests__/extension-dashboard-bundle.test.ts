import test from 'node:test';
import assert from 'node:assert/strict';

import { createMockDashboardData } from '../dashboard-defaults';
import { createExtensionDashboardBundle } from '../extension-dashboard-bundle';
import type { SettingsData } from '../dashboard-types';
import type { StorageAdapter } from '@/core/adapters/storage';
import type { BookmarkAdapter } from '@/core/adapters/bookmark';
import type { NetworkAdapter } from '@/core/adapters/network';
import { ConflictResolver } from '@/core/services';
import type { TaskResultsState } from '@/core/types/task-results';

const createTaskResultsState = (): TaskResultsState => ({
  brokenLinks: null,
  duplicateBookmarks: null,
});

test('createExtensionDashboardBundle 会初始化服务并生成 dashboard loader', async () => {
  let dashboard = createMockDashboardData();
  let compareLoaded = false;
  let localBookmarks: Record<string, unknown> | null = null;
  const storageAdapter: StorageAdapter = {
    getSettings: async () => dashboard.settings,
    setSettings: async () => {},
    getBackupConfig: async () => ({
      retention: 10,
      fullSyncInterval: 24,
      backupOnSync: false,
    }),
    setBackupConfig: async () => {},
    getLastSyncTime: async () => '2026-04-11T00:00:00.000Z',
    setLastSyncTime: async () => {},
    getLastBackupTime: async () => null,
    setLastBackupTime: async () => {},
    getLocalBookmarks: async () => localBookmarks,
    setLocalBookmarks: async (bookmarks) => {
      localBookmarks = bookmarks;
    },
    getDeviceId: async () => 'device-1',
    getLogs: async () => [],
    setLogs: async () => {},
    clearLogs: async () => {},
    getSuggestions: async () => [],
    setSuggestions: async () => {},
    clearSuggestions: async () => {},
    getAutoOrganizeSuggestions: async () => [],
    setAutoOrganizeSuggestions: async () => {},
    getAutoOrganizeRecentFolder: async () => null,
    setAutoOrganizeRecentFolder: async () => {},
    getTaskResults: async () => createTaskResultsState(),
    setTaskResults: async () => {},
    clearTaskResults: async () => {},
    clear: async () => {},
  };
  const bookmarkAdapter: BookmarkAdapter = {
    getTree: async () => [],
    getBookmarks: async () => [],
    createBookmark: async () => ({ id: 'created', title: 'Created' }),
    updateBookmark: async () => ({ id: 'updated', title: 'Updated' }),
    deleteBookmark: async () => {},
    moveBookmark: async () => ({ id: 'moved', title: 'Moved' }),
    searchBookmarks: async () => [],
  };
  const networkAdapter: NetworkAdapter = {
    fetch: async (url, options) => fetch(url, options),
    get: async () => new Response(),
    post: async () => new Response(),
    put: async () => new Response(),
    delete: async () => new Response(),
    head: async () => ({}),
  };

  const bundle = createExtensionDashboardBundle({
    storageAdapter,
    bookmarkAdapter,
    networkAdapter,
    conflictResolver: new ConflictResolver(),
    getDashboard: () => dashboard,
    setDashboard: (next) => {
      dashboard = next;
      compareLoaded = true;
    },
    loadTaskResults: async () => dashboard.taskResults,
  });

  await bundle.initializeServices(dashboard.settings);
  const result = await bundle.dashboardLoader.getDashboard();

  assert.equal(typeof bundle.getSyncEngine, 'function');
  assert.equal(typeof bundle.getBackupManager, 'function');
  assert.equal(result.settings.ai.provider, dashboard.settings.ai.provider);
  assert.equal(compareLoaded, true);
});

test('createExtensionDashboardBundle 在服务初始化失败后会回退为空依赖并继续返回 dashboard', async () => {
  let dashboard = createMockDashboardData();
  const initializeCalls: SettingsData[] = [];
  const reportedErrors: unknown[] = [];

  const bundle = createExtensionDashboardBundle({
    storageAdapter: {
      getSettings: async () => ({
        ...dashboard.settings,
        webdav: {
          ...dashboard.settings.webdav,
          enabled: true,
          baseUrl: 'https://dav.example.com',
          username: 'user',
          password: 'pass',
        },
      }),
      setSettings: async () => {},
      getBackupConfig: async () => ({
        retention: 10,
        fullSyncInterval: 24,
        backupOnSync: false,
      }),
      setBackupConfig: async () => {},
      getLastSyncTime: async () => null,
      setLastSyncTime: async () => {},
      getLastBackupTime: async () => null,
      setLastBackupTime: async () => {},
      getLocalBookmarks: async () => null,
      setLocalBookmarks: async () => {},
      getDeviceId: async () => 'device-1',
      getLogs: async () => [],
      setLogs: async () => {},
      clearLogs: async () => {},
      getSuggestions: async () => [],
      setSuggestions: async () => {},
      clearSuggestions: async () => {},
      getAutoOrganizeSuggestions: async () => [],
      setAutoOrganizeSuggestions: async () => {},
      getAutoOrganizeRecentFolder: async () => null,
      setAutoOrganizeRecentFolder: async () => {},
      getTaskResults: async () => createTaskResultsState(),
      setTaskResults: async () => {},
      clearTaskResults: async () => {},
      clear: async () => {},
    },
    bookmarkAdapter: {
      getTree: async () => [],
      getBookmarks: async () => [],
      createBookmark: async () => ({ id: 'created', title: 'Created' }),
      updateBookmark: async () => ({ id: 'updated', title: 'Updated' }),
      deleteBookmark: async () => {},
      moveBookmark: async () => ({ id: 'moved', title: 'Moved' }),
      searchBookmarks: async () => [],
    },
    networkAdapter: {
      fetch: async (url, options) => fetch(url, options),
      get: async () => new Response(),
      post: async () => new Response(),
      put: async () => new Response(),
      delete: async () => new Response(),
      head: async () => ({}),
    },
    conflictResolver: new ConflictResolver(),
    getDashboard: () => dashboard,
    setDashboard: (next) => {
      dashboard = next;
    },
    loadTaskResults: async () => dashboard.taskResults,
    createServiceRuntime: ({ onInitializeError }) => ({
      reset: () => undefined,
      getState: () => ({
        servicesInitialized: false,
        activeServiceConfigKey: null,
        syncEngine: null,
        backupManager: null,
        webdavClient: null,
        manifestManager: null,
      }),
      initialize: async (settings) => {
        initializeCalls.push(settings);
        const error = new Error('runtime-init-failed');
        reportedErrors.push(error);
        onInitializeError?.(error);
      },
    }),
  });

  const result = await bundle.dashboardLoader.getDashboard();

  assert.equal(initializeCalls.length, 1);
  assert.equal(bundle.getSyncEngine(), null);
  assert.equal(bundle.getBackupManager(), null);
  assert.equal(result.compare.status, 'remote_error');
  assert.equal(reportedErrors.length, 1);
  assert.equal((reportedErrors[0] as Error).message, 'runtime-init-failed');
});
