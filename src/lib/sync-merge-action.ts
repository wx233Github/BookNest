import type { SettingsData as CoreSettingsData } from '@/core/types/settings';
import type { SyncChangeSummary, SyncProgress } from '@/core/types/sync';

export const createSyncMergeAction = (deps: {
  getSettings: () => Promise<CoreSettingsData | null>;
  setStrategy: (strategy: NonNullable<CoreSettingsData['general']>['syncStrategy']) => void;
  runMerge: (onProgress?: (progress: SyncProgress) => void) => Promise<{
    conflicts: unknown[];
    pushed: number;
    summary?: SyncChangeSummary;
    bookmarkCount?: number;
  }>;
}) => ({
  run: async (onProgress?: (progress: SyncProgress) => void) => {
    const currentSettings = await deps.getSettings();
    const previousStrategy = currentSettings?.general?.syncStrategy ?? 'merge';
    deps.setStrategy('merge');

    try {
      const result = await deps.runMerge(onProgress);
      return {
        conflictsCount: result.conflicts.length,
        // 合并后云端共有多少项：让日志能说清这次动了什么，而不是只报冲突数
        count: result.pushed,
        // 真实变更构成：新增/更新/删除各多少
        summary: result.summary,
        bookmarkCount: result.bookmarkCount,
      };
    } finally {
      deps.setStrategy(previousStrategy);
    }
  },
});
