import { useEffect, useState } from 'react';
import type { SyncProgress } from '@/core/types/sync';
import { SYNC_RUNTIME_KEY, type SyncRuntimeSnapshot } from '@/lib/sync-runtime';

/** 同步结束后进度卡片的最短停留：快同步时也要让人看见「完成」 */
export const SYNC_PROGRESS_HOLD_MS = 1000;
/** 检查中把旧结论降级前的延迟：明显超过一秒的慢检查才值得降级，快检查一律不动，避免闪 */
export const VERIFY_DEMOTE_DELAY_MS = 1000;

export type SyncProgressDisplay = {
  phase: SyncProgress['phase'];
  processed: number;
  total: number;
  action?: 'push' | 'pull' | 'merge';
};

/**
 * 同步中心的运行时状态：后台同步进度（storage 中转）、完成态停留、检查中降级。
 *
 * 页面与 service worker 不共享内存，进度只能通过 storage 订阅；把这套状态机放在
 * 组件外，dashboard-tab 里就只剩布局，不再是三个 useEffect 叠在 JSX 里。
 */
export const useSyncCenterRuntime = (options: {
  /** 页面自己的同步动作 loading key（手动同步时先于后台进度上报就要显示「同步中」） */
  loadingKey?: string | null;
  /** 页面传下来的进度（手动同步经 extensionActionBundle 写回的内存快照） */
  progress?: SyncProgress;
  /** 是否正在「检查同步状态」 */
  checking: boolean;
}): {
  syncRuntime: SyncRuntimeSnapshot | null;
  /** 当前要展示的进度：正在同步是实时进度，刚结束是停留中的完成态，否则 null */
  shownProgress: SyncProgressDisplay | null;
  isHoldingCompletion: boolean;
  syncAction?: 'push' | 'pull' | 'merge';
  /** 检查中：旧结论已经不是当前事实，可整块降级 */
  isVerifying: boolean;
} => {
  const [syncRuntime, setSyncRuntime] = useState<SyncRuntimeSnapshot | null>(null);

  useEffect(() => {
    let alive = true;
    const read = () => {
      try {
        void chrome.storage.local.get(SYNC_RUNTIME_KEY).then((value) => {
          if (alive) setSyncRuntime((value?.[SYNC_RUNTIME_KEY] as SyncRuntimeSnapshot) ?? null);
        }).catch(() => undefined);
      } catch {
        /* 非扩展环境（测试/预览）忽略 */
      }
    };
    read();
    try {
      if (chrome.storage?.onChanged) {
        const handler = (changes: Record<string, unknown>) => {
          if (SYNC_RUNTIME_KEY in changes) read();
        };
        chrome.storage.onChanged.addListener(handler);
        return () => {
          alive = false;
          chrome.storage.onChanged.removeListener(handler);
        };
      }
    } catch {
      /* 忽略 */
    }
    return () => {
      alive = false;
    };
  }, []);

  const liveProgress: SyncProgressDisplay | null = syncRuntime?.syncing
    ? { phase: syncRuntime.phase ?? 'preparing', processed: syncRuntime.processed ?? 0, total: syncRuntime.total ?? 0 }
    : null;
  const manualSyncing = options.loadingKey === 'syncPush' || options.loadingKey === 'syncPull' || options.loadingKey === 'syncMerge';
  const progress: SyncProgressDisplay | null =
    options.progress ?? liveProgress ?? (manualSyncing ? { phase: 'preparing', processed: 0, total: 0 } : null);
  const syncAction = syncRuntime?.syncing
    ? syncRuntime.action
    : options.loadingKey === 'syncPull' ? 'pull' : options.loadingKey === 'syncMerge' ? 'merge' : options.loadingKey === 'syncPush' ? 'push' : undefined;

  // 结束后卡片不立刻消失：显示满格「完成」态再收起，否则快同步就是一闪而过
  const [heldProgress, setHeldProgress] = useState<SyncProgressDisplay | null>(null);
  // progress 每次渲染都是新对象：用标量做依赖，否则每个渲染都会重置停留计时
  const progressKey = progress
    ? `${progress.phase}:${progress.processed}:${progress.total}:${syncAction ?? ''}`
    : '';

  useEffect(() => {
    if (!progressKey) {
      const timer = window.setTimeout(() => setHeldProgress((current) => (current ? null : current)), SYNC_PROGRESS_HOLD_MS);
      return () => window.clearTimeout(timer);
    }
    const [phase, processed, total, action] = progressKey.split(':');
    setHeldProgress((prev) => (prev && `${prev.phase}:${prev.processed}:${prev.total}:${prev.action ?? ''}` === progressKey
      ? prev
      : {
          phase: phase as SyncProgress['phase'],
          processed: Number(processed),
          total: Number(total),
          ...(action ? { action: action as 'push' | 'pull' | 'merge' } : {}),
        }));
    return undefined;
  }, [progressKey]);

  const isHoldingCompletion = !progressKey && heldProgress !== null;
  const shownProgress: SyncProgressDisplay | null = progressKey && progress
    ? progress
    : isHoldingCompletion && heldProgress
      ? { phase: 'finalizing', processed: heldProgress.total, total: heldProgress.total, ...(heldProgress.action ? { action: heldProgress.action } : {}) }
      : null;

  const [isVerifying, setIsVerifying] = useState(false);
  useEffect(() => {
    if (!options.checking) {
      setIsVerifying(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setIsVerifying(true), VERIFY_DEMOTE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [options.checking]);

  return {
    syncRuntime,
    shownProgress,
    isHoldingCompletion,
    ...(syncAction ?? heldProgress?.action ? { syncAction: syncAction ?? heldProgress?.action } : {}),
    isVerifying,
  };
};
