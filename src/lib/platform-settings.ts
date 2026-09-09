import { normalizeAiSettings } from '@/lib/ai-settings';
import { getRuntimePlatformState } from '@/lib/runtime-platform';
import type { SettingsData } from '@/lib/dashboard-types';

export const cloneSettings = (settings: SettingsData): SettingsData => ({
  general: { ...settings.general },
  webdav: { ...settings.webdav },
  ai: normalizeAiSettings({ ...settings.ai }),
});

export const applyPlatformSettingsDefaults = async (settings: SettingsData): Promise<SettingsData> => {
  const normalized = cloneSettings(settings);
  const platform = await getRuntimePlatformState();

  if (platform.isAndroid && normalized.ai.enableInbox === undefined) {
    normalized.ai.enableInbox = true;
  }

  normalized.ai = normalizeAiSettings(normalized.ai);

  const legacyGeneral = normalized.general as typeof normalized.general & {
    backupEncryptionEnabled?: boolean;
    backupEncryptionPassword?: string;
  };
  if (normalized.webdav.encryptionEnabled === undefined && legacyGeneral.backupEncryptionEnabled !== undefined) {
    normalized.webdav.encryptionEnabled = legacyGeneral.backupEncryptionEnabled;
    normalized.webdav.encryptionPassword = legacyGeneral.backupEncryptionPassword ?? '';
  }

  return normalized;
};

export const normalizeSettingsForPlatform = async (settings: SettingsData | null): Promise<SettingsData | null> => {
  if (!settings) {
    return null;
  }

  return applyPlatformSettingsDefaults(settings);
};
