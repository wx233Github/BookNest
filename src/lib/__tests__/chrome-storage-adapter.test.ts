import test from 'node:test';
import assert from 'node:assert/strict';

import { ChromeStorageAdapter } from '@/platforms/chrome/adapters';
import { resetMockExtensionEnv } from './helpers/mock-extension-env';

const originalChrome = globalThis.chrome;
const originalBrowser = globalThis.browser;

test.afterEach(() => {
  globalThis.chrome = originalChrome;
  globalThis.browser = originalBrowser;
  resetMockExtensionEnv();
});

test('ChromeStorageAdapter 兼容 callback-only 的 storage.local.get/set/clear', async () => {
  // 用相对当前时间构造日志时间戳，避免被 14 天保留窗口 prune 掉
  const minuteAgo = new Date(Date.now() - 60_000).toISOString();
  const now = new Date(Date.now()).toISOString();
  const state: Record<string, unknown> = {
    settings: { webdav: { enabled: true } },
    logs: [{ id: '1', message: 'x', at: minuteAgo, level: 'info' }],
  };

  const local = {
    get(keys: string | string[] | Record<string, unknown>, callback: (value: Record<string, unknown>) => void) {
      const result: Record<string, unknown> = {};
      if (typeof keys === 'string') {
        result[keys] = state[keys];
      } else if (Array.isArray(keys)) {
        for (const key of keys) result[key] = state[key];
      } else {
        for (const key of Object.keys(keys)) result[key] = state[key] ?? keys[key];
      }
      callback(result);
    },
    set(value: Record<string, unknown>, callback: () => void) {
      Object.assign(state, value);
      callback();
    },
    clear(callback: () => void) {
      for (const key of Object.keys(state)) delete state[key];
      callback();
    },
  };

  globalThis.chrome = {
    runtime: {},
    storage: { local },
  } as unknown as typeof globalThis.chrome;
  globalThis.browser = undefined as unknown as typeof globalThis.browser;

  const adapter = new ChromeStorageAdapter();

  const settings = await adapter.getSettings();
  assert.deepEqual(settings, { webdav: { enabled: true } });

  await adapter.setLogs([{ id: '2', message: 'y', at: now, level: 'warning' }]);
  const logs = await adapter.getLogs();
  assert.deepEqual(logs, [{ id: '2', message: 'y', at: now, level: 'warning' }]);

  await adapter.clear();
  assert.deepEqual(state, {});
});

test('ChromeStorageAdapter getLogs 按 14 天保留窗口裁剪且不回写存储', async () => {
  const recent = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const stale = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString();
  const recentEntry = { id: 'new', message: '新日志', at: recent, level: 'info' as const };
  const staleEntry = { id: 'old', message: '旧日志', at: stale, level: 'error' as const };
  const state: Record<string, unknown> = { logs: [staleEntry, recentEntry] };

  const local = {
    get(keys: string | string[] | Record<string, unknown>, callback: (value: Record<string, unknown>) => void) {
      const result: Record<string, unknown> = {};
      if (typeof keys === 'string') {
        result[keys] = state[keys];
      } else if (Array.isArray(keys)) {
        for (const key of keys) result[key] = state[key];
      } else {
        for (const key of Object.keys(keys)) result[key] = state[key] ?? keys[key];
      }
      callback(result);
    },
    set(value: Record<string, unknown>, callback: () => void) {
      Object.assign(state, value);
      callback();
    },
    clear(callback: () => void) {
      for (const key of Object.keys(state)) delete state[key];
      callback();
    },
  };

  globalThis.chrome = { runtime: {}, storage: { local } } as unknown as typeof globalThis.chrome;
  globalThis.browser = undefined as unknown as typeof globalThis.browser;

  const adapter = new ChromeStorageAdapter();
  const logs = await adapter.getLogs();

  assert.deepEqual(logs, [recentEntry]);
  // 读取路径只在内存裁剪，不回写，避免每次读都触发一次存储写入
  assert.deepEqual(state.logs, [staleEntry, recentEntry]);
});
