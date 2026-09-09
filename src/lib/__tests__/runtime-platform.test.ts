import test from 'node:test';
import assert from 'node:assert/strict';

import { getRuntimePlatformState, isAndroidPlatform } from '../runtime-platform';
import { clearMockExtensionEnv, mockChromeRuntime, resetMockExtensionEnv } from './helpers/mock-extension-env';

const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

const setNavigator = (value: unknown) => {
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    enumerable: true,
    writable: true,
    value,
  });
};

test.afterEach(() => {
  resetMockExtensionEnv();

  if (navigatorDescriptor) {
    Object.defineProperty(globalThis, 'navigator', navigatorDescriptor);
  } else {
    Reflect.deleteProperty(globalThis, 'navigator');
  }
});

test('getRuntimePlatformState 优先读取 runtime.getPlatformInfo', async () => {
  mockChromeRuntime({
    getPlatformInfo: async () => ({ os: 'android' }),
  });

  const state = await getRuntimePlatformState();

  assert.deepEqual(state, {
    os: 'android',
    isAndroid: true,
    source: 'platformInfo',
  });
  assert.equal(await isAndroidPlatform(), true);
});

test('getRuntimePlatformState 在 platformInfo 失败时回退 uaData', async () => {
  mockChromeRuntime({
    getPlatformInfo: async () => {
      throw new Error('boom');
    },
  });
  setNavigator({
    userAgent: 'Mozilla/5.0',
    userAgentData: { platform: 'Android' },
  });

  const state = await getRuntimePlatformState();

  assert.deepEqual(state, {
    os: 'android',
    isAndroid: true,
    source: 'uaData',
  });
});

test('getRuntimePlatformState 在 platformInfo 错报 linux 但 uaData 命中 Android 时仍识别为安卓', async () => {
  mockChromeRuntime({
    getPlatformInfo: async () => ({ os: 'linux' }),
  });
  setNavigator({
    userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Mobile Safari/537.36',
    userAgentData: { platform: 'Android' },
  });

  const state = await getRuntimePlatformState();

  assert.deepEqual(state, {
    os: 'android',
    isAndroid: true,
    source: 'uaData',
  });
});

test('getRuntimePlatformState 在无 runtime 时回退 userAgent', async () => {
  clearMockExtensionEnv();
  setNavigator({
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Kiwi)',
  });

  const state = await getRuntimePlatformState();

  assert.deepEqual(state, {
    os: 'android',
    isAndroid: true,
    source: 'userAgent',
  });
});

test('getRuntimePlatformState 能识别 Kiwi 的 platformInfo Android 结果', async () => {
  mockChromeRuntime({
    getPlatformInfo: async () => ({ os: 'android', arch: 'arm64', nacl_arch: 'arm' }),
  });
  setNavigator({
    userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36',
    userAgentData: { platform: 'Android' },
  });

  const state = await getRuntimePlatformState();

  assert.deepEqual(state, {
    os: 'android',
    isAndroid: true,
    source: 'platformInfo',
  });
});

test('getRuntimePlatformState 能识别 Helium 的 platformInfo Android 结果', async () => {
  mockChromeRuntime({
    getPlatformInfo: async () => ({ os: 'android', arch: 'arm64' }),
  });
  setNavigator({
    userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Mobile Safari/537.36',
    userAgentData: { platform: 'Android' },
  });

  const state = await getRuntimePlatformState();

  assert.deepEqual(state, {
    os: 'android',
    isAndroid: true,
    source: 'platformInfo',
  });
});

test('getRuntimePlatformState 能识别 Quetta 的 platformInfo Android 结果', async () => {
  mockChromeRuntime({
    getPlatformInfo: async () => ({ os: 'android', arch: 'arm64', nacl_arch: 'arm' }),
  });
  setNavigator({
    userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
    userAgentData: { platform: 'Android' },
  });

  const state = await getRuntimePlatformState();

  assert.deepEqual(state, {
    os: 'android',
    isAndroid: true,
    source: 'platformInfo',
  });
});

test('getRuntimePlatformState 在无命中时返回 fallback', async () => {
  clearMockExtensionEnv();
  setNavigator({
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64)',
  });

  const state = await getRuntimePlatformState();

  assert.deepEqual(state, {
    os: null,
    isAndroid: false,
    source: 'fallback',
  });
});
