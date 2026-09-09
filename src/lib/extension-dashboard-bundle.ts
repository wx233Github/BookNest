import { createDashboardRuntimeActions } from '@/lib/dashboard-runtime-actions';
import { buildDashboardCompare, buildDashboardResponse, hasConfiguredWebdav } from '@/lib/dashboard-payload';
import { createDashboardLoader } from '@/lib/dashboard-loader';
import { applyPlatformSettingsDefaults, normalizeSettingsForPlatform } from '@/lib/platform-settings';
import { createServiceRuntime } from '@/lib/service-runtime';
import { defaultSettings } from '@/lib/dashboard-defaults';
import type { DashboardData, SettingsData } from '@/lib/dashboard-types';
import type { StorageAdapter } from '@/core/adapters/storage';
import type { BookmarkAdapter } from '@/core/adapters/bookmark';
import type { NetworkAdapter } from '@/core/adapters/network';
import type { ConflictResolver, BackupManager, SyncEngine } from '@/core/services';
import type { ManifestManager } from '@/core/webdav';
import type { TaskResultsState } from '@/core/types/task-results';

export const createExtensionDashboardBundle = (deps: {
  storageAdapter: StorageAdapter;
  bookmarkAdapter: BookmarkAdapter;
  networkAdapter: NetworkAdapter;
  conflictResolver: ConflictResolver;
  getDashboard: () => DashboardData;
  setDashboard: (dashboard: DashboardData) => void;
  loadTaskResults: () => Promise<TaskResultsState>;
  createServiceRuntime?: typeof createServiceRuntime;
}) => {
  let syncEngine: SyncEngine | null = null;
  let backupManager: BackupManager | null = null;
  let manifestManager: ManifestManager | null = null;
  let lastBookmarkCount: number | null = null;
  const updateDashboard = (updater: (dashboard: DashboardData) => DashboardData) => {
    deps.setDashboard(updater(deps.getDashboard()));
  };

  const buildServiceRuntime = deps.createServiceRuntime ?? createServiceRuntime;
  const serviceRuntime = buildServiceRuntime({
    storageAdapter: deps.storageAdapter,
    bookmarkAdapter: deps.bookmarkAdapter,
    networkAdapter: deps.networkAdapter,
    conflictResolver: deps.conflictResolver,
    onInitializeError: (error) => {
      console.error('[Extension] Failed to initialize services:', error);
    },
  });

  const initializeServices = async (settings: SettingsData) => {
    await serviceRuntime.initialize(settings);
    const state = serviceRuntime.getState();
    syncEngine = state.syncEngine;
    backupManager = state.backupManager;
    manifestManager = state.manifestManager;
  };

  const dashboardRuntimeActions = createDashboardRuntimeActions({
    getTree: () => deps.bookmarkAdapter.getTree(),
    getFallbackBookmarkCount: () => deps.getDashboard().snapshot.counts.bookmarks,
    getLastSyncTime: () => deps.storageAdapter.getLastSyncTime(),
    getPreviousCount: () => lastBookmarkCount,
    setPreviousCount: (count) => {
      lastBookmarkCount = count;
    },
    getBackupManager: () => backupManager,
    onBookmarkCountError: (error) => {
      console.warn('[Extension] 获取书签数量失败:', error);
    },
    onBookmarkChangeError: (error) => {
      console.warn('[Extension] 获取书签变更失败:', error);
    },
    onLoadBackupsError: (error) => {
      console.warn('[Extension] 加载备份列表失败:', error);
    },
  });

  const dashboardLoader = createDashboardLoader({
    loadSettings: async () => normalizeSettingsForPlatform(await deps.storageAdapter.getSettings()),
    initializeServices,
    getBookmarkCount: () => dashboardRuntimeActions.getBookmarkCount(),
    getBookmarkChange: () => dashboardRuntimeActions.getBookmarkChange(),
    loadBackups: () => dashboardRuntimeActions.loadBackupsList(),
    getLastSyncTime: () => deps.storageAdapter.getLastSyncTime(),
    getLogs: () => deps.storageAdapter.getLogs(),
    getSuggestions: () => deps.storageAdapter.getSuggestions(),
    loadTaskResults: deps.loadTaskResults,
    hasConfiguredWebdav,
    getSyncEngine: () => syncEngine,
    getManifestManager: () => manifestManager,
    buildCompare: buildDashboardCompare,
    updateCompare: (compare) => {
      updateDashboard((dashboard) => ({
        ...dashboard,
        compare,
      }));
    },
    buildResponse: buildDashboardResponse,
    loadDefaultSettings: () => applyPlatformSettingsDefaults(defaultSettings),
    onCompareError: (error) => {
      console.warn('[Extension] 比较远程状态失败:', error);
    },
    getBaseData: deps.getDashboard,
  });

  return {
    initializeServices,
    dashboardRuntimeActions,
    dashboardLoader,
    getSyncEngine: () => syncEngine,
    getBackupManager: () => backupManager,
  };
};
