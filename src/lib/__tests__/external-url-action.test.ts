import test from 'node:test';
import assert from 'node:assert/strict';

import { createExternalUrlAction } from '../external-url-action';

test('createExternalUrlAction 非 http/https 直接报错', async () => {
  const action = createExternalUrlAction();
  await assert.rejects(() => action.open('chrome://bookmarks'), /仅支持打开 http 或 https 链接/);
});

test('createExternalUrlAction 优先走 browser runtime', async () => {
  let sent = '';
  const action = createExternalUrlAction({
    browserRuntime: {
      sendMessage: async (message) => {
        sent = message.url;
        return { ok: true };
      },
    },
  });

  await action.open('https://a.com');
  assert.equal(sent, 'https://a.com');
});

test('createExternalUrlAction browser 返回错误时直接抛出', async () => {
  const action = createExternalUrlAction({
    browserRuntime: {
      sendMessage: async () => ({ ok: false, error: 'boom' }),
    },
  });

  await assert.rejects(() => action.open('https://a.com'), /boom/);
});

test('createExternalUrlAction browser 不可用时回退 chrome runtime', async () => {
  let sent = '';
  const chromeRuntime = {
    sendMessage: (message: { type: string; url: string }, callback: (result: { ok?: boolean; error?: string } | null) => void) => {
      sent = message.url;
      callback({ ok: true });
    },
  };
  const action = createExternalUrlAction({ chromeRuntime });

  await action.open('https://b.com');
  assert.equal(sent, 'https://b.com');
});

test('createExternalUrlAction chrome lastError 时抛出对应错误', async () => {
  const chromeRuntime = {
    lastError: { message: 'last-error' },
    sendMessage: (_message: { type: string; url: string }, callback: (result: { ok?: boolean; error?: string } | null) => void) => {
      callback(null);
    },
  };
  const action = createExternalUrlAction({ chromeRuntime });

  await assert.rejects(() => action.open('https://b.com'), /last-error/);
});

test('createExternalUrlAction 全部失败时抛统一错误', async () => {
  const action = createExternalUrlAction({
    browserRuntime: {
      sendMessage: async () => null,
    },
    chromeRuntime: {
      sendMessage: (_message: { type: string; url: string }, callback: (result: { ok?: boolean; error?: string } | null) => void) => {
        callback(null);
      },
    },
  });

  await assert.rejects(() => action.open('https://c.com'), /后台未能接管外链打开/);
});
