import { getSyncActionUnavailableMessage, resolveSyncActionFailureMessage, resolveSyncActionSuccess } from '@/lib/sync-actions';
import type { DashboardData } from '@/lib/dashboard-types';
import type { SyncProgress } from '@/core/types/sync';

type SyncActionKind = 'push' | 'pull' | 'merge';

export const createSyncEntryActions = (deps: {
  isReady: () => boolean;
  runPush: (onProgress?: (progress: SyncProgress) => void) => Promise<{ bookmarkCount?: number } | void>;
  runPull: (onProgress?: (progress: SyncProgress) => void) => Promise<{ bookmarkCount?: number } | void>;
  runMerge: (onProgress?: (progress: SyncProgress) => void) => Promise<{
    conflictsCount: number;
    count?: number;
    summary?: { added: number; modified: number; deleted: number };
    bookmarkCount?: number;
  }>;
  beforeSync?: () => Promise<void>;
  setCompareStatus: (status: DashboardData['compare']['status'], bookmarkCount?: number) => void;
  setLastSyncedAt: (value: string, durationMs?: number) => void;
  setSyncProgress: (progress: SyncProgress | undefined, action?: SyncActionKind) => void;
  pushLog: (
    message: string,
    level?: DashboardData['logs'][number]['level'],
    meta?: { action: 'push' | 'pull' | 'merge'; added?: number; modified?: number; deleted?: number; count?: number; durationMs?: number },
  ) => Promise<void>;
  now?: () => string;
}) => {
  const getNow = deps.now ?? (() => new Date().toISOString());

  // 成功日志附上数量与耗时，避免翻日志时只看到一句「已上传到云端」看不出这次动了什么
  const formatDuration = (ms: number) => (ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`);
  const composeLogMessage = (base: string, detail: { count?: number; durationMs?: number }) => {
    const parts: string[] = [];
    if (typeof detail.count === 'number') {
      parts.push(`共 ${detail.count} 项`);
    }
    if (typeof detail.durationMs === 'number') {
      parts.push(`耗时 ${formatDuration(detail.durationMs)}`);
    }
    return parts.length > 0 ? `${base}（${parts.join(' · ')}）` : base;
  };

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
    options?: { conflictsCount?: number; count?: number; durationMs?: number; bookmarkCount?: number; summary?: { added: number; modified: number; deleted: number } }
  ) => {
    const outcome = resolveSyncActionSuccess(action, options);
    deps.setCompareStatus(outcome.compareStatus, options?.bookmarkCount);
    deps.setLastSyncedAt(getNow(), options?.durationMs);
    deps.setSyncProgress(undefined);
    try {
      const message = composeLogMessage(outcome.logMessage, {
        count: options?.count,
        durationMs: options?.durationMs,
      });
      // 同步中心的时间线读这份结构化 meta：message 是给人看的一句话，meta 是给列表用的字段
      await deps.pushLog(message, outcome.logLevel, {
        action,
        ...(options?.summary ?? {}),
        ...(typeof options?.count === 'number' ? { count: options.count } : {}),
        ...(typeof options?.durationMs === 'number' ? { durationMs: options.durationMs } : {}),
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
        const startedAt = Date.now();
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
          durationMs: Date.now() - startedAt,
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
        const startedAt = Date.now();
        let processedCount = 0;
        let maxTotal = 0;
        const result = await deps.runPull((progress) => {
          processedCount = progress.processed;
          maxTotal = Math.max(maxTotal, progress.total);
          deps.setSyncProgress(progress, 'pull');
        });
        deps.setSyncProgress({ phase: 'finalizing', processed: maxTotal, total: maxTotal }, 'pull');
        await finishSuccess('pull', { count: processedCount, durationMs: Date.now() - startedAt, bookmarkCount: result?.bookmarkCount });
      } catch (error) {
        await handleFailure('pull', error);
      }
    },
    syncMerge: async () => {
      await ensureReady('merge');
      try {
        await deps.beforeSync?.();
        deps.setSyncProgress({ phase: 'preparing', processed: 0, total: 0 }, 'merge');
        const startedAt = Date.now();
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
          durationMs: Date.now() - startedAt,
        });
      } catch (error) {
        await handleFailure('merge', error);
      }
    },
  };
};
