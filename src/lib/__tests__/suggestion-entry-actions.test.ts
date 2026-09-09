import test from 'node:test';
import assert from 'node:assert/strict';

import { createSuggestionEntryActions } from '../suggestion-entry-actions';
import type { ActionableSuggestion } from '@/core/types/suggestion';

const baseSuggestions: ActionableSuggestion[] = [
  {
    id: 's1',
    type: 'rename',
    sourceId: 'b1',
    newName: 'New title',
    confidence: 1,
    reason: 'rename',
    sourceTitle: 'Old',
    sourceUrl: 'https://old.example.com',
    selected: true,
    status: 'pending',
    origin: 'rule',
  },
  {
    id: 's2',
    type: 'move',
    sourceId: 'b2',
    newParentId: 'folder-2',
    confidence: 1,
    reason: 'move',
    sourceTitle: 'Move',
    sourceUrl: 'https://move.example.com',
    selected: true,
    status: 'pending',
    origin: 'rule',
  },
];

test('createSuggestionEntryActions updateSuggestionSelection 会读写 suggestions', async () => {
  let stored = structuredClone(baseSuggestions);
  const actions = createSuggestionEntryActions({
    getSuggestions: async () => stored,
    setSuggestions: async (next) => {
      stored = next;
    },
    executeApplications: async () => ({ appliedCount: 0, nextSuggestions: [] as ActionableSuggestion[] }),
    applyBookmarkAction: async () => {},
    backupBeforeApply: async () => {},
    pushLog: async () => {},
    now: () => 'now',
  });

  await actions.updateSuggestionSelection('s1', false);

  assert.equal(stored[0].selected, false);
  assert.equal(stored[1].selected, true);
});

test('createSuggestionEntryActions updateSuggestionSelections 会批量写回 suggestions', async () => {
  let stored = structuredClone(baseSuggestions);
  const actions = createSuggestionEntryActions({
    getSuggestions: async () => stored,
    setSuggestions: async (next) => {
      stored = next;
    },
    executeApplications: async () => ({ appliedCount: 0, nextSuggestions: [] as ActionableSuggestion[] }),
    applyBookmarkAction: async () => {},
    backupBeforeApply: async () => {},
    pushLog: async () => {},
    now: () => 'now',
  });

  await actions.updateSuggestionSelections(['s1', 's2'], false);

  assert.equal(stored[0].selected, false);
  assert.equal(stored[1].selected, false);
});

test('createSuggestionEntryActions updateSuggestionTargetFolder 会写回 manual 目标目录', async () => {
  let stored = structuredClone(baseSuggestions);
  const actions = createSuggestionEntryActions({
    getSuggestions: async () => stored,
    setSuggestions: async (next) => {
      stored = next;
    },
    executeApplications: async () => ({ appliedCount: 0, nextSuggestions: [] as ActionableSuggestion[] }),
    applyBookmarkAction: async () => {},
    backupBeforeApply: async () => {},
    pushLog: async () => {},
    now: () => 'now',
  });

  await actions.updateSuggestionTargetFolder('s2', { parentId: 'manual-1', parentTitle: 'Folder' });

  assert.equal(stored[1].manualTargetParentId, 'manual-1');
  assert.equal(stored[1].manualTargetParentTitle, 'Folder');
  assert.equal(stored[0].manualTargetParentId, undefined);
  assert.equal(stored[0].selected, true);
});

