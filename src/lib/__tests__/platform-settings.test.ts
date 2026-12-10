import test from 'node:test';
import assert from 'node:assert/strict';

import type { SettingsData } from '../../core/types/settings';
import { applyPlatformSettingsDefaults, cloneSettings } from '../platform-settings';
import { mockChromeRuntime, resetMockExtensionEnv } from './helpers/mock-extension-env';

const createSettings = (): SettingsData => ({
  general: {
    scheduledSyncEnabled: false,
    syncStrategy: 'merge',
    autoPushOnChange: false,
    autoSyncDelaySeconds: 10,
    notifyOnlyMode: false,
    syncIntervalMinutes: 60,
    backupOnSync: false,
    syncSafetyEnabled: true,
    popupLayout: 'ring',
  },
  webdav: {
    enabled: false,
    baseUrl: '',
    username: '',
    password: '',
    authType: 'basic',
    snapshotRetention: 10,
    autoPull: false,
  },
  ai: {
    enabled: true,
    autoOrganizeNewBookmarks: false,
    provider: 'openai',
    activeProvider: 'openai',
    openaiApiMode: 'chat_completions',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4.1-mini',
    apiKey: '',
    maxBookmarks: 50,
    profiles: {
      openai: {
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-4.1-mini',
        apiKey: '',
        openaiApiMode: 'chat_completions',
      },
    },
  },
});

test('cloneSettings 返回深拷贝，不污染原 settings', () => {
  const settings = createSettings();
  const cloned = cloneSettings(settings);

  cloned.general.syncIntervalMinutes = 30;
  cloned.webdav.baseUrl = 'https://dav.example.com';
  cloned.ai.apiKey = 'sk-test';
  cloned.ai.profiles!.openai!.model = 'gpt-4.1';

  assert.equal(settings.general.syncIntervalMinutes, 60);
  assert.equal(settings.webdav.baseUrl, '');
  assert.equal(settings.ai.apiKey, '');
  assert.equal(settings.ai.profiles!.openai!.model, 'gpt-4.1-mini');
});

test('applyPlatformSettingsDefaults 在 Android 下仅注入缺失的 enableInbox，且不污染输入对象', async () => {
  mockChromeRuntime({
    getPlatformInfo: async () => ({ os: 'android' }),
  });

  try {
    const settings = createSettings();
    const next = await applyPlatformSettingsDefaults(settings);

    assert.equal(next.ai.enableInbox, true);
    assert.equal(settings.ai.enableInbox, undefined);

    settings.ai.enableInbox = false;
    const preserved = await applyPlatformSettingsDefaults(settings);
    assert.equal(preserved.ai.enableInbox, false);
  } finally {
    resetMockExtensionEnv();
  }
});

test('applyPlatformSettingsDefaults 将旧备份加密设置迁移到 WebDAV', async () => {
  const settings = createSettings() as SettingsData & {
    general: SettingsData['general'] & {
      backupEncryptionEnabled: boolean;
      backupEncryptionPassword: string;
    };
  };
  settings.general.backupEncryptionEnabled = true;
  settings.general.backupEncryptionPassword = 'legacy-password';

  const next = await applyPlatformSettingsDefaults(settings);

  assert.equal(next.webdav.encryptionEnabled, true);
  assert.equal(next.webdav.encryptionPassword, 'legacy-password');
});
