import test from 'node:test';
import assert from 'node:assert/strict';

import type { AutoOrganizeSuggestion } from '../../core/types/auto-organize';
import type { StorageAdapter } from '../../core/adapters/storage';
import { createAutoOrganizeEntryActions } from '../auto-organize-entry-actions';

const baseSuggestion: AutoOrganizeSuggestion = {
  id: 's1',
  bookmarkId: 'b1',
  bookmarkTitle: '旧标题',
  bookmarkUrl: 'https://a.com',
  suggestedTitle: '建议标题',
  suggestedParentId: 'p1',
  suggestedParentPath: '根/建议目录',
  confidence: 0.9,
  reasons: ['test'],
  status: 'pending',
  createdAt: '2026-04-10T10:00:00.000Z',
};

type AutoOrganizeStorage = Pick<
  StorageAdapter,
  'getAutoOrganizeSuggestions' | 'setAutoOrganizeSuggestions' | 'setAutoOrganizeRecentFolder'
>;

test('createAutoOrganizeEntryActions updateTarget/updateTitle 会写回队列', async () => {
  let queue: AutoOrganizeSuggestion[] = [baseSuggestion];
  const storageAdapter: AutoOrganizeStorage = {
    getAutoOrganizeSuggestions: async () => queue,
    setAutoOrganizeSuggestions: async (next) => {
      queue = next;
    },
    setAutoOrganizeRecentFolder: async () => {},
  };
  const actions = createAutoOrganizeEntryActions({
    storageAdapter,
    updateBookmark: async () => {},
    moveBookmark: async () => {},
    pushLog: async () => {},
  });

  await actions.updateTarget({ suggestionId: 's1', parentId: 'manual', parentPath: '根/手动目录' });
  await actions.updateTitle({ suggestionId: 's1', title: '手动标题' });

  assert.equal(queue[0]?.manualParentId, 'manual');
  assert.equal(queue[0]?.manualParentPath, '根/手动目录');
  assert.equal(queue[0]?.manualTitle, '手动标题');
});

test('createAutoOrganizeEntryActions apply 会执行标题更新、移动、最近目录和日志', async () => {
  let queue: AutoOrganizeSuggestion[] = [{ ...baseSuggestion, manualTitle: '手动标题', manualParentId: 'manual', manualParentPath: '根/手动目录' }];
  const calls: string[] = [];
  const logs: string[] = [];
  const storageAdapter: AutoOrganizeStorage = {
    getAutoOrganizeSuggestions: async () => queue,
    setAutoOrganizeSuggestions: async (next) => {
      queue = next;
      calls.push('setSuggestions');
    },
    setAutoOrganizeRecentFolder: async () => {
      calls.push('setRecentFolder');
    },
  };

  const actions = createAutoOrganizeEntryActions({
    storageAdapter,
    updateBookmark: async () => {
      calls.push('updateBookmark');
    },
    moveBookmark: async () => {
      calls.push('moveBookmark');
    },
    pushLog: async (message) => {
      logs.push(message);
    },
  });

  await actions.apply('s1');

  assert.deepEqual(calls, ['updateBookmark', 'moveBookmark', 'setSuggestions', 'setRecentFolder']);
  assert.equal(queue.length, 0);
  assert.deepEqual(logs, ['已自动把「旧标题」整理到 根/手动目录']);
});

test('createAutoOrganizeEntryActions apply 在最近目录写入失败时仍保留主成功结果', async () => {
  let queue: AutoOrganizeSuggestion[] = [{ ...baseSuggestion, manualTitle: '手动标题', manualParentId: 'manual', manualParentPath: '根/手动目录' }];
  const calls: string[] = [];
  const storageAdapter: AutoOrganizeStorage = {
    getAutoOrganizeSuggestions: async () => queue,
    setAutoOrganizeSuggestions: async (next) => {
      queue = next;
      calls.push('setSuggestions');
    },
    setAutoOrganizeRecentFolder: async () => {
      calls.push('setRecentFolder');
      throw new Error('recent folder failed');
    },
  };

  const actions = createAutoOrganizeEntryActions({
    storageAdapter,
    updateBookmark: async () => {
      calls.push('updateBookmark');
    },
    moveBookmark: async () => {
      calls.push('moveBookmark');
    },
    pushLog: async () => {
      calls.push('pushLog');
    },
  });

  await assert.doesNotReject(() => actions.apply('s1'));

  assert.deepEqual(calls, ['updateBookmark', 'moveBookmark', 'setSuggestions', 'setRecentFolder', 'pushLog']);
  assert.equal(queue.length, 0);
});

