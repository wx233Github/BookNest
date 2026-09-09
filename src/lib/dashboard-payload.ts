import type { SyncManifest, CompareResult } from '@/core/types/sync';
import type { DashboardData, SettingsData } from '@/lib/dashboard-types';

export const hasConfiguredWebdav = (settings: SettingsData | null | undefined) =>
  Boolean(
    settings?.webdav?.enabled
    && settings.webdav.baseUrl
    && settings.webdav.password
    && (settings.webdav.authType === 'bearer' || settings.webdav.username)
  );

export const buildDashboardCompare = ({
  settings,
  compareResult,
  remoteManifest,
}: {
  settings: SettingsData | null | undefined;
  compareResult?: CompareResult | null;
  remoteManifest?: SyncManifest | null;
}): DashboardData['compare'] => {
  if (compareResult) {
    return {
      status: compareResult.status,
      differences: compareResult.differences.map((item) => ({
        type: item.type,
        summary: item.summary,
        bookmark: {
          id: item.bookmark.id,
          title: item.bookmark.title,
          type: item.bookmark.type,
        },
      })),
      ...(compareResult.status === 'remote_missing'
        ? {}
        : {
            remoteManifest: {
              bookmarkCount: compareResult.remoteCount,
              schemaVersion: remoteManifest?.schemaVersion,
            },
          }),
    };
  }

  return {
    status: settings?.webdav?.enabled
      ? (hasConfiguredWebdav(settings) ? 'remote_error' : 'not_configured')
      : 'not_configured',
    differences: [],
  };
};

export const buildDashboardResponse = ({
  baseData,
  compare,
  bookmarkCount,
  bookmarkChange,
  lastSync,
  backups,
  logs,
  suggestions,
  taskResults,
  settings,
}: {
  baseData: DashboardData;
  compare: DashboardData['compare'];
  bookmarkCount: number;
  bookmarkChange: DashboardData['localChange'];
  lastSync: string | null;
  backups: DashboardData['backups'];
  logs: DashboardData['logs'];
  suggestions: DashboardData['suggestions'];
  taskResults: DashboardData['taskResults'];
  settings: SettingsData;
}): DashboardData => ({
  ...baseData,
  compare,
  snapshot: { counts: { bookmarks: bookmarkCount } },
  localChange: bookmarkChange,
  syncState: { lastSyncedAt: lastSync },
  backups,
  logs,
  suggestions,
  reviewWorkflow: {
    stage: baseData.reviewWorkflow.stage,
    stages: { ...baseData.reviewWorkflow.stages },
  },
  taskResults,
  settings,
});
