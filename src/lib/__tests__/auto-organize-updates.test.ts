import test from 'node:test';
import assert from 'node:assert/strict';

import type { AutoOrganizeSuggestion } from '../../core/types/auto-organize';
import {
  updateAutoOrganizeSuggestionTarget,
  updateAutoOrganizeSuggestionTitle,
} from '../auto-organize-updates';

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

test('updateAutoOrganizeSuggestionTarget 只更新命中的 suggestion', () => {
  const suggestions: AutoOrganizeSuggestion[] = [
    baseSuggestion,
    {
      ...baseSuggestion,
      id: 's2',
      manualParentId: 'old-parent',
      manualParentPath: '根/旧目录',
    },
  ];

  const next = updateAutoOrganizeSuggestionTarget(suggestions, 's1', {
    parentId: 'new-parent',
    parentPath: '根/新目录',
  });

  assert.deepEqual(next[0], {
    ...suggestions[0],
    manualParentId: 'new-parent',
    manualParentPath: '根/新目录',
  });
  assert.equal(next[1], suggestions[1]);
});

test('updateAutoOrganizeSuggestionTitle 只更新命中的 suggestion 标题', () => {
  const suggestions: AutoOrganizeSuggestion[] = [
    baseSuggestion,
    {
      ...baseSuggestion,
      id: 's2',
      manualTitle: '旧自定义标题',
    },
  ];

  const next = updateAutoOrganizeSuggestionTitle(suggestions, 's2', '新自定义标题');

  assert.deepEqual(next[1], {
    ...suggestions[1],
    manualTitle: '新自定义标题',
  });
  assert.equal(next[0], suggestions[0]);
});

test('updateAutoOrganizeSuggestionTarget / Title 找不到 id 时保持原数组项', () => {
  const suggestions: AutoOrganizeSuggestion[] = [baseSuggestion];

  const targetNext = updateAutoOrganizeSuggestionTarget(suggestions, 'missing', {
    parentId: 'new-parent',
    parentPath: '根/新目录',
  });
  const titleNext = updateAutoOrganizeSuggestionTitle(suggestions, 'missing', '新标题');

  assert.deepEqual(targetNext, suggestions);
  assert.deepEqual(titleNext, suggestions);
  assert.equal(targetNext[0], suggestions[0]);
  assert.equal(titleNext[0], suggestions[0]);
});
