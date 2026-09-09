import test from 'node:test';
import assert from 'node:assert/strict';

import { buildWebdavConfig, createServiceRuntime, getServiceConfigKey, hasValidWebdavServiceConfig } from '../service-runtime';
import { defaultSettings } from '../dashboard-defaults';
import type { SettingsData } from '../dashboard-types';
import type { StorageAdapter } from '@/core/adapters/storage';
import type { BookmarkAdapter } from '@/core/adapters/bookmark';
import type { NetworkAdapter } from '@/core/adapters/network';
import { ConflictResolver, BackupManager, SyncEngine } from '@/core/services';
import { ManifestManager, WebDAVClient } from '@/core/webdav';

const createSettings = (enabled: boolean): SettingsData => ({
  ...defaultSettings,
  webdav: {
    ...defaultSettings.webdav,
    enabled,
    baseUrl: enabled ? 'https://dav.example.com' : '',
    username: enabled ? 'user' : '',
    password: enabled ? 'pass' : '',
    authType: 'basic',
    snapshotRetention: 7,
  },
});

const storageAdapter = {} as StorageAdapter;
const bookmarkAdapter = {} as BookmarkAdapter;
const networkAdapter = {} as NetworkAdapter;
const conflictResolver = new ConflictResolver();

test('hasValidWebdavServiceConfig / getServiceConfigKey / buildWebdavConfig 行为正确', () => {
  const settings: SettingsData = {
    ...createSettings(true),
    webdav: {
      ...createSettings(true).webdav,
      baseUrl: ' https://dav.example.com ',
      username: ' user ',
    },
  };

  assert.equal(hasValidWebdavServiceConfig(settings), true);
  assert.match(getServiceConfigKey(settings), /dav\.example\.com/);
  assert.deepEqual(buildWebdavConfig(settings), {
    baseUrl: 'https://dav.example.com',
    username: 'user',
    password: 'pass',
    authType: 'basic',
  });
});

test('加密设置变更时 service runtime 使用新的配置', () => {
  const disabled = createSettings(true);
  const enabled = {
    ...createSettings(true),
    webdav: {
      ...createSettings(true).webdav,
      encryptionEnabled: true,
      encryptionPassword: 'secret',
    },
  };

  assert.notEqual(getServiceConfigKey(disabled), getServiceConfigKey(enabled));
});

test('createServiceRuntime 配置无效时会 reset', async () => {
  const runtime = createServiceRuntime({
    storageAdapter,
    bookmarkAdapter,
    networkAdapter,
    conflictResolver,
  });

  await runtime.initialize(createSettings(false));
  const state = runtime.getState();
  assert.equal(state.servicesInitialized, false);
  assert.equal(state.syncEngine, null);
});

test('createServiceRuntime 成功初始化后复用相同配置', async () => {
  let syncInitCount = 0;
  let backupInitCount = 0;
  const runtime = createServiceRuntime({
    storageAdapter,
    bookmarkAdapter,
    networkAdapter,
    conflictResolver,
    createWebdavClient: () => ({ kind: 'webdav' } as unknown as WebDAVClient),
    createManifestManager: () => ({ kind: 'manifest' } as unknown as ManifestManager),
    createSyncEngine: () => ({
      initialize: async () => {
        syncInitCount += 1;
      },
    } as unknown as SyncEngine),
    createBackupManager: () => ({
      initialize: async () => {
        backupInitCount += 1;
      },
    } as unknown as BackupManager),
  });

  const settings = createSettings(true);

  await runtime.initialize(settings);
  await runtime.initialize(settings);

  const state = runtime.getState();
  assert.equal(state.servicesInitialized, true);
  assert.equal(syncInitCount, 1);
  assert.equal(backupInitCount, 1);
});

test('createServiceRuntime 初始化失败时会 reset 并上报错误', async () => {
  const errors: unknown[] = [];
  const runtime = createServiceRuntime({
    storageAdapter,
    bookmarkAdapter,
    networkAdapter,
    conflictResolver,
    createWebdavClient: () => ({ kind: 'webdav' } as unknown as WebDAVClient),
    createManifestManager: () => ({ kind: 'manifest' } as unknown as ManifestManager),
    createSyncEngine: () => ({
      initialize: async () => {
        throw new Error('boom');
      },
    } as unknown as SyncEngine),
    createBackupManager: () => ({
      initialize: async () => {},
    } as unknown as BackupManager),
    onInitializeError: (error) => {
      errors.push(error);
    },
  });

  await assert.rejects(() => runtime.initialize(createSettings(true)), /boom/);

  const state = runtime.getState();
  assert.equal(state.servicesInitialized, false);
  assert.equal(state.syncEngine, null);
  assert.equal(errors.length, 1);
});