test('createAutoOrganizeEntryActions apply 在成功后写日志失败时不把主流程伪装成失败', async () => {
  let queue: AutoOrganizeSuggestion[] = [{ ...baseSuggestion, manualTitle: '手动标题', manualParentId: 'manual', manualParentPath: '根/手动目录' }];
  const calls: string[] = [];
  const storageAdapter: AutoOrganizeStorage = {
    getAutoOrganizeSuggestions: async () => queue,
    setAutoOrganizeSuggestions: async (next) => {
      queue = next;
      calls.push('setSuggestions');
    },
    setAutoOrganizeRecentFolder: async () => {
      calls.push('setRecentFolder');
    },
  };

  const actions = createAutoOrganizeEntryActions({
    storageAdapter,
    updateBookmark: async () => {
      calls.push('updateBookmark');
    },
    moveBookmark: async () => {
      calls.push('moveBookmark');
    },
    pushLog: async () => {
      calls.push('pushLog');
      throw new Error('log failed');
    },
  });

  await assert.doesNotReject(() => actions.apply('s1'));

  assert.deepEqual(calls, ['updateBookmark', 'moveBookmark', 'setSuggestions', 'setRecentFolder', 'pushLog']);
  assert.equal(queue.length, 0);
});

test('createAutoOrganizeEntryActions dismiss 找不到建议时回退首个 pending，命中时移除当前项', async () => {
  let queue: AutoOrganizeSuggestion[] = [baseSuggestion, { ...baseSuggestion, id: 's2', bookmarkId: 'b2' }];
  const storageAdapter: AutoOrganizeStorage = {
    getAutoOrganizeSuggestions: async () => queue,
    setAutoOrganizeSuggestions: async (next) => {
      queue = next;
    },
    setAutoOrganizeRecentFolder: async () => {},
  };
  const actions = createAutoOrganizeEntryActions({
    storageAdapter,
    updateBookmark: async () => {},
    moveBookmark: async () => {},
    pushLog: async () => {},
  });

  await actions.dismiss('missing');
  assert.deepEqual(queue.map((item) => item.id), ['s2']);

  await actions.dismiss('s2');
  assert.deepEqual(queue.map((item) => item.id), []);
});

test('createAutoOrganizeEntryActions 会优先使用注入的 helper functions', async () => {
  let queue: AutoOrganizeSuggestion[] = [baseSuggestion];
  const calls: string[] = [];
  const storageAdapter: AutoOrganizeStorage = {
    getAutoOrganizeSuggestions: async () => queue,
    setAutoOrganizeSuggestions: async (next) => {
      queue = next;
      calls.push('setSuggestions');
    },
    setAutoOrganizeRecentFolder: async () => {
      calls.push('storageRecentFolder');
    },
  };

  const actions = createAutoOrganizeEntryActions({
    storageAdapter,
    getCurrentSuggestion: async () => baseSuggestion,
    saveSuggestionQueue: async (adapter, updater) => {
      queue = updater(await adapter.getAutoOrganizeSuggestions());
      calls.push('saveSuggestionQueue');
    },
    buildApplyPlan: () => ({
      bookmarkId: 'b1',
      shouldUpdateTitle: false,
      nextTitle: 'ignored',
      targetParentId: 'manual-parent',
      recentFolder: { id: 'manual-parent', path: '根/注入目录' },
      remainingSuggestions: [],
      logMessage: 'apply by injected helper',
    }),
    buildDismissPlan: () => ({
      remainingSuggestions: [],
    }),
    updateRecentFolder: async () => {
      calls.push('updateRecentFolder');
    },
    updateBookmark: async () => {
      calls.push('updateBookmark');
    },
    moveBookmark: async () => {
      calls.push('moveBookmark');
    },
    pushLog: async (message) => {
      calls.push(`pushLog:${message}`);
    },
  });

  await actions.updateTitle({ suggestionId: 's1', title: '手动标题' });
  await actions.apply('s1');

  queue = [baseSuggestion];
  await actions.dismiss('s1');

  assert.deepEqual(calls, [
    'saveSuggestionQueue',
    'moveBookmark',
    'setSuggestions',
    'updateRecentFolder',
    'pushLog:apply by injected helper',
    'setSuggestions',
  ]);
  assert.equal(queue.length, 0);
});
