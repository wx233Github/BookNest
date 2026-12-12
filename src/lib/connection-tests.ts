import { extensionActionMessages, formatMessage } from '@/lib/app-config';
import { describeError } from '@/lib/logs';
import { getActiveAiProfile, getActiveAiProvider, normalizeAiSettings } from '@/lib/ai-settings';
import { AIService } from '@/core/ai/service';
import { WebDAVClient } from '@/core/webdav';
import type { SettingsData } from '@/lib/dashboard-types';
import type { ConnectionTestResult } from '@/lib/extension';
import type { WebDAVConfig } from '@/core/webdav/client';

const knownAiBaseUrlPatterns = [
  'api.openai.com',
  'api.deepseek.com',
  'dashscope.aliyuncs.com',
  'api.moonshot.cn',
  'open.bigmodel.cn',
  'api.anthropic.com',
  'generativelanguage.googleapis.com',
  'api.siliconflow.com',
  'openrouter.ai',
  'localhost',
  '127.0.0.1',
];

const runNonCriticalLog = async (effect: () => Promise<void>) => {
  try {
    await effect();
  } catch {
    return;
  }
};

export const validateWebdavConnectionSettings = (settings: SettingsData): string | null => {
  if (!settings.webdav?.enabled) {
    return '请先启用云端同步功能';
  }

  if (!settings.webdav.baseUrl?.trim()) {
    return '请填写 WebDAV 服务器地址';
  }

  try {
    new URL(settings.webdav.baseUrl);
  } catch {
    return 'WebDAV 地址格式无效，请输入有效的 URL（如 https://dav.example.com）';
  }

  if (settings.webdav.authType === 'basic' && !settings.webdav.username?.trim()) {
    return '请填写用户名';
  }

  if (!settings.webdav.password) {
    return settings.webdav.authType === 'bearer' ? '请填写访问令牌' : '请填写密码';
  }

  return null;
};

export const validateAiConnectionSettings = (settings: SettingsData): string | null => {
  const normalizedSettings = {
    ...settings,
    ai: normalizeAiSettings(settings.ai),
  };
  const activeProvider = getActiveAiProvider(normalizedSettings);
  const activeProfile = getActiveAiProfile(normalizedSettings);
  const providerRequiresBaseUrl = activeProvider === 'azure';
  const providerRequiresApiKey = activeProvider !== 'ollama';

  if (providerRequiresBaseUrl && !activeProfile.baseUrl?.trim()) {
    return '请填写 AI 服务地址';
  }
  if (providerRequiresApiKey && !activeProfile.apiKey?.trim()) {
    return '请填写 API Key';
  }
  if (!activeProfile.model?.trim()) {
    return '请填写模型名称';
  }

  if (activeProvider === 'azure') {
    return '当前版本暂不支持 Azure OpenAI，请改用其他 provider。';
  }

  const baseUrlToValidate = activeProfile.baseUrl?.trim();
  const isKnownProvider = !baseUrlToValidate || knownAiBaseUrlPatterns.some((pattern) => baseUrlToValidate.includes(pattern));
  if (baseUrlToValidate && !isKnownProvider) {
    try {
      new URL(baseUrlToValidate);
    } catch {
      return 'AI 服务地址格式无效，请输入有效的 URL';
    }
  }

  return null;
};

export const testWebdavConnection = async ({
  settings,
  networkAdapter,
  pushLog,
}: {
  settings: SettingsData;
  networkAdapter: ConstructorParameters<typeof WebDAVClient>[1];
  pushLog: (message: string, level?: 'info' | 'warning' | 'error') => Promise<void>;
}): Promise<ConnectionTestResult> => {
  const validationMessage = validateWebdavConnectionSettings(settings);
  if (validationMessage) {
    if (!settings.webdav?.enabled) {
      await pushLog('WebDAV 未启用', 'error');
    }
    return { ok: false, message: validationMessage };
  }

  try {
    const testConfig: WebDAVConfig = {
      baseUrl: settings.webdav.baseUrl,
      username: settings.webdav.username,
      password: settings.webdav.password,
      authType: settings.webdav.authType,
    };
    const testClient = new WebDAVClient(testConfig, networkAdapter);
    const result = await testClient.testConnection();

    if (result.ok) {
      await runNonCriticalLog(() => pushLog(formatMessage(extensionActionMessages.webdavTestSucceeded, { latency: result.latency }), 'info'));
      return { ok: true, message: `连接成功，延迟 ${result.latency}ms` };
    }

    await pushLog(extensionActionMessages.webdavTestFailed, 'error');
    return { ok: false, message: result.message };
  } catch (error) {
    await pushLog(extensionActionMessages.webdavTestFailed, 'error');
    return { ok: false, message: `连接失败: ${describeError(error)}` };
  }
};

export const testAiConnection = async ({
  settings,
  pushLog,
}: {
  settings: SettingsData;
  pushLog: (message: string, level?: 'info' | 'warning' | 'error') => Promise<void>;
}): Promise<ConnectionTestResult> => {
  const validationMessage = validateAiConnectionSettings(settings);
  if (validationMessage) {
    return { ok: false, message: validationMessage };
  }

  const normalizedSettings = {
    ...settings,
    ai: normalizeAiSettings(settings.ai),
  };
  const activeProvider = getActiveAiProvider(normalizedSettings);
  const activeProfile = getActiveAiProfile(normalizedSettings);

  try {
    const aiService = AIService.create({
      provider: activeProvider,
      baseUrl: activeProfile.baseUrl,
      apiKey: activeProfile.apiKey,
      model: activeProfile.model,
      openaiApiMode: activeProvider === 'openai' ? activeProfile.openaiApiMode : undefined,
      maxBookmarks: normalizedSettings.ai.maxBookmarks,
    });

    const result = await aiService.testConnection();

    if (result.ok) {
      await runNonCriticalLog(() => pushLog(formatMessage(extensionActionMessages.aiTestSucceeded, { model: activeProfile.model }), 'info'));
      return { ok: true, message: result.message };
    }

    await pushLog(`AI 连接测试失败：${result.message}`, 'error');
    return { ok: false, message: result.message };
  } catch (error) {
    const message = `连接失败: ${error instanceof Error ? error.message : '未知错误'}`;
    await pushLog(`AI 连接测试失败：${message}`, 'error');
    return { ok: false, message };
  }
};
