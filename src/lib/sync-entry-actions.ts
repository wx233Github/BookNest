import { appendSnapshotCount, getSyncActionUnavailableMessage, resolveSyncActionFailureMessage, resolveSyncActionSuccess } from '@/lib/sync-actions';
import type { DashboardData } from '@/lib/dashboard-types';
import type { ExtensionLogMeta } from '@/lib/logs';
import type { SyncChangeSummary, SyncProgress } from '@/core/types/sync';

type SyncActionKind = 'push' | 'pull' | 'merge';

export const createSyncEntryActions = (deps: {
  isReady: () => boolean;
  runPush: (onProgress?: (progress: SyncProgress) => void) => Promise<{ bookmarkCount?: number; summary?: SyncChangeSummary } | void>;
  runPull: (onProgress?: (progress: SyncProgress) => void) => Promise<{ bookmarkCount?: number; summary?: SyncChangeSummary } | void>;
  runMerge: (onProgress?: (progress: SyncProgress) => void) => Promise<{
    conflictsCount: number;
    count?: number;
    summary?: SyncChangeSummary;
    bookmarkCount?: number;
  }>;
  beforeSync?: () => Promise<void>;
  setCompareStatus: (status: DashboardData['compare']['status'], bookmarkCount?: number) => void;
  setLastSyncedAt: (value: string) => void;
  setSyncProgress: (progress: SyncProgress | undefined, action?: SyncActionKind) => void;
  pushLog: (message: string, level?: DashboardData['logs'][number]['level'], meta?: ExtensionLogMeta) => Promise<void>;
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

  const finishSuccess = async (
    action: SyncActionKind,
    options?: { conflictsCount?: number; count?: number; bookmarkCount?: number; summary?: SyncChangeSummary }
  ) => {
    const outcome = resolveSyncActionSuccess(action, {
      ...(typeof options?.conflictsCount === 'number' ? { conflictsCount: options.conflictsCount } : {}),
      ...(options?.summary ? { summary: options.summary } : {}),
    });
    deps.setCompareStatus(outcome.compareStatus, options?.bookmarkCount);
    deps.setLastSyncedAt(getNow());
    deps.setSyncProgress(undefined);
    try {
      // 成功日志附上这次改了哪些、动了多少：一句「已上传到云端」看不出发生了什么
      const message = appendSnapshotCount(outcome.logMessage, options?.count);
      // 同步中心的时间线读这份结构化 meta：message 是给人看的一句话，meta 是给列表用的字段
      await deps.pushLog(message, outcome.logLevel, {
        action,
        ...(options?.summary ?? {}),
        ...(typeof options?.count === 'number' ? { count: options.count } : {}),
      });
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
        deps.setSyncProgress({ phase: 'preparing', processed: 0, total: 0 }, 'push');
        // 末次事件的 total 可能只是「本次改动条数」（改动为 0 时是 0），完成态要沿用整轮见过的最大总数
        let maxTotal = 0;
        const result = await deps.runPush((progress) => {
          maxTotal = Math.max(maxTotal, progress.total);
          deps.setSyncProgress(progress, 'push');
        });
        deps.setSyncProgress({ phase: 'finalizing', processed: maxTotal, total: maxTotal }, 'push');
        await finishSuccess('push', {
          // 优先用引擎回报的书签数；拿不到时退回整轮最大总数，但 0 视为「未采集到」不写「共 0 项」
          count: result?.bookmarkCount ?? (maxTotal > 0 ? maxTotal : undefined),
          summary: result?.summary,
          bookmarkCount: result?.bookmarkCount,
        });
      } catch (error) {
        await handleFailure('push', error);
      }
    },
    syncPull: async () => {
      await ensureReady('pull');
      try {
        await deps.beforeSync?.();
        deps.setSyncProgress({ phase: 'preparing', processed: 0, total: 0 }, 'pull');
        let maxTotal = 0;
        const result = await deps.runPull((progress) => {
          maxTotal = Math.max(maxTotal, progress.total);
          deps.setSyncProgress(progress, 'pull');
        });
        deps.setSyncProgress({ phase: 'finalizing', processed: maxTotal, total: maxTotal }, 'pull');
        await finishSuccess('pull', {
          count: result?.bookmarkCount ?? (maxTotal > 0 ? maxTotal : undefined),
          summary: result?.summary,
          bookmarkCount: result?.bookmarkCount,
        });
      } catch (error) {
        await handleFailure('pull', error);
      }
    },
    syncMerge: async () => {
      await ensureReady('merge');
      try {
        await deps.beforeSync?.();
        deps.setSyncProgress({ phase: 'preparing', processed: 0, total: 0 }, 'merge');
        let lastTotal = 0;
        const result = await deps.runMerge((progress) => {
          lastTotal = Math.max(lastTotal, progress.total);
          deps.setSyncProgress(progress, 'merge');
        });
        // 收尾阶段用最后一轮的 total，否则进度条会在消失前先回落到 0%
        deps.setSyncProgress({ phase: 'finalizing', processed: lastTotal, total: lastTotal }, 'merge');
        await finishSuccess('merge', {
          conflictsCount: result.conflictsCount,
          count: result.count,
          summary: result.summary,
          bookmarkCount: result.bookmarkCount,
        });
      } catch (error) {
        await handleFailure('merge', error);
      }
    },
  };
};
