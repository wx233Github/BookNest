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
        deletedLocally: item.deletedLocally,
        ...(item.side === undefined ? {} : { side: item.side }),
        bookmark: {
          id: item.bookmark.id,
          title: item.bookmark.title,
          type: item.bookmark.type,
          url: item.bookmark.url,
        },
      })),
      localCount: compareResult.localCount,
      remoteCount: compareResult.remoteCount,
      ...(compareResult.localBookmarkCount === undefined ? {} : { localBookmarkCount: compareResult.localBookmarkCount }),
      ...(compareResult.remoteBookmarkCount === undefined ? {} : { remoteBookmarkCount: compareResult.remoteBookmarkCount }),
      ...(compareResult.status === 'remote_missing'
        ? {}
        : {
            remoteManifest: {
              // 与本地「书签数」同口径：只统计纯书签，不含文件夹
              bookmarkCount: compareResult.remoteBookmarkCount ?? compareResult.remoteCount,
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
  logs,
  suggestions,
  reviewWorkflow: {
    stage: baseData.reviewWorkflow.stage,
    stages: { ...baseData.reviewWorkflow.stages },
  },
  taskResults,
  settings,
});
