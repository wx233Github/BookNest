import test from 'node:test';
import assert from 'node:assert/strict';

import type { AutoOrganizeSuggestion } from '../../core/types/auto-organize';
import { buildAutoOrganizeApplyPlan, buildAutoOrganizeDismissPlan } from '../auto-organize-apply';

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

test('buildAutoOrganizeApplyPlan 优先使用 manual 目录和标题', () => {
  const suggestion: AutoOrganizeSuggestion = {
    ...baseSuggestion,
    manualParentId: 'manual-parent',
    manualParentPath: '根/手动目录',
    manualTitle: '手动标题',
  };

  const plan = buildAutoOrganizeApplyPlan(suggestion, [suggestion]);

  assert.deepEqual(plan, {
    bookmarkId: 'b1',
    targetParentId: 'manual-parent',
    nextTitle: '手动标题',
    shouldUpdateTitle: true,
    recentFolder: {
      id: 'manual-parent',
      path: '根/手动目录',
    },
    logMessage: '已自动把「旧标题」整理到 根/手动目录',
    remainingSuggestions: [],
  });
});

test('buildAutoOrganizeApplyPlan 标题未变化时不更新标题', () => {
  const suggestion: AutoOrganizeSuggestion = {
    ...baseSuggestion,
    suggestedTitle: '旧标题',
  };

  const plan = buildAutoOrganizeApplyPlan(suggestion, [suggestion]);

  assert.equal(plan.shouldUpdateTitle, false);
  assert.equal(plan.nextTitle, '旧标题');
  assert.equal(plan.targetParentId, 'p1');
  assert.equal(plan.logMessage, '已自动把「旧标题」整理到 根/建议目录');
});

test('buildAutoOrganizeApplyPlan 只移除当前 suggestion', () => {
  const suggestions: AutoOrganizeSuggestion[] = [
    baseSuggestion,
    {
      ...baseSuggestion,
      id: 's2',
      bookmarkId: 'b2',
    },
  ];

  const plan = buildAutoOrganizeApplyPlan(baseSuggestion, suggestions);

  assert.deepEqual(plan.remainingSuggestions, [suggestions[1]]);
});

test('buildAutoOrganizeDismissPlan 只移除当前 suggestion', () => {
  const suggestions: AutoOrganizeSuggestion[] = [
    baseSuggestion,
    {
      ...baseSuggestion,
      id: 's2',
      bookmarkId: 'b2',
    },
  ];

  const plan = buildAutoOrganizeDismissPlan(baseSuggestion, suggestions);

  assert.deepEqual(plan.remainingSuggestions, [suggestions[1]]);
});
