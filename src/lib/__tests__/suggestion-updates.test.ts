import test from 'node:test';
import assert from 'node:assert/strict';

import type { ActionableSuggestion } from '../../core/types/suggestion';
import { updateSuggestionSelection, updateSuggestionTargetFolder } from '../suggestion-updates';

const baseSuggestion: ActionableSuggestion = {
  id: 's1',
  type: 'move',
  sourceId: 'b1',
  newParentId: 'auto-parent',
  confidence: 1,
  reason: 'test',
  sourceTitle: '来源',
  sourceUrl: 'https://a.com',
  selected: true,
  status: 'pending',
  origin: 'ai',
};

test('updateSuggestionSelection 只更新命中的 suggestion', () => {
  const suggestions: ActionableSuggestion[] = [
    baseSuggestion,
    {
      ...baseSuggestion,
      id: 's2',
      selected: false,
      manualTargetParentId: 'manual-2',
      manualTargetParentTitle: '文件夹 2',
    },
  ];

  const next = updateSuggestionSelection(suggestions, 's1', false);

  assert.equal(next[0]?.selected, false);
  assert.equal(next[0]?.manualTargetParentId, undefined);
  assert.equal(next[1]?.selected, false);
  assert.equal(next[1]?.manualTargetParentId, 'manual-2');
  assert.notEqual(next, suggestions);
  assert.notEqual(next[0], suggestions[0]);
  assert.equal(next[1], suggestions[1]);
});

test('updateSuggestionTargetFolder 只更新目标文件夹字段', () => {
  const suggestions: ActionableSuggestion[] = [
    baseSuggestion,
    {
      ...baseSuggestion,
      id: 's2',
      manualTargetParentId: 'old-parent',
      manualTargetParentTitle: '旧文件夹',
    },
  ];

  const next = updateSuggestionTargetFolder(suggestions, 's2', {
    parentId: 'new-parent',
    parentTitle: '新文件夹',
  });

  assert.deepEqual(next[1], {
    ...suggestions[1],
    manualTargetParentId: 'new-parent',
    manualTargetParentTitle: '新文件夹',
  });
  assert.equal(next[0], suggestions[0]);
});

test('updateSuggestionSelection / updateSuggestionTargetFolder 找不到 id 时保持原数组项', () => {
  const suggestions: ActionableSuggestion[] = [baseSuggestion];

  const selectionNext = updateSuggestionSelection(suggestions, 'missing', false);
  const targetNext = updateSuggestionTargetFolder(suggestions, 'missing', {
    parentId: 'new-parent',
    parentTitle: '新文件夹',
  });

  assert.deepEqual(selectionNext, suggestions);
  assert.deepEqual(targetNext, suggestions);
  assert.equal(selectionNext[0], suggestions[0]);
  assert.equal(targetNext[0], suggestions[0]);
});
