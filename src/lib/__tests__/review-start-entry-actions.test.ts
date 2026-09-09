import test from 'node:test';
import assert from 'node:assert/strict';

import { createReviewStartEntryActions } from '../review-start-entry-actions';
import type { BookmarkNode } from '@/core/types/bookmark';
import type { ActionableSuggestion } from '@/core/types/suggestion';

const createSuggestion = (id: string): ActionableSuggestion => ({
  id,
  type: 'rename',
  sourceId: `bookmark-${id}`,
  newName: `Title ${id}`,
  confidence: 1,
  reason: 'test',
  sourceTitle: `Source ${id}`,
  sourceUrl: `https://example.com/${id}`,
  selected: true,
  status: 'pending',
  origin: 'rule',
});

test('createReviewStartEntryActions startFolderReview 会清理建议并更新 scope/stage', async () => {
  let scopeIds = ['old'];
  const stages: string[] = [];
  let cleared = 0;
  const tree: BookmarkNode[] = [{ id: 'tree', title: 'Tree' }];

  const actions = createReviewStartEntryActions({
    clearSuggestions: async () => {
      cleared += 1;
    },
    getSuggestions: async () => [],
    restoreSuggestions: async () => {},
    getTree: async () => tree,
    getScopeIds: () => scopeIds,
    setScopeIds: (next) => {
      scopeIds = next;
    },
    updateReviewStage: (stage) => {
      stages.push(stage);
    },
    prepareFolderReviewStart: ({ tree, scopeIds: nextScopeIds, throwIfAborted }) => {
      assert.deepEqual(tree, [{ id: 'tree', title: 'Tree' }]);
      throwIfAborted?.();
      return { scopeIds: nextScopeIds ?? [], stage: 'folder_review' as const, summary: [] };
    },
    prepareGlobalReviewStart: () => ({ scopeIds: [], stage: 'global_dedupe' as const, summary: { duplicateGroups: 0, duplicateItems: 0, results: [] } }),
    throwIfAborted: () => {},
    pushLog: async () => {
      throw new Error('should not log');
    },
  });

  await actions.startFolderReview(['folder-1']);

  assert.equal(cleared, 1);
  assert.deepEqual(scopeIds, ['folder-1']);
  assert.deepEqual(stages, ['folder_review']);
});

test('createReviewStartEntryActions startFolderReview 遇到 AbortError 会记录取消日志并继续抛出', async () => {
  const logs: Array<{ message: string; level?: string }> = [];
  const actions = createReviewStartEntryActions({
    clearSuggestions: async () => {},
    getSuggestions: async () => [],
    restoreSuggestions: async () => {},
    getTree: async () => [],
    getScopeIds: () => [],
    setScopeIds: () => {},
    updateReviewStage: () => {},
    prepareFolderReviewStart: () => {
      throw new DOMException('stop', 'AbortError');
    },
    prepareGlobalReviewStart: () => ({ scopeIds: [], stage: 'global_dedupe' as const, summary: { duplicateGroups: 0, duplicateItems: 0, results: [] } }),
    throwIfAborted: () => {},
    pushLog: async (message, level) => {
      logs.push({ message, level });
    },
  });

  await assert.rejects(() => actions.startFolderReview(['x']), (error: unknown) => error instanceof DOMException && error.name === 'AbortError');
  assert.deepEqual(logs, [{ message: '已取消整理书签执行', level: 'info' }]);
});

test('createReviewStartEntryActions startFolderReview 准备失败时会恢复原 suggestions', async () => {
  const originalSuggestions = [createSuggestion('s1'), createSuggestion('s2')];
  let currentSuggestions = structuredClone(originalSuggestions);

  const actions = createReviewStartEntryActions({
    clearSuggestions: async () => {
      currentSuggestions = [];
    },
    getSuggestions: async () => currentSuggestions,
    restoreSuggestions: async (next: ActionableSuggestion[]) => {
      currentSuggestions = next;
    },
    getTree: async () => [],
    getScopeIds: () => [],
    setScopeIds: () => {},
    updateReviewStage: () => {},
    prepareFolderReviewStart: () => {
      throw new Error('prepare failed');
    },
    prepareGlobalReviewStart: () => ({ scopeIds: [], stage: 'global_dedupe' as const, summary: { duplicateGroups: 0, duplicateItems: 0, results: [] } }),
    throwIfAborted: () => {},
    pushLog: async () => {},
  });

  await assert.rejects(() => actions.startFolderReview(['x']), /prepare failed/);
  assert.deepEqual(currentSuggestions, originalSuggestions);
});

test('createReviewStartEntryActions startGlobalReview 会复用当前 scope 并更新 stage', async () => {
  const stages: string[] = [];
  let cleared = 0;
  const tree: BookmarkNode[] = [{ id: 'tree', title: 'Tree' }];

  const actions = createReviewStartEntryActions({
    clearSuggestions: async () => {
      cleared += 1;
    },
    getSuggestions: async () => [],
    restoreSuggestions: async () => {},
    getTree: async () => tree,
    getScopeIds: () => ['folder-2'],
    setScopeIds: () => {},
    updateReviewStage: (stage) => {
      stages.push(stage);
    },
    prepareFolderReviewStart: () => ({ scopeIds: [], stage: 'folder_review' as const, summary: [] }),
    prepareGlobalReviewStart: ({ tree, scopeIds }) => {
      assert.deepEqual(tree, [{ id: 'tree', title: 'Tree' }]);
      assert.deepEqual(scopeIds, ['folder-2']);
      return { scopeIds: ['folder-2'], stage: 'global_dedupe' as const, summary: { duplicateGroups: 1, duplicateItems: 2, results: [] } };
    },
    throwIfAborted: () => {},
    pushLog: async () => {
      throw new Error('should not log');
    },
  });

  await actions.startGlobalReview();

  assert.equal(cleared, 1);
  assert.deepEqual(stages, ['global_dedupe']);
});

test('createReviewStartEntryActions startGlobalReview 准备失败时会恢复原 suggestions', async () => {
  const originalSuggestions = [createSuggestion('s1')];
  let currentSuggestions = structuredClone(originalSuggestions);

  const actions = createReviewStartEntryActions({
    clearSuggestions: async () => {
      currentSuggestions = [];
    },
    getSuggestions: async () => currentSuggestions,
    restoreSuggestions: async (next: ActionableSuggestion[]) => {
      currentSuggestions = next;
    },
    getTree: async () => [],
    getScopeIds: () => ['folder-2'],
    setScopeIds: () => {},
    updateReviewStage: () => {},
    prepareFolderReviewStart: () => ({ scopeIds: [], stage: 'folder_review' as const, summary: [] }),
    prepareGlobalReviewStart: () => {
      throw new Error('prepare failed');
    },
    throwIfAborted: () => {},
    pushLog: async () => {},
  });

  await assert.rejects(() => actions.startGlobalReview(), /prepare failed/);
  assert.deepEqual(currentSuggestions, originalSuggestions);
});
