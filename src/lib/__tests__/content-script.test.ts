import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createAutoOrganizeSuggestionReadyListener,
  openAutoOrganizePage,
  registerRuntimeMessageListener,
} from '../../content-script';

test('createAutoOrganizeSuggestionReadyListener 会忽略非目标消息', () => {
  const calls: Array<{ message: string; tone: 'success' | 'failure' | undefined }> = [];
  const listener = createAutoOrganizeSuggestionReadyListener((message, tone) => {
    calls.push({ message, tone });
  });

  assert.equal(listener({ type: 'other-event', message: 'ignored', tone: 'failure' }), undefined);
  assert.deepEqual(calls, []);
});

test('createAutoOrganizeSuggestionReadyListener 会补默认文案并归一化 tone', () => {
  const calls: Array<{ message: string; tone: 'success' | 'failure' | undefined }> = [];
  const listener = createAutoOrganizeSuggestionReadyListener((message, tone) => {
    calls.push({ message, tone });
  });

  assert.equal(listener({ type: 'auto-organize-suggestion-ready' }), undefined);
  assert.equal(listener({ type: 'auto-organize-suggestion-ready', message: '已就绪', tone: 'failure' }), undefined);

  assert.deepEqual(calls, [
    { message: '已生成书签整理建议', tone: 'success' },
    { message: '已就绪', tone: 'failure' },
  ]);
});

test('registerRuntimeMessageListener 优先注册 chrome runtime', () => {
  let chromeRegistered = false;
  let chromeListener: (message: { type?: string; message?: string }) => undefined = () => undefined;
  let browserRegistered = false;
  const calls: Array<{ message: string; tone: 'success' | 'failure' | undefined }> = [];

  const registration = registerRuntimeMessageListener({
    chromeRuntime: {
      onMessage: {
        addListener: (listener) => {
          chromeRegistered = true;
          chromeListener = listener;
        },
      },
    },
    browserRuntime: {
      onMessage: {
        addListener: () => {
          browserRegistered = true;
        },
      },
    },
    onReadyMessage: (message, tone) => {
      calls.push({ message, tone });
    },
  });

  assert.equal(registration, 'chrome');
  assert.equal(chromeRegistered, true);
  assert.equal(browserRegistered, false);
  chromeListener({ type: 'auto-organize-suggestion-ready', message: 'Chrome ready' });
  assert.deepEqual(calls, [{ message: 'Chrome ready', tone: 'success' }]);
});

test('registerRuntimeMessageListener 在缺少 chrome 时回退到 browser', () => {
  let browserRegistered = false;
  let browserListener: (message: { type?: string }) => undefined = () => undefined;

  const registration = registerRuntimeMessageListener({
    browserRuntime: {
      onMessage: {
        addListener: (listener) => {
          browserRegistered = true;
          browserListener = listener;
        },
      },
    },
    onReadyMessage: () => undefined,
  });

  assert.equal(registration, 'browser');
  assert.equal(browserRegistered, true);
  assert.equal(browserListener({ type: 'other' }), undefined);
});

test('registerRuntimeMessageListener 在没有 runtime 时返回 none', () => {
  assert.equal(registerRuntimeMessageListener({ onReadyMessage: () => undefined }), 'none');
});

test('openAutoOrganizePage 优先使用 chrome runtime 并读取 lastError', () => {
  let sentMessage: { type: string } | null = null;
  let lastErrorReads = 0;

  openAutoOrganizePage({
    chromeRuntime: {
      sendMessage: (message, callback) => {
        sentMessage = message;
        callback?.();
      },
      get lastError() {
        lastErrorReads += 1;
        return undefined;
      },
    },
    browserRuntime: {
      sendMessage: async () => {
        throw new Error('browser should not be used');
      },
    },
  });

  assert.deepEqual(sentMessage, { type: 'open-auto-organize-page' });
  assert.equal(lastErrorReads, 1);
});

test('openAutoOrganizePage 会回退到 browser runtime 并吞掉 reject', async () => {
  const messages: Array<{ type: string }> = [];

  openAutoOrganizePage({
    browserRuntime: {
      sendMessage: async (message) => {
        messages.push(message);
        throw new Error('unsupported page');
      },
    },
  });

  await Promise.resolve();
  assert.deepEqual(messages, [{ type: 'open-auto-organize-page' }]);
});

test('openAutoOrganizePage 会吞掉 chrome runtime 的同步异常', () => {
  assert.doesNotThrow(() => {
    openAutoOrganizePage({
      chromeRuntime: {
        sendMessage: () => {
          throw new Error('chrome runtime unavailable');
        },
      },
    });
  });
});

test('openAutoOrganizePage chrome runtime 同步异常时会回退到 browser runtime', async () => {
  let browserCalled = false;

  openAutoOrganizePage({
    chromeRuntime: {
      sendMessage: () => {
        throw new Error('chrome runtime unavailable');
      },
    },
    browserRuntime: {
      sendMessage: async () => {
        browserCalled = true;
        return undefined;
      },
    },
  });

  await Promise.resolve();
  assert.equal(browserCalled, true);
});
