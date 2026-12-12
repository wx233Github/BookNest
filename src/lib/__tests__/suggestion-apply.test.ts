import test from 'node:test';
import assert from 'node:assert/strict';

import type { ActionableSuggestion } from '../../core/types/suggestion';
import {
  buildAppliedSuggestion,
  buildFailedSuggestion,
  buildSkippedSuggestion,
  executeSuggestionApplications,
  getSuggestionApplyAction,
} from '../suggestion-apply';

const baseSuggestion: ActionableSuggestion = {
  id: 's1',
  type: 'rename',
  sourceId: 'b1',
  newName: '新标题',
  confidence: 1,
  reason: 'test',
  sourceTitle: '旧标题',
  sourceUrl: 'https://a.com',
  selected: true,
  status: 'pending',
  origin: 'ai',
};

test('rename suggestion 会解析为 update_title 动作', () => {
  assert.deepEqual(getSuggestionApplyAction(baseSuggestion), {
    kind: 'update_title',
    sourceId: 'b1',
    payload: { title: '新标题' },
  });
});

test('move suggestion 优先使用 manualTargetParentId', () => {
  const suggestion: ActionableSuggestion = {
    ...baseSuggestion,
    type: 'move',
    newName: undefined,
    newParentId: 'auto-parent',
    manualTargetParentId: 'manual-parent',
  };

  assert.deepEqual(getSuggestionApplyAction(suggestion), {
    kind: 'move',
    sourceId: 'b1',
    payload: { parentId: 'manual-parent' },
  });
});

test('move suggestion 带目录草案时会先创建目录再移动', async () => {
  const suggestion: ActionableSuggestion = {
    ...baseSuggestion,
    type: 'move',
    newName: undefined,
    newParentId: undefined,
    manualTargetParentId: undefined,
    draftParentId: 'toolbar_____',
    draftFolderName: '待整理',
    draftFolderPath: '书签栏 / 待整理',
  } as ActionableSuggestion & {
    draftParentId: string;
    draftFolderName: string;
    draftFolderPath: string;
  };

  const actions: Array<{ kind: string; sourceId: string; payload?: Record<string, string> }> = [];

  const result = await executeSuggestionApplications({
    suggestions: [suggestion],
    suggestionIds: ['s1'],
    nowIso: '2026-04-22T10:00:00.000Z',
    applyAction: async (action) => {
      actions.push(action as unknown as { kind: string; sourceId: string; payload?: Record<string, string> });
      if ((action as { kind: string }).kind === 'create_folder') {
        return { parentId: 'created-folder' } as never;
      }
      return undefined as never;
    },
  });

  assert.deepEqual(actions.map((item) => item.kind), ['create_folder', 'move']);
  assert.deepEqual(actions[0]?.payload, {
    parentId: 'toolbar_____',
    title: '待整理',
    path: '书签栏 / 待整理',
  });
  assert.deepEqual(actions[1]?.payload, { parentId: 'created-folder' });
  assert.equal(result.nextSuggestions[0]?.status, 'applied');
});

test('缺少执行参数时返回 null', () => {
  const suggestion: ActionableSuggestion = {
    ...baseSuggestion,
    type: 'move',
    newName: undefined,
    newParentId: undefined,
    manualTargetParentId: undefined,
  };

  assert.equal(getSuggestionApplyAction(suggestion), null);
});

test('buildAppliedSuggestion 会写入 applied 状态与时间', () => {
  const next = buildAppliedSuggestion(baseSuggestion, '2026-04-10T10:00:00.000Z');
  assert.equal(next.status, 'applied');
  assert.equal(next.appliedAt, '2026-04-10T10:00:00.000Z');
  assert.equal(next.errorMessage, undefined);
});

test('buildSkippedSuggestion / buildFailedSuggestion 会写入对应错误信息', () => {
  assert.deepEqual(buildSkippedSuggestion(baseSuggestion), {
    ...baseSuggestion,
    status: 'skipped',
    errorMessage: '缺少可执行参数',
  });

  assert.deepEqual(buildFailedSuggestion(baseSuggestion, new Error('boom')), {
    ...baseSuggestion,
    status: 'failed',
    errorMessage: 'boom',
  });
});

test('executeSuggestionApplications 只更新命中的 suggestion 并保留其他项', async () => {
  const suggestions: ActionableSuggestion[] = [
    baseSuggestion,
    {
      ...baseSuggestion,
      id: 's2',
      sourceId: 'b2',
      type: 'delete',
    },
  ];
  const actions: Array<{ kind: string; sourceId: string }> = [];

  const result = await executeSuggestionApplications({
    suggestions,
    suggestionIds: ['s1'],
    nowIso: '2026-04-10T12:00:00.000Z',
    applyAction: async (action) => {
      actions.push({ kind: action.kind, sourceId: action.sourceId });
    },
  });

  assert.equal(result.appliedCount, 1);
  assert.deepEqual(actions, [{ kind: 'update_title', sourceId: 'b1' }]);
  assert.equal(result.nextSuggestions[0]?.status, 'applied');
  assert.equal(result.nextSuggestions[0]?.appliedAt, '2026-04-10T12:00:00.000Z');
  assert.equal(result.nextSuggestions[1], suggestions[1]);
});

test('executeSuggestionApplications 缺少动作参数时标记 skipped', async () => {
  const suggestions: ActionableSuggestion[] = [
    {
      ...baseSuggestion,
      type: 'move',
      newName: undefined,
      newParentId: undefined,
      manualTargetParentId: undefined,
    },
  ];

  const result = await executeSuggestionApplications({
    suggestions,
    suggestionIds: ['s1'],
    nowIso: '2026-04-10T12:00:00.000Z',
    applyAction: async () => {
      throw new Error('should not run');
    },
  });

  // 跳过的不能算「已执行」
  assert.equal(result.appliedCount, 0);
  assert.equal(result.nextSuggestions[0]?.status, 'skipped');
  assert.equal(result.nextSuggestions[0]?.errorMessage, '缺少可执行参数');
});

test('executeSuggestionApplications 动作失败时标记 failed', async () => {
  const result = await executeSuggestionApplications({
    suggestions: [baseSuggestion],
    suggestionIds: ['s1'],
    nowIso: '2026-04-10T12:00:00.000Z',
    applyAction: async () => {
      throw new Error('boom');
    },
  });

  // 失败的不能算「已执行」
  assert.equal(result.appliedCount, 0);
  assert.equal(result.nextSuggestions[0]?.status, 'failed');
  assert.equal(result.nextSuggestions[0]?.errorMessage, 'boom');
});
