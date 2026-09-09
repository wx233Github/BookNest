import { cloneSettings } from '@/lib/platform-settings';
import type { SettingsData } from '@/lib/dashboard-types';

export type SaveSettingsResult =
  | { saved: true; serviceInitialized: true }
  | { saved: true; serviceInitialized: false; error: unknown }
  | { saved: false; serviceInitialized: false; error: unknown };

export const createSettingsActions = (deps: {
  updateDashboardSettings: (settings: SettingsData) => void;
  setConflictStrategy: (strategy: SettingsData['general']['syncStrategy']) => void;
  persistSettings: (settings: SettingsData) => Promise<void>;
  initializeServices: (settings: SettingsData) => Promise<void>;
  clone?: typeof cloneSettings;
}) => {
  const clone = deps.clone ?? cloneSettings;

  return {
    saveSettings: async (settings: SettingsData): Promise<SaveSettingsResult> => {
      try {
        await deps.persistSettings(settings);
      } catch (error) {
        return { saved: false, serviceInitialized: false, error };
      }

      try {
        await deps.initializeServices(settings);
        deps.updateDashboardSettings(clone(settings));
        deps.setConflictStrategy(settings.general.syncStrategy);
        return { saved: true, serviceInitialized: true };
      } catch (error) {
        deps.updateDashboardSettings(clone(settings));
        deps.setConflictStrategy(settings.general.syncStrategy);
        return { saved: true, serviceInitialized: false, error };
      }
    },
    __debug: {
      updateDashboardSettings: deps.updateDashboardSettings,
      setConflictStrategy: deps.setConflictStrategy,
      persistSettings: deps.persistSettings,
      initializeServices: deps.initializeServices,
    },
  };
};
