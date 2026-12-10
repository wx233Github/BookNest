import test from 'node:test';
import assert from 'node:assert/strict';

import type { SettingsData } from '../../core/types/settings';
import {
  getLastSavedSettingsBaseline,
  getSettingsDirtyState,
  resolveNextSaveState,
  shouldHydrateAndroidInboxDefault,
} from '../view-models';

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

test('Android 下 enableInbox 的自动兜底不应被判定为未保存修改', () => {
  const persisted = createSettings();
  const draft = createSettings();
  draft.ai.enableInbox = true;

  assert.equal(getSettingsDirtyState(draft, persisted, { isAndroid: true }), false);
});

test('Android 下 enableInbox 从 true 改为 false 仍应被判定为真实修改', () => {
  const persisted = createSettings();
  persisted.ai.enableInbox = true;
  const draft = createSettings();
  draft.ai.enableInbox = false;

  assert.equal(getSettingsDirtyState(draft, persisted, { isAndroid: true }), true);
});

test('Android 下仅在初始未设置时注入 enableInbox 默认值', () => {
  assert.equal(
    shouldHydrateAndroidInboxDefault({ isAndroid: true, persistedEnableInbox: undefined, draftEnableInbox: undefined }),
    true
  );
  assert.equal(
    shouldHydrateAndroidInboxDefault({ isAndroid: true, persistedEnableInbox: undefined, draftEnableInbox: false }),
    false
  );
  assert.equal(
    shouldHydrateAndroidInboxDefault({ isAndroid: true, persistedEnableInbox: true, draftEnableInbox: true }),
    false
  );
  assert.equal(
    shouldHydrateAndroidInboxDefault({ isAndroid: false, persistedEnableInbox: undefined, draftEnableInbox: undefined }),
    false
  );
});

test('保存成功但刷新失败时，应以前一次成功保存的草稿作为已保存基线', () => {
  const persisted = createSettings();
  const savedDraft = createSettings();
  savedDraft.ai.apiKey = 'saved-key';
  if (!savedDraft.ai.profiles?.openai) {
    throw new Error('openai profile missing in test fixture');
  }
  savedDraft.ai.profiles.openai.apiKey = 'saved-key';

  const baseline = getLastSavedSettingsBaseline({
    persisted,
    lastSavedDraft: savedDraft,
  });

  assert.equal(getSettingsDirtyState(savedDraft, baseline), false);
});

test('保存成功后即使持久化刷新失败，只要当前草稿不脏就保留 saved 状态', () => {
  assert.equal(
    resolveNextSaveState({
      previousSaveState: 'saved',
      isDirty: false,
    }),
    'saved'
  );
});

test('旧版本缺少 general.syncSafetyEnabled 时不应判定为有未保存改动', () => {
  const draft = createSettings();
  const legacy = createSettings();
  // 模拟升级前存下的 settings：general 里没有新字段
  delete (legacy.general as unknown as Record<string, unknown>).syncSafetyEnabled;

  assert.equal(getSettingsDirtyState(draft, legacy), false, '缺省新字段应视为与默认值一致，不算脏');
  assert.equal(getSettingsDirtyState({ ...draft, general: { ...draft.general, syncSafetyEnabled: false } }, legacy), true, '真正改变开关时仍应判定为脏');
});
