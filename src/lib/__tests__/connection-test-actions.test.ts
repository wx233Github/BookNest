import test from 'node:test';
import assert from 'node:assert/strict';

import { createConnectionTestActions } from '../connection-test-actions';
import { defaultSettings } from '../dashboard-defaults';
import type { SettingsData } from '../dashboard-types';

test('createConnectionTestActions 会转发 WebDAV 测试依赖', async () => {
  const calls: unknown[] = [];
  const actions = createConnectionTestActions({
    networkAdapter: { fetch: async () => new Response() },
    pushLog: async () => {},
    runWebdavTest: async (payload) => {
      calls.push(payload);
      return { ok: true, message: 'ok' };
    },
    runAiTest: async () => ({ ok: true, message: 'ai' }),
  });

  const settings: SettingsData = {
    ...defaultSettings,
    webdav: { ...defaultSettings.webdav, enabled: true },
  };
  const result = await actions.testWebdavConnection(settings);

  assert.deepEqual(result, { ok: true, message: 'ok' });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], {
    settings,
    networkAdapter: { fetch: actions.__debug.networkAdapter.fetch },
    pushLog: actions.__debug.pushLog,
  });
});

test('createConnectionTestActions 会转发 AI 测试依赖', async () => {
  const calls: unknown[] = [];
  const actions = createConnectionTestActions({
    networkAdapter: { fetch: async () => new Response() },
    pushLog: async () => {},
    runWebdavTest: async () => ({ ok: true, message: 'ok' }),
    runAiTest: async (payload) => {
      calls.push(payload);
      return { ok: false, message: 'boom' };
    },
  });

  const settings: SettingsData = {
    ...defaultSettings,
    ai: { ...defaultSettings.ai, provider: 'openai' },
  };
  const result = await actions.testAiConnection(settings);

  assert.deepEqual(result, { ok: false, message: 'boom' });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], {
    settings,
    pushLog: actions.__debug.pushLog,
  });
});
