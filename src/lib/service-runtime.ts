import { BackupManager, ConflictResolver, SyncEngine } from '@/core/services';
import { ManifestManager, WebDAVClient } from '@/core/webdav';
import type { NetworkAdapter } from '@/core/adapters/network';
import type { BookmarkAdapter } from '@/core/adapters/bookmark';
import type { StorageAdapter } from '@/core/adapters/storage';
import type { SettingsData } from '@/lib/dashboard-types';
import type { WebDAVConfig } from '@/core/webdav/client';
import type { WebDAVEncryptionConfig } from '@/core/webdav/document-store';

export const hasValidWebdavServiceConfig = (settings: SettingsData) => {
  if (!settings.webdav?.enabled) {
    return false;
  }

  if (!settings.webdav.baseUrl?.trim() || !settings.webdav.password?.trim()) {
    return false;
  }

  if (settings.webdav.authType === 'basic' && !settings.webdav.username?.trim()) {
    return false;
  }

  return true;
};

export const getServiceConfigKey = (settings: SettingsData) =>
  JSON.stringify({
    enabled: settings.webdav.enabled,
    baseUrl: settings.webdav.baseUrl.trim(),
    username: settings.webdav.username.trim(),
    password: settings.webdav.password,
    authType: settings.webdav.authType,
    snapshotRetention: settings.webdav.snapshotRetention,
    encryptionEnabled: settings.webdav.encryptionEnabled === true,
    encryptionPassword: settings.webdav.encryptionPassword ?? '',
  });

export const buildWebdavConfig = (settings: SettingsData): WebDAVConfig => ({
  baseUrl: settings.webdav.baseUrl.trim(),
  username: settings.webdav.username.trim(),
  password: settings.webdav.password,
  authType: settings.webdav.authType,
});

export const createServiceRuntime = (deps: {
  storageAdapter: StorageAdapter;
  bookmarkAdapter: BookmarkAdapter;
  networkAdapter: NetworkAdapter;
  conflictResolver: ConflictResolver;
  createWebdavClient?: (config: WebDAVConfig, networkAdapter: NetworkAdapter) => WebDAVClient;
  createManifestManager?: (client: WebDAVClient, encryption: WebDAVEncryptionConfig) => ManifestManager;
  createSyncEngine?: (
    storageAdapter: StorageAdapter,
    bookmarkAdapter: BookmarkAdapter,
    manifestManager: ManifestManager,
    conflictResolver: ConflictResolver
  ) => SyncEngine;
  createBackupManager?: (
    storageAdapter: StorageAdapter,
    bookmarkAdapter: BookmarkAdapter,
    manifestManager: ManifestManager
  ) => BackupManager;
  onInitializeError?: (error: unknown) => void;
}) => {
  const createWebdavClient = deps.createWebdavClient ?? ((config, networkAdapter) => new WebDAVClient(config, networkAdapter));
  const createManifestManager = deps.createManifestManager ?? ((client, encryption) => new ManifestManager(client, encryption));
  const createSyncEngine = deps.createSyncEngine ?? ((storageAdapter, bookmarkAdapter, manifestManager, conflictResolver) =>
    new SyncEngine(storageAdapter, bookmarkAdapter, manifestManager, conflictResolver));
  const createBackupManager = deps.createBackupManager ?? ((storageAdapter, bookmarkAdapter, manifestManager) =>
    new BackupManager(storageAdapter, bookmarkAdapter, manifestManager));

  let servicesInitialized = false;
  let activeServiceConfigKey: string | null = null;
  let syncEngine: SyncEngine | null = null;
  let backupManager: BackupManager | null = null;
  let webdavClient: WebDAVClient | null = null;
  let manifestManager: ManifestManager | null = null;

  const reset = () => {
    servicesInitialized = false;
    activeServiceConfigKey = null;
    syncEngine = null;
    backupManager = null;
    webdavClient = null;
    manifestManager = null;
  };

  return {
    reset,
    getState: () => ({
      servicesInitialized,
      activeServiceConfigKey,
      syncEngine,
      backupManager,
      webdavClient,
      manifestManager,
    }),
    initialize: async (settings: SettingsData) => {
      if (!hasValidWebdavServiceConfig(settings)) {
        reset();
        return;
      }

      const nextConfigKey = getServiceConfigKey(settings);
      if (
        servicesInitialized
        && activeServiceConfigKey === nextConfigKey
        && syncEngine
        && backupManager
        && webdavClient
        && manifestManager
      ) {
        return;
      }

      reset();

      try {
        const webdavConfig = buildWebdavConfig(settings);
        const nextWebdavClient = createWebdavClient(webdavConfig, deps.networkAdapter);
        const nextManifestManager = createManifestManager(nextWebdavClient, {
          enabled: settings.webdav.encryptionEnabled === true,
          password: settings.webdav.encryptionPassword ?? '',
        });
        const nextSyncEngine = createSyncEngine(deps.storageAdapter, deps.bookmarkAdapter, nextManifestManager, deps.conflictResolver);
        const nextBackupManager = createBackupManager(
          deps.storageAdapter,
          deps.bookmarkAdapter,
          nextManifestManager
        );

        await nextSyncEngine.initialize();
        await nextBackupManager.initialize();

        webdavClient = nextWebdavClient;
        manifestManager = nextManifestManager;
        syncEngine = nextSyncEngine;
        backupManager = nextBackupManager;
        servicesInitialized = true;
        activeServiceConfigKey = nextConfigKey;
      } catch (error) {
        reset();
        deps.onInitializeError?.(error);
        throw error;
      }
    },
  };
};
