import type { SettingsData as CoreSettingsData } from '@/core/types/settings';

export const createSyncMergeAction = (deps: {
  getSettings: () => Promise<CoreSettingsData | null>;
  setStrategy: (strategy: NonNullable<CoreSettingsData['general']>['syncStrategy']) => void;
  runMerge: () => Promise<{ conflicts: unknown[] }>;
}) => ({
  run: async () => {
    const currentSettings = await deps.getSettings();
    const previousStrategy = currentSettings?.general?.syncStrategy ?? 'merge';
    deps.setStrategy('merge');

    try {
      const result = await deps.runMerge();
      return {
        conflictsCount: result.conflicts.length,
      };
    } finally {
      deps.setStrategy(previousStrategy);
    }
  },
});
