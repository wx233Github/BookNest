import type { SyncProgress } from '@/core/types/sync';

/**
 * 同步运行状态在 storage 里的键。
 *
 * 页面与 service worker 不共享内存：后台自动同步、以及页面手动同步的进度，都写到这里，
 * 同步中心订阅它就够拿到真实阶段与进度，不必把回调一路透传到 React 状态里。
 */
export const SYNC_RUNTIME_KEY = 'syncRuntime';

export interface SyncRuntimeSnapshot {
  syncing: boolean;
  action?: 'push' | 'pull' | 'merge';
  phase?: SyncProgress['phase'];
  processed?: number;
  total?: number;
  startedAt?: number;
  durationMs?: number;
  lastDurationMs?: number;
  finishedAt?: string;
  updatedAt: string;
}

/** 写一次同步运行状态；非扩展环境（测试/预览）静默忽略 */
export const writeSyncRuntime = (value: Omit<SyncRuntimeSnapshot, 'updatedAt'>): void => {
  try {
    void chrome.storage.local.set({
      [SYNC_RUNTIME_KEY]: { ...value, updatedAt: new Date().toISOString() },
    }).catch(() => undefined);
  } catch {
    /* 非扩展环境忽略 */
  }
};
