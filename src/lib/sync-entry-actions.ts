import { getSyncActionUnavailableMessage, resolveSyncActionFailureMessage, resolveSyncActionSuccess } from '@/lib/sync-actions';
import type { DashboardData } from '@/lib/dashboard-types';
import type { SyncProgress } from '@/core/types/sync';

type SyncActionKind = 'push' | 'pull' | 'merge';

export const createSyncEntryActions = (deps: {
  isReady: () => boolean;
  runPush: () => Promise<void>;
  runPull: (onProgress?: (progress: SyncProgress) => void) => Promise<void>;
  runMerge: () => Promise<{ conflictsCount: number }>;
  beforeSync?: () => Promise<void>;
  setCompareStatus: (status: DashboardData['compare']['status']) => void;
  setLastSyncedAt: (value: string) => void;
  setSyncProgress: (progress: SyncProgress | undefined) => void;
  pushLog: (message: string, level?: DashboardData['logs'][number]['level']) => Promise<void>;
  now?: () => string;
}) => {
  const getNow = deps.now ?? (() => new Date().toISOString());

  const ensureReady = async (action: SyncActionKind) => {
    if (deps.isReady()) {
      return;
    }
    const message = getSyncActionUnavailableMessage(action);
    await deps.pushLog(message, 'error');
    throw new Error(message);
  };

  const finishSuccess = async (action: SyncActionKind, options?: { conflictsCount?: number }) => {
    const outcome = resolveSyncActionSuccess(action, options);
    deps.setCompareStatus(outcome.compareStatus);
    deps.setLastSyncedAt(getNow());
    deps.setSyncProgress(undefined);
    try {
      await deps.pushLog(outcome.logMessage, outcome.logLevel);
    } catch {
      return;
    }
  };

  const handleFailure = async (action: SyncActionKind, error: unknown) => {
    deps.setSyncProgress(undefined);
    const message = resolveSyncActionFailureMessage(action, error);
    await deps.pushLog(message, 'error');
    throw error;
  };

  return {
    syncPush: async () => {
      await ensureReady('push');
      try {
        await deps.beforeSync?.();
        await deps.runPush();
        await finishSuccess('push');
      } catch (error) {
        await handleFailure('push', error);
      }
    },
    syncPull: async () => {
      await ensureReady('pull');
      try {
        await deps.beforeSync?.();
        deps.setSyncProgress({ phase: 'preparing', processed: 0, total: 0 });
        await deps.runPull((progress) => deps.setSyncProgress(progress));
        await finishSuccess('pull');
      } catch (error) {
        await handleFailure('pull', error);
      }
    },
    syncMerge: async () => {
      await ensureReady('merge');
      try {
        await deps.beforeSync?.();
        const result = await deps.runMerge();
        await finishSuccess('merge', { conflictsCount: result.conflictsCount });
      } catch (error) {
        await handleFailure('merge', error);
      }
    },
  };
};