test('createSuggestionEntryActions applySuggestions 会执行备份、写回结果并记录日志', async () => {
  let stored = structuredClone(baseSuggestions);
  let backupCount = 0;
  const applied: unknown[] = [];
  const logs: string[] = [];

  const actions = createSuggestionEntryActions({
    getSuggestions: async () => stored,
    setSuggestions: async (next) => {
      stored = next;
    },
    executeApplications: async (payload) => {
      await payload.applyAction({ kind: 'update_title', sourceId: 'b1', payload: { title: 'Done' } });
      return {
        appliedCount: 1,
        nextSuggestions: [{ ...stored[0], status: 'applied' }],
      };
    },
    applyBookmarkAction: async (action) => {
      applied.push(action);
    },
    backupBeforeApply: async () => {
      backupCount += 1;
    },
    pushLog: async (message) => {
      logs.push(message);
    },
    now: () => '2026-04-10T00:00:00.000Z',
  });

  await actions.applySuggestions(['s1'], { backupBeforeApply: true });

  assert.equal(backupCount, 1);
  assert.equal(applied.length, 1);
  assert.equal(stored.length, 1);
  assert.deepEqual(logs, ['已执行 1 条整理建议']);
});

test('createSuggestionEntryActions applySuggestions appliedCount 为 0 时不写回 suggestions 或日志', async () => {
  let stored = structuredClone(baseSuggestions);
  let setCount = 0;
  const logs: string[] = [];

  const actions = createSuggestionEntryActions({
    getSuggestions: async () => stored,
    setSuggestions: async (next) => {
      setCount += 1;
      stored = next;
    },
    executeApplications: async () => ({
      appliedCount: 0,
      nextSuggestions: [{ ...stored[0], status: 'applied' }],
    }),
    applyBookmarkAction: async () => {},
    backupBeforeApply: async () => {},
    pushLog: async (message) => {
      logs.push(message);
    },
    now: () => '2026-04-10T00:00:00.000Z',
  });

  await actions.applySuggestions(['s1']);

  assert.equal(setCount, 0);
  assert.deepEqual(stored, baseSuggestions);
  assert.deepEqual(logs, []);
});

test('createSuggestionEntryActions applySuggestions 成功后写日志失败时不把主流程伪装成失败', async () => {
  let stored = structuredClone(baseSuggestions);

  const actions = createSuggestionEntryActions({
    getSuggestions: async () => stored,
    setSuggestions: async (next) => {
      stored = next;
    },
    executeApplications: async () => ({
      appliedCount: 1,
      nextSuggestions: [{ ...stored[0], status: 'applied' }],
    }),
    applyBookmarkAction: async () => {},
    backupBeforeApply: async () => {},
    pushLog: async (_message, level) => {
      if (level === 'info') {
        throw new Error('log failed');
      }
    },
    now: () => '2026-04-10T00:00:00.000Z',
  });

  await assert.doesNotReject(() => actions.applySuggestions(['s1']));
  assert.equal(stored[0]?.status, 'applied');
});

test('createSuggestionEntryActions 会优先使用注入的更新 helper', async () => {
  let stored = structuredClone(baseSuggestions);
  const calls: string[] = [];

  const actions = createSuggestionEntryActions({
    getSuggestions: async () => stored,
    setSuggestions: async (next) => {
      stored = next;
    },
    executeApplications: async () => ({ appliedCount: 0, nextSuggestions: [] as ActionableSuggestion[] }),
    updateSelection: (suggestions, suggestionId, selected) => {
      calls.push(`selection:${suggestionId}:${selected}`);
      return suggestions.map((item) => item.id === suggestionId ? { ...item, reason: 'selection-helper' } : item);
    },
    updateTargetFolder: (suggestions, suggestionId, payload) => {
      calls.push(`target:${suggestionId}:${payload.parentId}`);
      return suggestions.map((item) => item.id === suggestionId ? { ...item, reason: 'target-helper' } : item);
    },
    applyBookmarkAction: async () => {},
    backupBeforeApply: async () => {},
    pushLog: async () => {},
    now: () => 'now',
  });

  await actions.updateSuggestionSelection('s1', false);
  assert.equal(stored[0].reason, 'selection-helper');

  await actions.updateSuggestionTargetFolder('s2', { parentId: 'manual-1', parentTitle: 'Folder' });
  assert.equal(stored[1].reason, 'target-helper');
  assert.deepEqual(calls, ['selection:s1:false', 'target:s2:manual-1']);
});
