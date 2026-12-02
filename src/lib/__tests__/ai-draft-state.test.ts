import test from 'node:test';
import assert from 'node:assert/strict';

import type { SettingsData } from '../../core/types/settings';
import { getAiDraftState } from '../ai-draft-state';
import { switchAiProvider, updateAiProfile } from '../ai-settings';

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
    enableInbox: false,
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
      gemini: {
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
        model: 'gemini-2.5-flash',
        apiKey: '',
      },
    },
  },
});

test('仅切换 provider 查看时不算待保存修改', () => {
  const persisted = createSettings();
  const draft = createSettings();

  const state = getAiDraftState({
    draft,
    persisted,
    selectedProvider: 'gemini',
  });

  assert.equal(state.hasCurrentProviderDraftChanges, false);
  assert.equal(state.hasPendingChanges, false);
  assert.equal(state.shouldShowUndo, false);
});

test('当前 provider 配置发生修改时显示撤销并标记待保存', () => {
  const persisted = createSettings();
  const draft = updateAiProfile(createSettings(), 'openai', (profile) => ({
    ...profile,
    apiKey: 'sk-test',
  }));

  const state = getAiDraftState({
    draft,
    persisted,
    selectedProvider: 'openai',
  });

  assert.equal(state.hasCurrentProviderDraftChanges, true);
  assert.equal(state.hasPendingChanges, true);
  assert.equal(state.shouldShowUndo, true);
});

test('修改 AI 功能开关时也应标记待保存', () => {
  const persisted = createSettings();
  const draft = {
    ...persisted,
    ai: {
      ...persisted.ai,
      enabled: false,
    },
  };

  const state = getAiDraftState({
    draft,
    persisted,
    selectedProvider: 'openai',
  });

  assert.equal(state.hasPendingChanges, true);
  assert.equal(state.shouldShowUndo, true);
});

test('切到其他 provider 修改后再删回原值时不再提示保存', () => {
  const persisted = createSettings();
  const modified = updateAiProfile(createSettings(), 'gemini', (profile) => ({
    ...profile,
    apiKey: 'gemini-key',
  }));
  const reverted = updateAiProfile(modified, 'gemini', (profile) => ({
    ...profile,
    apiKey: '',
  }));

  const state = getAiDraftState({
    draft: reverted,
    persisted,
    selectedProvider: 'gemini',
  });

  assert.equal(state.hasCurrentProviderDraftChanges, false);
  assert.equal(state.hasPendingChanges, false);
  assert.equal(state.shouldShowUndo, false);
});

test('修改非当前选中 provider 时不会污染当前 provider 展示状态', () => {
  const draft = updateAiProfile(createSettings(), 'gemini', (profile) => ({
    ...profile,
    apiKey: 'gemini-key',
  }));

  const switchedBack = switchAiProvider(draft, 'openai');

  assert.equal(switchedBack.ai.activeProvider, 'openai');
  assert.equal(switchedBack.ai.apiKey, '');
  assert.equal(switchedBack.ai.profiles?.gemini?.apiKey, 'gemini-key');
});
