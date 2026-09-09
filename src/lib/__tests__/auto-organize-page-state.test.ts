import test from 'node:test';
import assert from 'node:assert/strict';

import {
  syncAutoOrganizeSuggestionsAfterApply,
  syncAutoOrganizeSuggestionsAfterDismiss,
  syncAutoOrganizeSuggestionsAfterTargetChange,
  syncAutoOrganizeSuggestionsAfterTitleChange,
} from '../auto-organize-page-state';
import type { AutoOrganizeSuggestion } from '@/core/types/auto-organize';

const baseSuggestion: AutoOrganizeSuggestion = {
  id: 's1',
  bookmarkId: 'b1',
  bookmarkTitle: '旧标题',
  bookmarkUrl: 'https://example.com',
  suggestedTitle: '建议标题',
  suggestedParentId: 'p1',
  suggestedParentPath: '根/建议目录',
  confidence: 0.9,
  reasons: ['test'],
  status: 'pending',
  createdAt: '2026-04-18T00:00:00.000Z',
};

test('syncAutoOrganizeSuggestionsAfterTargetChange 会同步当前列表中的目录选择', () => {
  const result = syncAutoOrganizeSuggestionsAfterTargetChange({
    suggestions: [baseSuggestion],
    payload: { suggestionId: 's1', parentId: 'manual', parentPath: '根/手动目录' },
  });

  assert.equal(result[0]?.manualParentId, 'manual');
  assert.equal(result[0]?.manualParentPath, '根/手动目录');
});

test('syncAutoOrganizeSuggestionsAfterTitleChange 会同步当前列表中的手动标题', () => {
  const result = syncAutoOrganizeSuggestionsAfterTitleChange({
    suggestions: [baseSuggestion],
    payload: { suggestionId: 's1', title: '手动标题' },
  });

  assert.equal(result[0]?.manualTitle, '手动标题');
});

test('syncAutoOrganizeSuggestionsAfterApply 会同步移除已处理建议', () => {
  const result = syncAutoOrganizeSuggestionsAfterApply({
    suggestions: [
      { ...baseSuggestion, manualParentId: 'manual', manualParentPath: '根/手动目录', manualTitle: '手动标题' },
      { ...baseSuggestion, id: 's2', bookmarkId: 'b2' },
    ],
    suggestionId: 's1',
  });

  assert.deepEqual(result.map((item) => item.id), ['s2']);
});

test('syncAutoOrganizeSuggestionsAfterDismiss 会按当前 pending 建议同步移除列表项', () => {
  const result = syncAutoOrganizeSuggestionsAfterDismiss({
    suggestions: [baseSuggestion, { ...baseSuggestion, id: 's2', bookmarkId: 'b2' }],
    suggestionId: 'missing',
  });

  assert.deepEqual(result.map((item) => item.id), ['s2']);
});
