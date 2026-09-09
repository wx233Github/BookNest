import { mapBackupListToDashboard } from '@/lib/backup-payload';
import { getBookmarkChangeWithFallback, getBookmarkCountWithFallback } from '@/lib/dashboard-runtime-metrics';
import type { BookmarkTreeNodeLike } from '@/lib/dashboard-metrics';

export const createDashboardRuntimeActions = (deps: {
  getTree: () => Promise<BookmarkTreeNodeLike[]>;
  getFallbackBookmarkCount: () => number;
  getLastSyncTime: () => Promise<string | null>;
  getPreviousCount: () => number | null;
  setPreviousCount: (count: number | null) => void;
  getBackupManager: () => { listBackups: () => Promise<{ filename: string; createdAt: string; size?: number; permanent?: boolean }[]> } | null;
  onBookmarkCountError: (error: unknown) => void;
  onBookmarkChangeError: (error: unknown) => void;
  onLoadBackupsError: (error: unknown) => void;
}) => ({
  getBookmarkCount: async (): Promise<number> => {
    return getBookmarkCountWithFallback({
      getTree: deps.getTree,
      fallbackCount: deps.getFallbackBookmarkCount(),
      onError: deps.onBookmarkCountError,
    });
  },
  getBookmarkChange: async (): Promise<{ change: number; period: string }> => {
    const result = await getBookmarkChangeWithFallback({
      getCurrentCount: async () => {
        return getBookmarkCountWithFallback({
          getTree: deps.getTree,
          fallbackCount: deps.getFallbackBookmarkCount(),
          onError: deps.onBookmarkCountError,
        });
      },
      getLastSyncTime: deps.getLastSyncTime,
      previousCount: deps.getPreviousCount(),
      onError: deps.onBookmarkChangeError,
    });

    deps.setPreviousCount(result.nextPreviousCount);
    return {
      change: result.change,
      period: result.period,
    };
  },
  loadBackupsList: async () => {
    const backupManager = deps.getBackupManager();
    if (!backupManager) {
      return [];
    }

    try {
      const backups = await backupManager.listBackups();
      return mapBackupListToDashboard(backups);
    } catch (error) {
      deps.onLoadBackupsError(error);
      return [];
    }
  },
});
