import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { ReviewSuggestionList } from '@/components/review-suggestion-list';
import { Select } from '@/components/ui/select';
import type { ActionableSuggestion } from '@/core/types/suggestion';

const collectElementsByType = (node: unknown, type: unknown, matches: unknown[] = []): unknown[] => {
  if (!node || typeof node !== 'object') {
    return matches;
  }

  if (Array.isArray(node)) {
    node.forEach((child) => collectElementsByType(child, type, matches));
    return matches;
  }

  const element = node as { type?: unknown; props?: { children?: unknown } };
  if (element.type === type) {
    matches.push(element);
  }

  if (element.props?.children) {
    collectElementsByType(element.props.children, type, matches);
  }

  return matches;
};

const treeContainsElementType = (node: unknown, type: unknown): boolean => collectElementsByType(node, type).length > 0;

test('ReviewSuggestionList 把建议动作放进标题层，用户一眼能看懂要做什么', () => {
  const suggestions: ActionableSuggestion[] = [
    {
      id: 'rename-1',
      type: 'rename',
      sourceId: 'b1',
      sourceTitle: '未命名书签',
      sourceUrl: 'https://example.com',
      confidence: 0.96,
      reason: '原标题过长且信息冗余，保留作品编号和演员名更便于检索与统一管理。',
      newName: 'ABW-311 - 八掛うみ',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
  ];

  const markup = renderToStaticMarkup(
    createElement(ReviewSuggestionList, {
      suggestions,
      scopeGroups: [],
      onToggle: () => {},
      onToggleGroup: () => {},
      onTargetFolderChange: () => {},
    })
  );

  assert.match(markup, /ABW-311 - 八掛うみ/);
  assert.match(markup, /line-clamp-2/);
  assert.match(markup, />未命名书签</);
  assert.match(markup, /aria-label="打开 example\.com"/);
  assert.match(markup, /inline-flex h-4 w-4 shrink-0 items-center justify-center text-primary/);
  assert.match(markup, />example\.com</);
  assert.match(markup, /block w-full text-left text-xs leading-5 text-muted-foreground"[^>]*>未命名书签/);
  assert.doesNotMatch(markup, /lucide-chevron-down/);
  assert.doesNotMatch(markup, /建议改成：/);
  assert.doesNotMatch(markup, /原书签名称：/);
  assert.doesNotMatch(markup, /原因：/);
  assert.doesNotMatch(markup, /置信度/);
  assert.match(markup, /<button[^>]*aria-label="切换重命名建议执行状态"/);
  assert.match(markup, /inline-flex h-6 items-center rounded-full border px-2 text-\[10px\] font-semibold/);
  assert.match(markup, /border-transparent bg-primary\/10 text-primary/);
  assert.match(markup, /divide-y divide-border\/70 bg-card/);
});

test('ReviewSuggestionList 会把同一书签的重命名和移动建议合并显示，并展示移动目标', () => {
  const suggestions: ActionableSuggestion[] = [
    {
      id: 'rename-1',
      type: 'rename',
      sourceId: 'b1',
      sourceTitle: '旧标题',
      sourceUrl: 'https://example.com/1',
      confidence: 0.91,
      reason: '标题更清晰',
      newName: '新标题',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
    {
      id: 'move-1',
      type: 'move',
      sourceId: 'b1',
      sourceTitle: '旧标题',
      sourceUrl: 'https://example.com/1',
      confidence: 0.88,
      reason: '应该移动到目标目录',
      newParentId: 'folder-1',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
  ];

  const markup = renderToStaticMarkup(
    createElement(ReviewSuggestionList, {
      suggestions,
      scopeGroups: [{ id: 'other', title: '其他', description: '', options: [{ id: 'folder-1', title: '待整理', count: 1, type: 'folder', parentId: null }] }],
      onToggle: () => {},
      onToggleGroup: () => {},
      onTargetFolderChange: () => {},
    })
  );

  assert.equal((markup.match(/新标题/g) ?? []).length, 1);
  assert.doesNotMatch(markup, /标题更清晰/);
  assert.doesNotMatch(markup, /应该移动到目标目录/);
  assert.doesNotMatch(markup, /重命名<\/span><span> ·/);
  assert.doesNotMatch(markup, /移动<\/span><span> ·/);
  assert.match(markup, /其他 \/ 待整理/);
  assert.match(markup, /切换重命名建议执行状态/);
  assert.match(markup, /切换移动建议执行状态/);
  assert.match(markup, /aria-label="修改其他 \/ 待整理目标文件夹"/);
  assert.doesNotMatch(markup, />更改<\/button>/);
  assert.doesNotMatch(markup, /rounded-xl border-primary\/25 bg-primary\/5/);
});

test('ReviewSuggestionList 不再把当前目录名单独渲染成一行', () => {
  const suggestions: ActionableSuggestion[] = [
    {
      id: 'move-1',
      type: 'move',
      sourceId: 'b1',
      sourceTitle: '旧标题',
      sourceUrl: 'https://example.com/1',
      confidence: 0.88,
      reason: '应该移动到目标目录',
      newParentId: 'folder-1',
      currentParentTitle: 'JAV',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
  ];

  const markup = renderToStaticMarkup(
    createElement(ReviewSuggestionList, {
      suggestions,
      scopeGroups: [{ id: 'other', title: '其他', description: '', options: [{ id: 'folder-1', title: '待整理', count: 1, type: 'folder', parentId: null }] }],
      onToggle: () => {},
      onToggleGroup: () => {},
      onTargetFolderChange: () => {},
    })
  );

  assert.doesNotMatch(markup, />JAV</);
  assert.match(markup, /其他 \/ 待整理/);
});

test('ReviewSuggestionList 能识别递归目录目标，不再错误显示目标文件夹未找到', () => {
  const suggestions: ActionableSuggestion[] = [
    {
      id: 'move-1',
      type: 'move',
      sourceId: 'b1',
      sourceTitle: '旧标题',
      sourceUrl: 'https://example.com/1',
      confidence: 0.88,
      reason: '应该移动到更深层的目录',
      newParentId: 'nested-folder',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
  ];

  const markup = renderToStaticMarkup(
    createElement(ReviewSuggestionList, {
      suggestions,
      scopeGroups: [{
        id: 'other',
        title: '其他',
        description: '',
        options: [
          { id: 'root-2', title: '其他书签', path: '其他书签', count: 1, type: 'root', parentId: null },
          { id: 'folder-1', title: '待整理', path: '其他书签 / 待整理', count: 1, type: 'folder', parentId: 'root-2' },
          { id: 'nested-folder', title: '演员', path: '其他书签 / 待整理 / 演员', count: 1, type: 'folder', parentId: 'folder-1' },
        ],
      }],
      onToggle: () => {},
      onToggleGroup: () => {},
      onTargetFolderChange: () => {},
    })
  );

  assert.match(markup, /待整理 \/ 演员/);
  assert.doesNotMatch(markup, /目标文件夹未找到/);
});

test('ReviewSuggestionList 会显示 move 建议对应的拟创建目录路径', () => {
  const suggestions: ActionableSuggestion[] = [
    {
      id: 'move-1',
      type: 'move',
      sourceId: 'b1',
      sourceTitle: '旧标题',
      sourceUrl: 'https://example.com/1',
      confidence: 0.88,
      reason: '建议集中到演员目录。',
      selected: true,
      status: 'pending',
      origin: 'ai',
      draftParentId: 'folder-1',
      draftFolderName: '深田咏美',
      draftFolderPath: '其他书签 / JAV / 深田咏美',
    } as ActionableSuggestion & {
      draftParentId: string;
      draftFolderName: string;
      draftFolderPath: string;
    },
  ];

  const markup = renderToStaticMarkup(
    createElement(ReviewSuggestionList, {
      suggestions,
      scopeGroups: [],
      onToggle: () => {},
      onToggleGroup: () => {},
      onTargetFolderChange: () => {},
    })
  );

  assert.match(markup, /JAV \/ 深田咏美/);
});

test('ReviewSuggestionList 会让草案目录型 move 与同路径 create_folder 落入同一目标目录分组', () => {
  const suggestions: ActionableSuggestion[] = [
    {
      id: 'move-draft-1',
      type: 'move',
      sourceId: 'bookmark-draft-move',
      sourceTitle: '待移动书签',
      sourceUrl: 'https://example.com/draft-move',
      confidence: 0.9,
      reason: '建议先创建演员目录再移动。',
      selected: true,
      status: 'pending',
      origin: 'ai',
      draftParentId: 'folder-jav',
      draftFolderName: '深田咏美',
      draftFolderPath: '书签栏 / JAV / 深田咏美',
    } as ActionableSuggestion & {
      draftParentId: string;
      draftFolderName: string;
      draftFolderPath: string;
    },
    {
      id: 'create-folder-1',
      type: 'create_folder',
      sourceId: 'draft-folder-1',
      sourceTitle: '深田咏美',
      sourceUrl: 'https://example.com/create-folder',
      confidence: 0.87,
      reason: '建议创建演员目录。',
      selected: true,
      status: 'pending',
      origin: 'ai',
      draftParentId: 'folder-jav',
      draftFolderName: '深田咏美',
      draftFolderPath: '书签栏 / JAV / 深田咏美',
    } as ActionableSuggestion & {
      draftParentId: string;
      draftFolderName: string;
      draftFolderPath: string;
    },
  ];

  const tree = ReviewSuggestionList({
    suggestions,
    scopeGroups: [{
      id: 'toolbar',
      title: '书签栏',
      description: '',
      options: [
        { id: 'folder-jav', title: 'JAV', path: '书签栏 / JAV', count: 2, type: 'folder', parentId: 'toolbar-root' },
      ],
    }],
    onToggle: () => {},
    onToggleGroup: () => {},
    onTargetFolderChange: () => {},
  });
  const markup = renderToStaticMarkup(tree);
  const selects = collectElementsByType(tree, Select) as Array<{ props: { value?: string } }>;

  assert.equal((markup.match(/data-bucket-kind="target-folder"/g) ?? []).length, 1);
  assert.match(markup, /data-bucket-key="target-draft-parent:folder-jav:书签栏 \/ JAV \/ 深田咏美"/);
  assert.equal(selects.length, 1);
  assert.equal(selects[0].props.value, 'folder-jav');
});

test('ReviewSuggestionList 会按目标文件夹位置构造分组，并保留单独的删除分组', () => {
  const suggestions: ActionableSuggestion[] = [
    {
      id: 'move-1',
      type: 'move',
      sourceId: 'b1',
      sourceTitle: 'IPX-580',
      sourceUrl: 'https://javbus.com/1',
      confidence: 0.9,
      reason: '建议移动',
      newParentId: 'folder-jav-actor',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
    {
      id: 'move-2',
      type: 'move',
      sourceId: 'b2',
      sourceTitle: 'IPX-534',
      sourceUrl: 'https://javbus.com/2',
      confidence: 0.88,
      reason: '建议移动',
      newParentId: 'folder-jav-actor',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
    {
      id: 'delete-1',
      type: 'delete',
      sourceId: 'b3',
      sourceTitle: '失效链接',
      sourceUrl: 'https://javbus.com/3',
      confidence: 0.73,
      reason: '建议删除',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
  ];

  const markup = renderToStaticMarkup(
    createElement(ReviewSuggestionList, {
      suggestions,
      scopeGroups: [{
        id: 'toolbar',
        title: '书签栏',
        description: '',
        options: [{ id: 'folder-jav-actor', title: '深田咏美', path: '书签栏 / JAV / 深田咏美', count: 2, type: 'folder', parentId: 'folder-jav' }],
      }],
      onToggle: () => {},
      onToggleGroup: () => {},
      onTargetFolderChange: () => {},
    })
  );

  assert.equal((markup.match(/data-bucket-kind="target-folder"/g) ?? []).length, 1);
  assert.equal((markup.match(/data-bucket-kind="delete"/g) ?? []).length, 1);
  assert.match(markup, /data-bucket-key="target-id:folder-jav-actor"/);
  assert.match(markup, /删除项/);
  assert.equal((markup.match(/<a[^>]*href="https:\/\/javbus\.com\//g) ?? []).length, 3);
});

test('ReviewSuggestionList 会把纯 rename 建议保留为独立目标分组，不会落入删除项分组', () => {
  const suggestions: ActionableSuggestion[] = [
    {
      id: 'rename-only-1',
      type: 'rename',
      sourceId: 'rename-only-bookmark',
      sourceTitle: '原标题',
      sourceUrl: 'https://example.com/rename-only',
      confidence: 0.95,
      reason: '标题更清晰。',
      newName: '新标题',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
    {
      id: 'delete-1',
      type: 'delete',
      sourceId: 'delete-bookmark',
      sourceTitle: '失效链接',
      sourceUrl: 'https://example.com/delete',
      confidence: 0.7,
      reason: '建议删除。',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
  ];

  const markup = renderToStaticMarkup(
    createElement(ReviewSuggestionList, {
      suggestions,
      scopeGroups: [],
      onToggle: () => {},
      onToggleGroup: () => {},
      onTargetFolderChange: () => {},
    })
  );

  assert.equal((markup.match(/data-bucket-kind="delete"/g) ?? []).length, 1);
  assert.equal((markup.match(/data-bucket-kind="rename"/g) ?? []).length, 1);
  assert.match(markup, /<div class="text-sm font-semibold leading-5 text-foreground">重命名<\/div>/);
  assert.doesNotMatch(markup, /text-\[11px\] font-semibold uppercase tracking-\[0\.04em\] text-muted-foreground">重命名/);
  assert.doesNotMatch(markup, /1 条书签/);
  assert.match(markup, /新标题/);
  assert.match(markup, /删除项/);
  assert.doesNotMatch(markup, /目标位置待确认/);
});

test('ReviewSuggestionList 在目标目录无法解析时会进入“目标位置待确认”保底分组', () => {
  const suggestions: ActionableSuggestion[] = [
    {
      id: 'move-unknown-target',
      type: 'move',
      sourceId: 'b-unknown',
      sourceTitle: '待确认目标的书签',
      sourceUrl: 'https://example.com/unknown',
      confidence: 0.81,
      reason: '需要先确认目标位置',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
  ];

  const markup = renderToStaticMarkup(
    createElement(ReviewSuggestionList, {
      suggestions,
      scopeGroups: [],
      onToggle: () => {},
      onToggleGroup: () => {},
      onTargetFolderChange: () => {},
    })
  );

  assert.match(markup, /data-bucket-kind="target-folder"/);
  assert.match(markup, /data-bucket-key="target-unresolved:b-unknown"/);
  assert.match(markup, /目标位置待确认/);
  assert.doesNotMatch(markup, /data-bucket-key="target:"/);
});

test('ReviewSuggestionList 对相同 target id 的不同展示 label 仍归同一个分组', () => {
  const suggestions: ActionableSuggestion[] = [
    {
      id: 'move-manual-1',
      type: 'move',
      sourceId: 'b-manual-1',
      sourceTitle: '书签 1',
      sourceUrl: 'https://example.com/manual-1',
      confidence: 0.92,
      reason: '手动改过目录显示文案 A',
      newParentId: 'folder-shared',
      manualTargetParentId: 'folder-shared',
      manualTargetParentTitle: '自定义路径 A',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
    {
      id: 'move-manual-2',
      type: 'move',
      sourceId: 'b-manual-2',
      sourceTitle: '书签 2',
      sourceUrl: 'https://example.com/manual-2',
      confidence: 0.9,
      reason: '手动改过目录显示文案 B',
      newParentId: 'folder-shared',
      manualTargetParentId: 'folder-shared',
      manualTargetParentTitle: '自定义路径 B',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
  ];

  const markup = renderToStaticMarkup(
    createElement(ReviewSuggestionList, {
      suggestions,
      scopeGroups: [{
        id: 'toolbar',
        title: '书签栏',
        description: '',
        options: [{ id: 'folder-shared', title: '共享目录', path: '书签栏 / 共享目录', count: 2, type: 'folder', parentId: 'toolbar-root' }],
      }],
      onToggle: () => {},
      onToggleGroup: () => {},
      onTargetFolderChange: () => {},
    })
  );

  assert.equal((markup.match(/data-bucket-kind="target-folder"/g) ?? []).length, 1);
  assert.equal((markup.match(/data-bucket-key="target-id:folder-shared"/g) ?? []).length, 1);
});

test('ReviewSuggestionList 对不同失效目标 id 不会因为 fallback label 相同而合并分组', () => {
  const suggestions: ActionableSuggestion[] = [
    {
      id: 'move-missing-1',
      type: 'move',
      sourceId: 'b-missing-1',
      sourceTitle: '失效目标 1',
      sourceUrl: 'https://example.com/missing-1',
      confidence: 0.84,
      reason: '目标目录 id 已失效 1',
      newParentId: 'missing-folder-1',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
    {
      id: 'move-missing-2',
      type: 'move',
      sourceId: 'b-missing-2',
      sourceTitle: '失效目标 2',
      sourceUrl: 'https://example.com/missing-2',
      confidence: 0.83,
      reason: '目标目录 id 已失效 2',
      newParentId: 'missing-folder-2',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
  ];

  const markup = renderToStaticMarkup(
    createElement(ReviewSuggestionList, {
      suggestions,
      scopeGroups: [],
      onToggle: () => {},
      onToggleGroup: () => {},
      onTargetFolderChange: () => {},
    })
  );

  assert.equal((markup.match(/data-bucket-kind="target-folder"/g) ?? []).length, 2);
  assert.match(markup, /data-bucket-key="target-unresolved:missing-folder-1"/);
  assert.match(markup, /data-bucket-key="target-unresolved:missing-folder-2"/);
});

test('ReviewSuggestionList 把目标目录选择器提到分组头，而不是每条条目底部', () => {
  const suggestions: ActionableSuggestion[] = [
    {
      id: 'move-1',
      type: 'move',
      sourceId: 'b1',
      sourceTitle: 'IPX-580',
      sourceUrl: 'https://javbus.com/1',
      confidence: 0.9,
      reason: '建议移动',
      newParentId: 'folder-jav-actor',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
  ];

  const tree = ReviewSuggestionList({
    suggestions,
    scopeGroups: [{
      id: 'toolbar',
      title: '书签栏',
      description: '',
      options: [{ id: 'folder-jav-actor', title: '深田咏美', path: '书签栏 / JAV / 深田咏美', count: 1, type: 'folder', parentId: 'folder-jav' }],
    }],
    onToggle: () => {},
    onToggleGroup: () => {},
    onTargetFolderChange: () => {},
  });
  const markup = renderToStaticMarkup(tree);
  const selects = collectElementsByType(tree, Select) as Array<{ props: { value?: string } }>;

  assert.match(markup, /JAV \/ 深田咏美/);
  assert.equal(selects.length, 1);
  assert.equal(selects[0].props.value, 'folder-jav-actor');
});

test('ReviewSuggestionList 在组头修改目标目录时会覆盖整组所有 move 条目', () => {
  const targetCalls: Array<{ suggestionId: string; payload: { parentId: string; parentTitle: string } }> = [];
  const suggestions: ActionableSuggestion[] = [
    {
      id: 'move-1',
      type: 'move',
      sourceId: 'b1',
      sourceTitle: 'IPX-580',
      sourceUrl: 'https://javbus.com/1',
      confidence: 0.9,
      reason: '建议移动',
      newParentId: 'folder-jav-actor',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
    {
      id: 'move-2',
      type: 'move',
      sourceId: 'b2',
      sourceTitle: 'IPX-534',
      sourceUrl: 'https://javbus.com/2',
      confidence: 0.88,
      reason: '建议移动',
      newParentId: 'folder-jav-actor',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
  ];

  const tree = ReviewSuggestionList({
    suggestions,
    scopeGroups: [{
      id: 'toolbar',
      title: '书签栏',
      description: '',
      options: [
        { id: 'folder-jav-actor', title: '深田咏美', path: '书签栏 / JAV / 深田咏美', count: 2, type: 'folder', parentId: 'folder-jav' },
        { id: 'folder-jav-star', title: '三上悠亚', path: '书签栏 / JAV / 三上悠亚', count: 2, type: 'folder', parentId: 'folder-jav' },
      ],
    }],
    onToggle: () => {},
    onToggleGroup: () => {},
    onTargetFolderChange: (suggestionId, payload) => {
      targetCalls.push({ suggestionId, payload });
    },
  });

  const selects = collectElementsByType(tree, Select) as Array<{ props: { onValueChange?: (value: string) => void } }>;
  assert.equal(selects.length, 1);
  assert.ok(selects[0].props.onValueChange);

  selects[0].props.onValueChange?.('folder-jav-star');

  assert.deepEqual(targetCalls, [
    { suggestionId: 'move-1', payload: { parentId: 'folder-jav-star', parentTitle: '书签栏 / JAV / 三上悠亚' } },
    { suggestionId: 'move-2', payload: { parentId: 'folder-jav-star', parentTitle: '书签栏 / JAV / 三上悠亚' } },
  ]);
});

test('ReviewSuggestionList 对纯 create_folder 分组不渲染组头目标目录选择器', () => {
  const suggestions: ActionableSuggestion[] = [
    {
      id: 'create-folder-1',
      type: 'create_folder',
      sourceId: 'draft-folder-1',
      sourceTitle: '深田咏美',
      sourceUrl: 'https://example.com/draft-folder',
      confidence: 0.87,
      reason: '建议创建演员目录。',
      selected: true,
      status: 'pending',
      origin: 'ai',
      draftParentId: 'folder-jav',
      draftFolderName: '深田咏美',
      draftFolderPath: '书签栏 / JAV / 深田咏美',
    } as ActionableSuggestion & {
      draftParentId: string;
      draftFolderName: string;
      draftFolderPath: string;
    },
  ];

  const tree = ReviewSuggestionList({
    suggestions,
    scopeGroups: [{
      id: 'toolbar',
      title: '书签栏',
      description: '',
      options: [
        { id: 'folder-jav', title: 'JAV', path: '书签栏 / JAV', count: 1, type: 'folder', parentId: 'toolbar-root' },
        { id: 'folder-jav-actor', title: '深田咏美', path: '书签栏 / JAV / 深田咏美', count: 1, type: 'folder', parentId: 'folder-jav' },
      ],
    }],
    onToggle: () => {},
    onToggleGroup: () => {},
    onTargetFolderChange: () => {},
  });
  const markup = renderToStaticMarkup(tree);
  const selects = collectElementsByType(tree, Select);

  assert.match(markup, /书签栏 \/ JAV \/ 深田咏美/);
  assert.equal(selects.length, 0);
});

test('ReviewSuggestionList 的分组折叠只靠视觉状态，不显示展开收起文案', () => {
  const suggestions: ActionableSuggestion[] = [
    {
      id: 'move-1',
      type: 'move',
      sourceId: 'b1',
      sourceTitle: 'IPX-580',
      sourceUrl: 'https://javbus.com/1',
      confidence: 0.9,
      reason: '建议移动',
      newParentId: 'folder-jav-actor',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
  ];

  const markup = renderToStaticMarkup(
    createElement(ReviewSuggestionList, {
      suggestions,
      scopeGroups: [{
        id: 'toolbar',
        title: '书签栏',
        description: '',
        options: [{ id: 'folder-jav-actor', title: '深田咏美', path: '书签栏 / JAV / 深田咏美', count: 1, type: 'folder', parentId: 'folder-jav' }],
      }],
      onToggle: () => {},
      onToggleGroup: () => {},
      onTargetFolderChange: () => {},
    })
  );

  assert.match(markup, /<details[^>]*open=""/);
  assert.match(markup, /<summary[^>]*>/);
  assert.match(markup, /\[&amp;::-webkit-details-marker\]:hidden/);
  assert.match(markup, /group-open:rotate-90/);
  assert.doesNotMatch(markup, /展开/);
  assert.doesNotMatch(markup, /收起/);
  assert.doesNotMatch(markup, />详情</);
});

test('ReviewSuggestionList 让 summary 成为 details 的直接子元素，避免浏览器生成默认详情标题', () => {
  const suggestions: ActionableSuggestion[] = [
    {
      id: 'move-1',
      type: 'move',
      sourceId: 'b1',
      sourceTitle: 'IPX-580',
      sourceUrl: 'https://javbus.com/1',
      confidence: 0.9,
      reason: '建议移动',
      newParentId: 'folder-jav-actor',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
  ];

  const markup = renderToStaticMarkup(
    createElement(ReviewSuggestionList, {
      suggestions,
      scopeGroups: [{
        id: 'toolbar',
        title: '书签栏',
        description: '',
        options: [{ id: 'folder-jav-actor', title: '深田咏美', path: '书签栏 / JAV / 深田咏美', count: 1, type: 'folder', parentId: 'folder-jav' }],
      }],
      onToggle: () => {},
      onToggleGroup: () => {},
      onTargetFolderChange: () => {},
    })
  );

  assert.match(markup, /<details[^>]*open=""><summary/);
  assert.doesNotMatch(markup, /<details[^>]*open=""><div[^>]*><summary/);
});

test('ReviewSuggestionList 把组头目录选择器放在 summary 外，避免折叠触发区包住选择器', () => {
  const suggestions: ActionableSuggestion[] = [
    {
      id: 'move-1',
      type: 'move',
      sourceId: 'b1',
      sourceTitle: 'IPX-580',
      sourceUrl: 'https://javbus.com/1',
      confidence: 0.9,
      reason: '建议移动',
      newParentId: 'folder-jav-actor',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
  ];

  const tree = ReviewSuggestionList({
    suggestions,
    scopeGroups: [{
      id: 'toolbar',
      title: '书签栏',
      description: '',
      options: [{ id: 'folder-jav-actor', title: '深田咏美', path: '书签栏 / JAV / 深田咏美', count: 1, type: 'folder', parentId: 'folder-jav' }],
    }],
    onToggle: () => {},
    onToggleGroup: () => {},
    onTargetFolderChange: () => {},
  });

  const summaries = collectElementsByType(tree, 'summary') as Array<{ props?: { children?: unknown } }>;
  const selects = collectElementsByType(tree, Select);

  assert.equal(summaries.length, 1);
  assert.equal(selects.length, 1);
  assert.equal(treeContainsElementType(summaries[0]?.props?.children, Select), false);
});

test('ReviewSuggestionList 对相同 target id 的分组头展示使用与当前 identity 一致的稳定目录文案', () => {
  const suggestions: ActionableSuggestion[] = [
    {
      id: 'move-manual-1',
      type: 'move',
      sourceId: 'b-manual-1',
      sourceTitle: '书签 1',
      sourceUrl: 'https://example.com/manual-1',
      confidence: 0.92,
      reason: '手动改过目录显示文案 A',
      newParentId: 'folder-shared',
      manualTargetParentId: 'folder-shared',
      manualTargetParentTitle: '自定义路径 A',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
    {
      id: 'move-manual-2',
      type: 'move',
      sourceId: 'b-manual-2',
      sourceTitle: '书签 2',
      sourceUrl: 'https://example.com/manual-2',
      confidence: 0.9,
      reason: '手动改过目录显示文案 B',
      newParentId: 'folder-shared',
      manualTargetParentId: 'folder-shared',
      manualTargetParentTitle: '自定义路径 B',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
  ];

  const markup = renderToStaticMarkup(
    createElement(ReviewSuggestionList, {
      suggestions,
      scopeGroups: [{
        id: 'toolbar',
        title: '书签栏',
        description: '',
        options: [{ id: 'folder-shared', title: '共享目录', path: '书签栏 / 共享目录', count: 2, type: 'folder', parentId: 'toolbar-root' }],
      }],
      onToggle: () => {},
      onToggleGroup: () => {},
      onTargetFolderChange: () => {},
    })
  );

  assert.match(markup, /共享目录/);
  assert.doesNotMatch(markup, /自定义路径 A/);
  assert.doesNotMatch(markup, /自定义路径 B/);
});
