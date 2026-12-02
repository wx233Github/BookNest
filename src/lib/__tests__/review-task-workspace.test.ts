import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { resolveScopeSelectionAfterChildToggle } from '@/components/review-scope-picker';

import { ReviewTaskWorkspace } from '@/components/review-task-workspace';

test('ReviewTaskWorkspace 使用移动端紧凑选择区和固定底部开始栏', () => {
  const markup = renderToStaticMarkup(createElement(ReviewTaskWorkspace, {
    groups: [{
      id: 'toolbar',
      title: '默认分组',
      description: '默认分组描述',
      options: [{ id: 'root', title: '全部书签', count: 1, type: 'root', parentId: null }],
    }],
    selectedScopeIds: ['root'],
    onScopeChange: () => {},
    scopeState: 'ready',
    onRetryScopeLoad: () => {},
    tasks: {
      brokenLinks: false,
      duplicateBookmarks: false,
      organizeBookmarks: false,
    },
    onTasksChange: () => {},
    onSubmit: () => {},
    onCancel: () => {},
    executionState: null,
    loading: false,
  }));

  assert.doesNotMatch(markup, /先选要处理的书签范围，再选择本次要执行的任务/);
  assert.doesNotMatch(markup, /border-primary\/15 bg-primary\/8 px-3 py-2 text-xs/);
  assert.doesNotMatch(markup, /relative flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-background shadow-sm/);
  assert.match(markup, /flex h-full min-h-0 flex-col gap-2/);
  assert.match(markup, /选择书签/);
  assert.match(markup, /全选|取消全选/);
  assert.doesNotMatch(markup, /已选全部|已选 \d+ 项/);
  assert.doesNotMatch(markup, /选择文件夹/);
  assert.match(markup, /min-h-0 flex-1 overflow-y-auto overscroll-contain/);
  assert.doesNotMatch(markup, /max-h-\[38dvh\]/);
  assert.match(markup, /scrollbar-width:thin/);
  assert.match(markup, /选择任务/);
  assert.doesNotMatch(markup, /选择任务<\/div><div class="text-xs text-muted-foreground">已选 \d+ 项/);
  assert.match(markup, /rounded-xl border border-border\/75 bg-card shadow-\[0_-4px_14px_rgba\(15,23,42,0\.04\)\]/);
  assert.match(markup, /选择任务/);
  assert.match(markup, /开始执行/);
  assert.match(markup, /class="[^"]*h-10 w-full rounded-xl px-4 text-sm font-semibold transition-colors[^"]*"/);
  assert.doesNotMatch(markup, /rounded-xl border border-border\/75 bg-card p-2/);
  assert.match(markup, /flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm/);
  assert.match(markup, /rounded-\[5px\] border/);
  assert.doesNotMatch(markup, /rounded-xl border border-border\/80 bg-card p-2/);
  assert.doesNotMatch(markup, /rounded-xl bg-card p-2/);
  assert.doesNotMatch(markup, /bg-background text-primary/);
  assert.doesNotMatch(markup, /bg-background text-foreground\/92/);
  assert.doesNotMatch(markup, /rounded-md border border-border bg-muted\/35/);
  assert.doesNotMatch(markup, /min-h-14/);
  assert.doesNotMatch(markup, /border-t border-border\/75 bg-card\/94 px-2.5 py-1.5/);
  assert.match(markup, /选择任务/);
  assert.match(markup, /开始执行/);
  assert.match(markup, /选择书签/);
  assert.doesNotMatch(markup, /选择任务<\/div><div class="text-xs text-muted-foreground">已选 \d+ 项/);
  assert.match(markup, /选择任务/);
  assert.match(markup, /开始执行/);
  assert.doesNotMatch(markup, /选择任务<\/div>\s*<div class=".*?rounded-xl border border-border\/75 bg-card shadow-\[0_-4px_14px_rgba\(15,23,42,0\.04\)\]">\s*<button[^>]*>\s*<svg[^>]*>.*?开始执行/s);
  assert.match(markup, /检测失效链接/);
  assert.match(markup, /检测重复书签/);
  assert.match(markup, /整理书签/);
  assert.doesNotMatch(markup, /发现打不开的链接|选择每组保留项|生成移动和命名建议/);
  assert.match(markup, /开始执行/);
  assert.doesNotMatch(markup, /先选择范围|再选择任务|将执行 \d+ 项任务/);
});

