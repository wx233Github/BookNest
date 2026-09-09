import { cloneSettings } from '@/lib/platform-settings';
import { buildDashboardCompare } from '@/lib/dashboard-payload';
import type { DashboardData, SettingsData } from '@/lib/dashboard-types';
import type { CompareResult, SyncManifest } from '@/core/types/sync';

type ComparePayload = Parameters<typeof buildDashboardCompare>[0];
type CompareEngine = { compare: () => Promise<CompareResult> };
type ManifestReader = { loadManifest: () => Promise<SyncManifest | null> };

export const createDashboardLoader = (deps: {
  loadSettings: () => Promise<SettingsData | null>;
  initializeServices: (settings: SettingsData) => Promise<void>;
  getBookmarkCount: () => Promise<number>;
  getBookmarkChange: () => Promise<{ change: number; period: string }>;
  loadBackups: () => Promise<DashboardData['backups']>;
  getLastSyncTime: () => Promise<string | null>;
  getLogs: () => Promise<DashboardData['logs']>;
  getSuggestions: () => Promise<DashboardData['suggestions']>;
  loadTaskResults: () => Promise<DashboardData['taskResults']>;
  hasConfiguredWebdav: (settings: SettingsData | null) => boolean;
  getSyncEngine: () => CompareEngine | null;
  getManifestManager: () => ManifestReader | null;
  buildCompare: (payload: ComparePayload) => DashboardData['compare'];
  updateCompare: (compare: DashboardData['compare']) => void;
  buildResponse: (payload: {
    baseData: DashboardData;
    compare: DashboardData['compare'];
    bookmarkCount: number;
    bookmarkChange: { change: number; period: string };
    lastSync: string | null;
    backups: DashboardData['backups'];
    logs: DashboardData['logs'];
    suggestions: DashboardData['suggestions'];
    taskResults: DashboardData['taskResults'];
    settings: SettingsData;
  }) => DashboardData;
  cloneSettings?: typeof cloneSettings;
  loadDefaultSettings: () => Promise<SettingsData>;
  onCompareError: (error: unknown) => void;
  getBaseData: () => DashboardData;
}) => {
  const clone = deps.cloneSettings ?? cloneSettings;

  const loadCompare = async (settings: SettingsData | null) => {
    const syncEngine = deps.getSyncEngine();
    if (!(syncEngine && deps.hasConfiguredWebdav(settings))) {
      return deps.buildCompare({ settings });
    }

    try {
      const compare = await syncEngine.compare();
      const compareStatus = compare.status;
      const remoteManifest = compareStatus === 'remote_missing'
        ? null
        : await deps.getManifestManager()?.loadManifest().catch(() => null);

      return deps.buildCompare({
        settings,
        compareResult: compare,
        remoteManifest: remoteManifest ?? null,
      });
    } catch (error) {
      deps.onCompareError(error);
      return deps.buildCompare({ settings });
    }
  };

  return {
    getDashboard: async () => {
      const settings = await deps.loadSettings();
      if (settings) {
        await deps.initializeServices(settings);
      }

      const [
        bookmarkCount,
        bookmarkChange,
        backups,
        lastSync,
        logs,
        suggestions,
        taskResults,
        compare,
      ] = await Promise.all([
        deps.getBookmarkCount(),
        deps.getBookmarkChange(),
        deps.loadBackups(),
        deps.getLastSyncTime(),
        deps.getLogs(),
        deps.getSuggestions(),
        deps.loadTaskResults(),
        loadCompare(settings),
      ]);

      deps.updateCompare(compare);

      return deps.buildResponse({
        baseData: deps.getBaseData(),
        compare,
        bookmarkCount,
        bookmarkChange,
        lastSync,
        backups,
        logs,
        suggestions,
        taskResults,
        settings: settings ? clone(settings) : await deps.loadDefaultSettings(),
      });
    },
  };
};
