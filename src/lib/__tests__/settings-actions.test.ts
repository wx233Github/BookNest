import test from 'node:test';
import assert from 'node:assert/strict';

import { createSettingsActions, type SaveSettingsResult } from '../settings-actions';
import { defaultSettings } from '../dashboard-defaults';
import type { SettingsData } from '../dashboard-types';

test('createSettingsActions 会按顺序保存设置并初始化服务', async () => {
  const calls: Array<{ step: string; value: unknown }> = [];
  const cloned = { ...defaultSettings, cloned: true } as SettingsData & { cloned: true };
  const actions = createSettingsActions({
    clone: (settings) => {
      calls.push({ step: 'clone', value: settings });
      return cloned;
    },
    updateDashboardSettings: (settings) => {
      calls.push({ step: 'updateDashboardSettings', value: settings });
    },
    setConflictStrategy: (strategy) => {
      calls.push({ step: 'setConflictStrategy', value: strategy });
    },
    persistSettings: async (settings) => {
      calls.push({ step: 'persistSettings', value: settings });
    },
    initializeServices: async (settings) => {
      calls.push({ step: 'initializeServices', value: settings });
    },
  });

  const settings: SettingsData = defaultSettings;

  const result = await actions.saveSettings(settings);

  assert.deepEqual(result, { saved: true, serviceInitialized: true });
  assert.deepEqual(calls, [
    { step: 'persistSettings', value: settings },
    { step: 'initializeServices', value: settings },
    { step: 'clone', value: settings },
    { step: 'updateDashboardSettings', value: cloned },
    { step: 'setConflictStrategy', value: 'merge' },
  ]);
});

test('createSettingsActions 持久化失败时返回 saved: false', async () => {
  const calls: string[] = [];
  const error = new Error('persist failed');
  const actions = createSettingsActions({
    updateDashboardSettings: () => {
      calls.push('updateDashboardSettings');
    },
    setConflictStrategy: () => {
      calls.push('setConflictStrategy');
    },
    persistSettings: async () => {
      calls.push('persistSettings');
      throw error;
    },
    initializeServices: async () => {
      calls.push('initializeServices');
    },
  });

  const result = await actions.saveSettings(defaultSettings);

  assert.deepEqual(result, { saved: false, serviceInitialized: false, error });
  assert.deepEqual(calls, ['persistSettings']);
});

test('createSettingsActions 初始化服务失败时返回 saved: true, serviceInitialized: false', async () => {
  const calls: string[] = [];
  const error = new Error('initialize failed');
  const actions = createSettingsActions({
    updateDashboardSettings: () => {
      calls.push('updateDashboardSettings');
    },
    setConflictStrategy: () => {
      calls.push('setConflictStrategy');
    },
    persistSettings: async () => {
      calls.push('persistSettings');
    },
    initializeServices: async () => {
      calls.push('initializeServices');
      throw error;
    },
  });

  const result = await actions.saveSettings(defaultSettings);

  const expected: SaveSettingsResult = { saved: true, serviceInitialized: false, error };
  assert.deepEqual(result, expected);
  assert.deepEqual(calls, ['persistSettings', 'initializeServices', 'updateDashboardSettings', 'setConflictStrategy']);
});

test('createSettingsActions 暴露调试依赖便于回归验证', () => {
  const updateDashboardSettings = () => {};
  const setConflictStrategy = () => {};
  const persistSettings = async () => {};
  const initializeServices = async () => {};

  const actions = createSettingsActions({
    updateDashboardSettings,
    setConflictStrategy,
    persistSettings,
    initializeServices,
  });

  assert.equal(actions.__debug.updateDashboardSettings, updateDashboardSettings);
  assert.equal(actions.__debug.setConflictStrategy, setConflictStrategy);
  assert.equal(actions.__debug.persistSettings, persistSettings);
  assert.equal(actions.__debug.initializeServices, initializeServices);
});