test('ReviewTaskWorkspace 全选根范围后给子文件夹继承选中反馈', () => {
  const markup = renderToStaticMarkup(createElement(ReviewTaskWorkspace, {
    groups: [{
      id: 'toolbar',
      title: '默认分组',
      description: '默认分组描述',
      options: [
        { id: 'root', title: '全部书签', count: 3, type: 'root', parentId: null },
        { id: 'child-1', title: '学习', count: 1, type: 'folder', parentId: 'root', path: '全部书签 / 学习' },
        { id: 'child-2', title: '游戏', count: 2, type: 'folder', parentId: 'root', path: '全部书签 / 游戏' },
      ],
    }],
    selectedScopeIds: ['root'],
    onScopeChange: () => {},
    scopeState: 'ready',
    onRetryScopeLoad: () => {},
    tasks: {
      brokenLinks: false,
      duplicateBookmarks: false,
      organizeBookmarks: false,
    },
    onTasksChange: () => {},
    onSubmit: () => {},
    onCancel: () => {},
    executionState: null,
    loading: false,
  }));

  assert.match(markup, /取消全选/);
  assert.doesNotMatch(markup, /已选全部|已选 \d+ 项|选择文件夹/);
  assert.doesNotMatch(markup, /含子项|包含全部子文件夹|已包含/);
  assert.doesNotMatch(markup, /bg-primary\/\[0\.035\]/);
  assert.doesNotMatch(markup, /hover:bg-primary\/\[0\.04\]/);
  assert.match(markup, /h-3.5 w-3.5/);
});

test('ReviewTaskWorkspace 根节点已选时点击子节点会切换成该根下的显式多选范围', () => {
  assert.deepEqual(
    resolveScopeSelectionAfterChildToggle({
      selectedIds: ['root'],
      rootId: 'root',
      childId: 'child-1',
      siblingChildIds: ['child-1', 'child-2'],
    }),
    ['child-1', 'child-2']
  );
});

test('ReviewTaskWorkspace 已选子节点时点击兄弟节点会追加该兄弟节点', () => {
  assert.deepEqual(
    resolveScopeSelectionAfterChildToggle({
      selectedIds: ['child-1'],
      rootId: 'root',
      childId: 'child-2',
      siblingChildIds: ['child-1', 'child-2'],
    }),
    ['child-1', 'child-2']
  );
});

test('ReviewTaskWorkspace 从一个根切到子节点时不会影响其他根的选择', () => {
  assert.deepEqual(
    resolveScopeSelectionAfterChildToggle({
      selectedIds: ['root-a', 'root-b'],
      rootId: 'root-a',
      childId: 'child-a-1',
      siblingChildIds: ['child-a-1', 'child-a-2'],
    }).sort(),
    ['child-a-1', 'child-a-2', 'root-b'].sort()
  );
});

test('ReviewTaskWorkspace 子节点追加兄弟节点时不会影响其他根下已选子节点', () => {
  assert.deepEqual(
    resolveScopeSelectionAfterChildToggle({
      selectedIds: ['child-a-1', 'child-b-1'],
      rootId: 'root-a',
      childId: 'child-a-2',
      siblingChildIds: ['child-a-1', 'child-a-2'],
    }).sort(),
    ['child-a-1', 'child-a-2', 'child-b-1'].sort()
  );
});

test('ReviewTaskWorkspace 已选子节点时再次点击该子节点会取消该选择', () => {
  assert.deepEqual(
    resolveScopeSelectionAfterChildToggle({
      selectedIds: ['child-1'],
      rootId: 'root',
      childId: 'child-1',
      siblingChildIds: ['child-1', 'child-2'],
    }),
    []
  );
});

test('ReviewTaskWorkspace 子节点已选时点击根节点会回到根节点范围', () => {
  const markup = renderToStaticMarkup(createElement(ReviewTaskWorkspace, {
    groups: [{
      id: 'toolbar',
      title: '默认分组',
      description: '默认分组描述',
      options: [
        { id: 'root', title: '全部书签', count: 3, type: 'root', parentId: null },
        { id: 'child-1', title: '学习', count: 1, type: 'folder', parentId: 'root', path: '全部书签 / 学习' },
        { id: 'child-2', title: '游戏', count: 2, type: 'folder', parentId: 'root', path: '全部书签 / 游戏' },
      ],
    }],
    selectedScopeIds: ['child-1'],
    onScopeChange: () => {},
    scopeState: 'ready',
    onRetryScopeLoad: () => {},
    tasks: {
      brokenLinks: false,
      duplicateBookmarks: false,
      organizeBookmarks: false,
    },
    onTasksChange: () => {},
    onSubmit: () => {},
    onCancel: () => {},
    executionState: null,
    loading: false,
  }));

  assert.match(markup, /bg-slate-50 text-foreground/);
  assert.match(markup, /border-primary\/70 bg-primary\/18 text-primary/);
});

test('ReviewTaskWorkspace 选中范围和任务后不显示说教式底栏提示', () => {
  const markup = renderToStaticMarkup(createElement(ReviewTaskWorkspace, {
    groups: [{
      id: 'toolbar',
      title: '默认分组',
      description: '默认分组描述',
      options: [{ id: 'root', title: '全部书签', count: 1, type: 'root', parentId: null }],
    }],
    selectedScopeIds: ['root'],
    onScopeChange: () => {},
    scopeState: 'ready',
    onRetryScopeLoad: () => {},
    tasks: {
      brokenLinks: true,
      duplicateBookmarks: false,
      organizeBookmarks: true,
    },
    onTasksChange: () => {},
    onSubmit: () => {},
    onCancel: () => {},
    executionState: null,
    loading: false,
  }));

  assert.doesNotMatch(markup, /先选择范围|再选择任务|将执行 \d+ 项任务/);
});

