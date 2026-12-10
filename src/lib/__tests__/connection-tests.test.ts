import test from 'node:test';
import assert from 'node:assert/strict';

import { AIService } from '@/core/ai/service';
import { testAiConnection, testWebdavConnection, validateAiConnectionSettings, validateWebdavConnectionSettings } from '../connection-tests';
import type { SettingsData } from '../../core/types/settings';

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
    enabled: true,
    baseUrl: 'https://dav.example.com',
    username: 'demo',
    password: 'secret',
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
    apiKey: 'sk-demo',
    maxBookmarks: 50,
    profiles: {
      openai: {
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-4.1-mini',
        apiKey: 'sk-demo',
        openaiApiMode: 'chat_completions',
      },
    },
  },
});

test('WebDAV 未启用时直接返回提示', () => {
  const settings = createSettings();
  settings.webdav.enabled = false;

  assert.equal(validateWebdavConnectionSettings(settings), '请先启用云端同步功能');
});

test('WebDAV 地址非法时返回格式错误提示', () => {
  const settings = createSettings();
  settings.webdav.baseUrl = 'not-a-url';

  assert.equal(
    validateWebdavConnectionSettings(settings),
    'WebDAV 地址格式无效，请输入有效的 URL（如 https://dav.example.com）'
  );
});

test('AI 自定义地址非法时返回格式错误提示', () => {
  const settings = createSettings();
  settings.ai.baseUrl = 'bad-url';
  settings.ai.profiles!.openai!.baseUrl = 'bad-url';

  assert.equal(validateAiConnectionSettings(settings), 'AI 服务地址格式无效，请输入有效的 URL');
});

test('Azure provider 直接返回暂不支持提示', () => {
  const settings = createSettings();
  settings.ai.provider = 'azure';
  settings.ai.activeProvider = 'azure';
  settings.ai.profiles!.azure = {
    baseUrl: 'https://example.openai.azure.com',
    apiKey: 'azure-key',
    model: 'gpt-4o',
  };

  assert.equal(validateAiConnectionSettings(settings), '当前版本暂不支持 Azure OpenAI，请改用其他 provider。');
});

test('AI 配置完整且地址合法时允许继续连接测试', () => {
  const settings = createSettings();

  assert.equal(validateAiConnectionSettings(settings), null);
});

test('Ollama provider 未填写 API Key 时也允许继续连接测试', () => {
  const settings = createSettings();
  settings.ai.provider = 'ollama';
  settings.ai.activeProvider = 'ollama';
  settings.ai.profiles!.ollama = {
    baseUrl: 'http://localhost:11434',
    model: 'llama3.1',
    apiKey: '',
  };

  assert.equal(validateAiConnectionSettings(settings), null);
});

test('自定义 AI 服务地址只要是合法 URL 就允许继续连接测试', () => {
  const settings = createSettings();
  settings.ai.baseUrl = 'https://custom.example.com/v1';
  settings.ai.profiles!.openai!.baseUrl = 'https://custom.example.com/v1';

  assert.equal(validateAiConnectionSettings(settings), null);
});

test('testWebdavConnection 成功后写日志失败时不把连通结果伪装成失败', async () => {
  const result = await testWebdavConnection({
    settings: createSettings(),
    networkAdapter: {
      fetch: async () => new Response('', { status: 207 }),
      get: async () => new Response(),
      post: async () => new Response(),
      put: async () => new Response(),
      delete: async () => new Response(),
      head: async () => ({}),
    },
    pushLog: async (_message, level) => {
      if (level === 'info') {
        throw new Error('log failed');
      }
    },
  });

  assert.equal(result.ok, true);
  assert.match(result.message, /连接成功/);
});

test('testWebdavConnection 成功日志会写入实际 latency 数值', async () => {
  const logs: string[] = [];

  const result = await testWebdavConnection({
    settings: createSettings(),
    networkAdapter: {
      fetch: async () => new Response('', { status: 207 }),
      get: async () => new Response(),
      post: async () => new Response(),
      put: async () => new Response(),
      delete: async () => new Response(),
      head: async () => ({}),
    },
    pushLog: async (message) => {
      logs.push(message);
    },
  });

  assert.equal(result.ok, true);
  assert.equal(logs.length, 1);
  assert.doesNotMatch(logs[0] ?? '', /\{latency\}/);
  assert.match(logs[0] ?? '', /WebDAV 连接测试成功，延迟 \d+ms/);
});

test('testAiConnection 成功后写日志失败时不把连通结果伪装成失败', async () => {
  const originalCreate = AIService.create;
  AIService.create = ((() => ({
    testConnection: async () => ({ ok: true, message: 'AI 连接成功' }),
  })) as unknown) as typeof AIService.create;

  try {
    const result = await testAiConnection({
      settings: createSettings(),
      pushLog: async (_message, level) => {
        if (level === 'info') {
          throw new Error('log failed');
        }
      },
    });

    assert.deepEqual(result, { ok: true, message: 'AI 连接成功' });
  } finally {
    AIService.create = originalCreate;
  }
});