test('ReviewTaskWorkspace 运行态在任务区下方显示单主区，不再重复步骤标题', () => {
  const markup = renderToStaticMarkup(createElement(ReviewTaskWorkspace, {
    groups: [{
      id: 'toolbar',
      title: '默认分组',
      description: '默认分组描述',
      options: [{ id: 'root', title: '全部书签', count: 6, type: 'root', parentId: null }],
    }],
    selectedScopeIds: ['root'],
    onScopeChange: () => {},
    scopeState: 'ready',
    onRetryScopeLoad: () => {},
    tasks: {
      brokenLinks: true,
      duplicateBookmarks: true,
      organizeBookmarks: true,
    },
    onTasksChange: () => {},
    onSubmit: () => {},
    onCancel: () => {},
    onCancelGenerateSuggestions: () => {},
    executionState: {
      currentStepKey: 'brokenLinks',
      currentStepLabel: '检测失效链接',
      completedSteps: 0,
      totalSteps: 2,
      logs: ['已扫描 64 / 128 条链接'],
      runtimeCard: {
        title: '正在检测失效链接',
        statusLabel: '运行中',
        progressLabel: null,
        percent: 50,
        summaryText: '当前范围 256 条链接',
        summaryHighlight: '已扫描 88 条',
      },
    },
    generateProgress: null,
    loading: 'runReviewWorkspaceTasks',
  }));

  assert.match(markup, /选择任务/);
  assert.match(markup, /正在检测失效链接/);
  assert.match(markup, /当前范围 256 条链接/);
  assert.match(markup, /已扫描 88 条/);
  assert.doesNotMatch(markup, /检查中/);
  assert.doesNotMatch(markup, /正在执行检测失效链接/);
  assert.match(markup, />取消执行</);
  assert.doesNotMatch(markup, /正在执行 1\/2 项/);
  assert.doesNotMatch(markup, /正在执行任务/);
});

test('ReviewTaskWorkspace 检测重复书签运行态不重复显示执行文案', () => {
  const markup = renderToStaticMarkup(createElement(ReviewTaskWorkspace, {
    groups: [{
      id: 'toolbar',
      title: '默认分组',
      description: '默认分组描述',
      options: [{ id: 'root', title: '全部书签', count: 6, type: 'root', parentId: null }],
    }],
    selectedScopeIds: ['root'],
    onScopeChange: () => {},
    scopeState: 'ready',
    onRetryScopeLoad: () => {},
    tasks: {
      brokenLinks: false,
      duplicateBookmarks: true,
      organizeBookmarks: false,
    },
    onTasksChange: () => {},
    onSubmit: () => {},
    onCancel: () => {},
    onCancelGenerateSuggestions: () => {},
    executionState: {
      currentStepKey: 'duplicateBookmarks',
      currentStepLabel: '检测重复书签',
      completedSteps: 0,
      totalSteps: 1,
      logs: ['正在执行检测重复书签...'],
      runtimeCard: {
        title: '正在检测重复书签',
        statusLabel: '运行中',
        progressLabel: null,
        percent: 100,
        summaryText: null,
        summaryHighlight: null,
      },
    },
    generateProgress: null,
    loading: 'runReviewWorkspaceTasks',
  }));

  assert.match(markup, /正在检测重复书签/);
  assert.doesNotMatch(markup, /正在执行检测重复书签/);
});

test('ReviewTaskWorkspace 整理运行态把长日志收成短副标题', () => {
  const markup = renderToStaticMarkup(createElement(ReviewTaskWorkspace, {
    groups: [{
      id: 'toolbar',
      title: '默认分组',
      description: '默认分组描述',
      options: [{ id: 'root', title: '全部书签', count: 6, type: 'root', parentId: null }],
    }],
    selectedScopeIds: ['root'],
    onScopeChange: () => {},
    scopeState: 'ready',
    onRetryScopeLoad: () => {},
    tasks: {
      brokenLinks: true,
      duplicateBookmarks: true,
      organizeBookmarks: true,
    },
    onTasksChange: () => {},
    onSubmit: () => {},
    onCancel: () => {},
    onCancelGenerateSuggestions: () => {},
    executionState: null,
    generateProgress: {
      title: '正在分析第 1/1 批...',
      percent: 50,
      logs: ['未发现失效链接和重复书签，继续整理书签', '正在分析 6 个书签'],
      processedCount: 0,
      totalCount: 6,
      currentStepLabel: '正在分析 6 个书签',
      runtimeCard: {
        title: '正在分析书签',
        statusLabel: '运行中',
        progressLabel: '2/3 批',
        percent: 50,
        summaryText: '本批 12 条书签',
        summaryHighlight: '已处理 4/18 项',
      },
    },
    loading: 'generateSuggestions',
  }));

  assert.match(markup, /2\/3 批/);
  assert.match(markup, /已处理 4\/18 项/);
  assert.match(markup, /本批 12 条书签/);
  assert.doesNotMatch(markup, /正在分析当前批次/);
  assert.doesNotMatch(markup, /未发现失效链接和重复书签，继续整理书签/);
  assert.doesNotMatch(markup, /正在分析 6 个书签/);
  assert.doesNotMatch(markup, /正在准备整理内容/);
});
