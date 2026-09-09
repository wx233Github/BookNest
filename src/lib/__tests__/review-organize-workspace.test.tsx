import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { ReviewOrganizeWorkspace } from '@/components/review-organize-workspace';
import { createMockDashboardData } from '@/lib/dashboard-defaults';
import type { ActionableSuggestion } from '@/core/types/suggestion';
import type { ReviewScopeGroup } from '@/lib/review-workspace-types';

const scopeGroups: ReviewScopeGroup[] = [
  {
    id: 'toolbar',
    title: '书签栏',
    description: '',
    options: [
      { id: 'toolbar', title: '书签栏', path: '书签栏', count: 6, type: 'root', parentId: null },
      { id: 'folder-jav', title: 'JAV', path: '书签栏 / JAV', count: 6, type: 'folder', parentId: 'toolbar' },
      { id: 'folder-jav-pending', title: '待', path: '书签栏 / JAV / 待', count: 4, type: 'folder', parentId: 'folder-jav' },
    ],
  },
];

const suggestions: ActionableSuggestion[] = [
  {
    id: 'move-1',
    type: 'move',
    sourceId: 'bookmark-1',
    sourceTitle: 'MIDV-147 F cup 清楚系美少女被彻底开发',
    sourceUrl: 'https://www.javlibrary.com/cn/?v=midv147',
    confidence: 0.9,
    reason: '建议移动到目标目录',
    newParentId: 'folder-jav-pending',
    selected: true,
    status: 'pending',
    origin: 'ai',
  },
];

const baseProps = {
  workflow: { stage: 'suggestions_ready' as const, stages: { folder_review: 'done' as const, global_dedupe: 'done' as const, suggestions_ready: 'done' as const } },
  suggestions,
  loading: null,
  generateProgress: {
    title: '整理建议已生成',
    percent: 100,
    logs: ['读取筛选范围，发现 6 个候选书签', '完成：0 条重命名、1 条移动、0 条删除、0 条新建目录'],
    processedCount: 6,
    totalCount: 6,
  },
  selectedScopeIds: ['folder-jav'],
  scopeGroups,
  onChangeScope: () => {},
  onGenerateSuggestions: () => {},
  onRerunSuggestions: () => {},
  onCancelGenerateSuggestions: () => {},
  onApplySuggestions: () => {},
  onRefreshResults: async () => {},
};

test('ReviewOrganizeWorkspace 作为整理书签独立页显示范围、统计、分组和底部应用栏', () => {
  const markup = renderToStaticMarkup(createElement(ReviewOrganizeWorkspace, baseProps));

  assert.match(markup, /整理书签/);
  assert.match(markup, /当前范围/);
  assert.match(markup, /书签栏 \/ JAV/);
  assert.match(markup, /重选书签/);
  assert.doesNotMatch(markup, /整理摘要/);
  assert.doesNotMatch(markup, /候选 6 个 · 已分析 6 个/);
  assert.doesNotMatch(markup, /已锁定 6 个待整理书签/);
  assert.doesNotMatch(markup, /已分析 6 个书签/);
  assert.doesNotMatch(markup, /完成：0 条重命名、1 条移动、0 条删除、0 条新建目录/);
  assert.doesNotMatch(markup, /已完成书签分析并生成整理建议[\s\S]*已完成书签分析并生成整理建议/);
  assert.match(markup, /data-bucket-kind="target-folder"/);
  assert.match(markup, /目标文件夹<\/span><span class="truncate font-semibold text-foreground">JAV \/ 待/);
  assert.doesNotMatch(markup, /JAV \/ 待 · 1 条书签/);
  assert.match(markup, /自动备份/);
  assert.match(markup, />应用</);
  assert.match(markup, /rounded-2xl border border-border bg-card shadow-sm/);
  assert.doesNotMatch(markup, /overflow-hidden rounded-2xl border border-border\/80 bg-card shadow-none/);
  assert.doesNotMatch(markup, /失效链接/);
  assert.doesNotMatch(markup, /重复书签/);
  assert.doesNotMatch(markup, /grid grid-cols-3 gap-2/);
  assert.doesNotMatch(markup, />生成记录</);
  assert.match(markup, /text-\[15px\] font-semibold leading-5 text-foreground">1<\/div><div class="mt-0\.5 text-\[10px\] leading-4 text-muted-foreground">移动/);
  assert.match(markup, /aria-label="修改JAV \/ 待目标文件夹"/);
  assert.doesNotMatch(markup, />更改<\/button>/);
});

test('ReviewOrganizeWorkspace 生成中只显示整理进度，不显示旧建议列表', () => {
  const markup = renderToStaticMarkup(createElement(ReviewOrganizeWorkspace, {
    ...baseProps,
    loading: 'generateSuggestions',
    generateProgress: {
      title: '正在分析第 1/1 批...',
      percent: 50,
      logs: ['正在分析 6 个书签'],
      processedCount: 0,
      totalCount: 6,
      currentStepLabel: '正在分析 6 个书签',
    },
  }));

  assert.match(markup, /正在分析第 1\/1 批/);
  assert.match(markup, /已处理 0\/6 项/);
  assert.match(markup, /rounded-2xl border border-border\/70 bg-card p-3 shadow-none/);
  assert.doesNotMatch(markup, /data-bucket-kind="target-folder"/);
  assert.doesNotMatch(markup, />应用</);
  assert.doesNotMatch(markup, /AI 后台整理任务/);
  assert.doesNotMatch(markup, />正在分析第 1\/1 批<\/div>[\s\S]*正在分析第 1\/1 批/);
  assert.doesNotMatch(markup, /当前范围/);
  assert.doesNotMatch(markup, /重选书签/);
});

test('ReviewOrganizeWorkspace 在前置检测为空时显示直接进入整理提示', () => {
  const markup = renderToStaticMarkup(createElement(ReviewOrganizeWorkspace, {
    ...baseProps,
    loading: 'generateSuggestions',
    generateProgress: {
      title: '正在准备整理...',
      percent: 5,
      logs: ['未发现失效链接和重复书签，已直接进入整理书签'],
      processedCount: 0,
      totalCount: 6,
      currentStepLabel: '正在准备整理内容',
    },
  }));

  assert.match(markup, /未发现失效链接和重复书签，已直接进入整理书签/);
});

test('ReviewPage 在整理书签 workflow 中继续使用工作区壳，不再切到独立整理页', async () => {
  const { ReviewPage } = await import('@/pages/review-page');
  const dashboard = createMockDashboardData();
  const markup = renderToStaticMarkup(createElement(ReviewPage, {
    onRunWorkspaceTasks: () => {},
    onCancelWorkspaceTasks: () => {},
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    scopeGroups,
    scopeState: 'ready',
    selectedScopeIds: ['folder-jav'],
    tasks: { brokenLinks: false, duplicateBookmarks: false, organizeBookmarks: true },
    onScopeChange: () => {},
    onTasksChange: () => {},
    onRetryScopeLoad: () => {},
    onBackToSelection: () => {},
    executionState: null,
    generateProgress: baseProps.generateProgress,
    workflow: baseProps.workflow,
    suggestions,
    taskResults: dashboard.taskResults,
    loading: null,
  }));

  assert.match(markup, /整理书签/);
  assert.match(markup, /data-bucket-kind="target-folder"/);
  assert.doesNotMatch(markup, /选择书签/);
  assert.doesNotMatch(markup, /选择任务/);
});

test('ReviewPage 在整理生成中继续使用工作区运行 UI', async () => {
  const { ReviewPage } = await import('@/pages/review-page');
  const dashboard = createMockDashboardData();
  const markup = renderToStaticMarkup(createElement(ReviewPage, {
    onRunWorkspaceTasks: () => {},
    onCancelWorkspaceTasks: () => {},
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    scopeGroups,
    scopeState: 'ready',
    selectedScopeIds: ['folder-jav'],
    tasks: { brokenLinks: true, duplicateBookmarks: true, organizeBookmarks: true },
    onScopeChange: () => {},
    onTasksChange: () => {},
    onRetryScopeLoad: () => {},
    onBackToSelection: () => {},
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
        progressLabel: '3/5 批',
        percent: 50,
        summaryText: '本批 15 条书签',
        summaryHighlight: '已处理 20/60 项',
      },
    },
    workflow: { stage: 'folder_review' as const, stages: { folder_review: 'done' as const, global_dedupe: null, suggestions_ready: null } },
    suggestions,
    taskResults: dashboard.taskResults,
    loading: 'generateSuggestions',
  }));

  assert.match(markup, /整理书签/);
  assert.doesNotMatch(markup, /未发现失效链接和重复书签，继续整理书签/);
  assert.match(markup, /3\/5 批/);
  assert.match(markup, /已处理 20\/60 项/);
  assert.match(markup, /本批 15 条书签/);
  assert.doesNotMatch(markup, /正在分析当前批次/);
  assert.doesNotMatch(markup, /正在准备整理内容/);
  assert.match(markup, />取消整理</);
  assert.match(markup, /overflow-hidden rounded-xl border border-border\/75 bg-card/);
  assert.doesNotMatch(markup, /AI 后台整理任务/);
  assert.match(markup, /运行中/);
  assert.doesNotMatch(markup, /h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-primary\/15 bg-primary\/12/);
  assert.doesNotMatch(markup, /当前范围：/);
});

test('ReviewPage 从检测结果页进入整理时不回到范围选择', async () => {
  const { ReviewPage } = await import('@/pages/review-page');
  const dashboard = createMockDashboardData();
  dashboard.taskResults = {
    brokenLinks: {
      id: 'broken-1',
      type: 'broken_links',
      createdAt: '2026-04-25T00:00:00.000Z',
      total: 1,
      checked: 1,
      flagged: 1,
      confirmed: true,
      items: [
        { id: 'b1', title: '失效书签', url: 'https://bad.test', status: 'broken', message: '404', selected: true },
      ],
    },
    duplicateBookmarks: null,
  };

  const markup = renderToStaticMarkup(createElement(ReviewPage, {
    onRunWorkspaceTasks: () => {},
    onCancelWorkspaceTasks: () => {},
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    scopeGroups,
    scopeState: 'ready',
    selectedScopeIds: ['folder-jav'],
    tasks: { brokenLinks: true, duplicateBookmarks: false, organizeBookmarks: true },
    onScopeChange: () => {},
    onTasksChange: () => {},
    onRetryScopeLoad: () => {},
    onBackToSelection: () => {},
    executionState: null,
    generateProgress: {
      title: '正在分析第 1/1 批...',
      percent: 50,
      logs: ['正在分析 6 个书签'],
      processedCount: 0,
      totalCount: 6,
      currentStepLabel: '正在分析 6 个书签',
    },
    workflow: { stage: 'folder_review' as const, stages: { folder_review: 'done' as const, global_dedupe: null, suggestions_ready: null } },
    suggestions,
    taskResults: dashboard.taskResults,
    loading: 'generateSuggestions',
  }));

  assert.match(markup, /失效链接/);
  assert.match(markup, /正在分析书签/);
  assert.match(markup, />取消整理</);
  assert.doesNotMatch(markup, /AI 后台整理任务/);
  assert.match(markup, /运行中/);
  assert.match(markup, /失效链接/);
  assert.match(markup, /整理书签/);
});

test('ReviewPage 零检测结果进入整理时回到工作区并贴底显示整理过渡', async () => {
  const { ReviewPage } = await import('@/pages/review-page');
  const dashboard = createMockDashboardData();
  dashboard.taskResults = {
    brokenLinks: {
      id: 'broken-0',
      type: 'broken_links',
      createdAt: '2026-04-25T00:00:00.000Z',
      total: 5,
      checked: 5,
      flagged: 0,
      confirmed: true,
      items: [],
    },
    duplicateBookmarks: {
      id: 'duplicate-0',
      type: 'duplicate_bookmarks',
      createdAt: '2026-04-25T00:00:00.000Z',
      total: 0,
      groups: 0,
      confirmed: true,
      items: [],
    },
  };

  const markup = renderToStaticMarkup(createElement(ReviewPage, {
    onRunWorkspaceTasks: () => {},
    onCancelWorkspaceTasks: () => {},
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    scopeGroups,
    scopeState: 'ready',
    selectedScopeIds: ['folder-jav'],
    tasks: { brokenLinks: true, duplicateBookmarks: true, organizeBookmarks: true },
    onScopeChange: () => {},
    onTasksChange: () => {},
    onRetryScopeLoad: () => {},
    onBackToSelection: () => {},
    executionState: {
      currentStepKey: 'organizeBookmarks',
      currentStepLabel: '整理书签',
      completedSteps: 0,
      totalSteps: 1,
      logs: ['正在切换到整理书签...'],
    },
    generateProgress: null,
    workflow: { stage: 'idle' as const, stages: { folder_review: null, global_dedupe: null, suggestions_ready: null } },
    suggestions,
    taskResults: dashboard.taskResults,
    loading: 'runReviewWorkspaceTasks',
  }));

  assert.match(markup, /选择书签/);
  assert.match(markup, /选择任务/);
  assert.match(markup, /正在切换到整理书签\.\.\./);
  assert.match(markup, />取消执行</);
  assert.doesNotMatch(markup, /检查完成/);
});

test('ReviewPage 在整理超时后仍留在工作区运行 UI', async () => {
  const { ReviewPage } = await import('@/pages/review-page');
  const dashboard = createMockDashboardData();
  const markup = renderToStaticMarkup(createElement(ReviewPage, {
    onRunWorkspaceTasks: () => {},
    onCancelWorkspaceTasks: () => {},
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    scopeGroups,
    scopeState: 'ready',
    selectedScopeIds: ['folder-jav'],
    tasks: { brokenLinks: false, duplicateBookmarks: false, organizeBookmarks: true },
    onScopeChange: () => {},
    onTasksChange: () => {},
    onRetryScopeLoad: () => {},
    onBackToSelection: () => {},
    executionState: null,
    generateProgress: {
      title: '处理失败',
      logs: ['正在分析 6 个书签'],
      error: '服务器响应时间过长，请检查网络后重试',
    },
    workflow: { stage: 'folder_review' as const, stages: { folder_review: 'done' as const, global_dedupe: null, suggestions_ready: null } },
    suggestions: [],
    taskResults: dashboard.taskResults,
    loading: 'generateSuggestions',
  }));

  assert.match(markup, /服务器响应时间过长，请检查网络后重试/);
  assert.match(markup, /服务器响应时间过长，请检查网络后重试/);
  assert.match(markup, />重新整理</);
  assert.match(markup, /选择任务/);
  assert.doesNotMatch(markup, />取消整理</);
  assert.doesNotMatch(markup, /AI 后台整理任务/);
  assert.match(markup, /已中断/);
});

test('ReviewPage 在检测确认页显示右上角返回图标', async () => {
  const { ReviewPage } = await import('@/pages/review-page');
  const dashboard = createMockDashboardData();
  dashboard.taskResults = {
    brokenLinks: {
      id: 'broken-1',
      type: 'broken_links',
      createdAt: '2026-04-25T00:00:00.000Z',
      total: 1,
      checked: 1,
      flagged: 1,
      confirmed: false,
      items: [
        { id: 'b1', title: '失效书签', url: 'https://bad.test', status: 'broken', message: '404', selected: true },
      ],
    },
    duplicateBookmarks: null,
  };

  const markup = renderToStaticMarkup(createElement(ReviewPage, {
    onRunWorkspaceTasks: () => {},
    onCancelWorkspaceTasks: () => {},
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    scopeGroups,
    scopeState: 'ready',
    selectedScopeIds: ['folder-jav'],
    tasks: { brokenLinks: true, duplicateBookmarks: false, organizeBookmarks: true },
    onScopeChange: () => {},
    onTasksChange: () => {},
    onRetryScopeLoad: () => {},
    onBackToSelection: () => {},
    onConfirmReviewIssues: () => {},
    executionState: null,
    generateProgress: null,
    workflow: { stage: 'folder_review' as const, stages: { folder_review: 'done' as const, global_dedupe: null, suggestions_ready: null } },
    suggestions,
    taskResults: dashboard.taskResults,
    loading: null,
  }));

  assert.match(markup, /aria-label="返回选择"/);
  assert.match(markup, /失效链接/);
  assert.match(markup, /确认并整理/);
});

test('ReviewPage 在整理进行中不显示右上角返回按钮', async () => {
  const { ReviewPage } = await import('@/pages/review-page');
  const dashboard = createMockDashboardData();
  const markup = renderToStaticMarkup(createElement(ReviewPage, {
    onRunWorkspaceTasks: () => {},
    onCancelWorkspaceTasks: () => {},
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    scopeGroups,
    scopeState: 'ready',
    selectedScopeIds: ['folder-jav'],
    tasks: { brokenLinks: false, duplicateBookmarks: false, organizeBookmarks: true },
    onScopeChange: () => {},
    onTasksChange: () => {},
    onRetryScopeLoad: () => {},
    onBackToSelection: () => {},
    executionState: null,
    generateProgress: {
      title: '正在分析第 1/1 批...',
      percent: 50,
      logs: ['正在分析 6 个书签'],
      processedCount: 0,
      totalCount: 6,
      currentStepLabel: '正在分析 6 个书签',
    },
    workflow: { stage: 'folder_review' as const, stages: { folder_review: 'done' as const, global_dedupe: null, suggestions_ready: null } },
    suggestions,
    taskResults: dashboard.taskResults,
    loading: 'generateSuggestions',
  }));

  assert.doesNotMatch(markup, /aria-label="返回选择"/);
});

test('ReviewPage 有未确认检测结果时优先显示确认页，不直接进入整理页', async () => {
  const { ReviewPage } = await import('@/pages/review-page');
  const dashboard = createMockDashboardData();
  dashboard.taskResults = {
    brokenLinks: {
      id: 'broken-1',
      type: 'broken_links',
      createdAt: '2026-04-25T00:00:00.000Z',
      total: 1,
      checked: 1,
      flagged: 1,
      confirmed: false,
      items: [
        { id: 'b1', title: '失效书签', url: 'https://bad.test', status: 'broken', message: '404', selected: true },
      ],
    },
    duplicateBookmarks: null,
  };

  const markup = renderToStaticMarkup(createElement(ReviewPage, {
    onRunWorkspaceTasks: () => {},
    onCancelWorkspaceTasks: () => {},
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    scopeGroups,
    scopeState: 'ready',
    selectedScopeIds: ['folder-jav'],
    tasks: { brokenLinks: true, duplicateBookmarks: false, organizeBookmarks: true },
    onScopeChange: () => {},
    onTasksChange: () => {},
    onRetryScopeLoad: () => {},
    onBackToSelection: () => {},
    onConfirmReviewIssues: () => {},
    executionState: null,
    generateProgress: baseProps.generateProgress,
    workflow: { stage: 'folder_review' as const, stages: { folder_review: 'done' as const, global_dedupe: null, suggestions_ready: null } },
    suggestions,
    taskResults: dashboard.taskResults,
    loading: null,
  }));

  assert.match(markup, /失效链接/);
  assert.match(markup, /确认并整理/);
  assert.match(markup, /overflow-y-auto pb-12/);
  assert.match(markup, /rounded-2xl border border-border\/70 bg-card shadow-sm/);
  assert.doesNotMatch(markup, /待确认 1 项/);
  assert.doesNotMatch(markup, /先确认失效链接或重复书签的处理方式，再继续整理/);
  assert.doesNotMatch(markup, /失效链接 1 条 · 重复书签 0 组/);
  assert.doesNotMatch(markup, /当前范围/);
  assert.doesNotMatch(markup, /data-bucket-kind="target-folder"/);
});

test('ReviewPage 确认后进入整理时显示切换过渡而不回范围页', async () => {
  const { ReviewPage } = await import('@/pages/review-page');
  const dashboard = createMockDashboardData();
  dashboard.taskResults = {
    brokenLinks: {
      id: 'broken-1',
      type: 'broken_links',
      createdAt: '2026-04-25T00:00:00.000Z',
      total: 1,
      checked: 1,
      flagged: 1,
      confirmed: true,
      items: [
        { id: 'b1', title: '失效书签', url: 'https://bad.test', status: 'broken', message: '404', selected: true },
      ],
    },
    duplicateBookmarks: null,
  };

  const markup = renderToStaticMarkup(createElement(ReviewPage, {
    onRunWorkspaceTasks: () => {},
    onCancelWorkspaceTasks: () => {},
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    scopeGroups,
    scopeState: 'ready',
    selectedScopeIds: ['folder-jav'],
    tasks: { brokenLinks: true, duplicateBookmarks: false, organizeBookmarks: true },
    onScopeChange: () => {},
    onTasksChange: () => {},
    onRetryScopeLoad: () => {},
    onBackToSelection: () => {},
    onConfirmReviewIssues: () => {},
    executionState: {
      currentStepKey: 'organizeBookmarks',
      currentStepLabel: '整理书签',
      completedSteps: 0,
      totalSteps: 1,
      logs: ['正在切换到整理书签...'],
    },
    generateProgress: null,
    workflow: { stage: 'folder_review' as const, stages: { folder_review: 'done' as const, global_dedupe: null, suggestions_ready: null } },
    suggestions,
    taskResults: dashboard.taskResults,
    loading: 'runReviewWorkspaceTasks',
  }));

  assert.match(markup, /失效链接/);
  assert.match(markup, /正在切换到整理书签\.\.\./);
  assert.match(markup, />取消执行</);
  assert.doesNotMatch(markup, /确认并整理/);
});

test('ReviewPage 确认后整理过渡阶段保持整理书签标题', async () => {
  const { ReviewPage } = await import('@/pages/review-page');
  const dashboard = createMockDashboardData();
  dashboard.taskResults = {
    brokenLinks: {
      id: 'broken-1',
      type: 'broken_links',
      createdAt: '2026-04-25T00:00:00.000Z',
      total: 1,
      checked: 1,
      flagged: 1,
      confirmed: true,
      items: [
        { id: 'b1', title: '失效书签', url: 'https://bad.test', status: 'broken', message: '404', selected: true },
      ],
    },
    duplicateBookmarks: null,
  };

  const markup = renderToStaticMarkup(createElement(ReviewPage, {
    onRunWorkspaceTasks: () => {},
    onCancelWorkspaceTasks: () => {},
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    scopeGroups,
    scopeState: 'ready',
    selectedScopeIds: ['folder-jav'],
    tasks: { brokenLinks: true, duplicateBookmarks: false, organizeBookmarks: true },
    onScopeChange: () => {},
    onTasksChange: () => {},
    onRetryScopeLoad: () => {},
    onBackToSelection: () => {},
    onConfirmReviewIssues: () => {},
    executionState: {
      currentStepKey: 'organizeBookmarks',
      currentStepLabel: '整理书签',
      completedSteps: 0,
      totalSteps: 1,
      logs: ['正在切换到整理书签...'],
    },
    generateProgress: null,
    workflow: { stage: 'folder_review' as const, stages: { folder_review: 'done' as const, global_dedupe: null, suggestions_ready: null } },
    suggestions,
    taskResults: dashboard.taskResults,
    loading: 'runReviewWorkspaceTasks',
  }));

  assert.match(markup, /text-lg font-semibold leading-6 text-foreground sm:text-lg">整理书签</);
  assert.doesNotMatch(markup, /text-lg font-semibold leading-6 text-foreground sm:text-lg">管理书签</);
});

test('ReviewPage confirmReviewIssues 阶段也直接进入整理过渡态', async () => {
  const { ReviewPage } = await import('@/pages/review-page');
  const dashboard = createMockDashboardData();
  dashboard.taskResults = {
    brokenLinks: {
      id: 'broken-1',
      type: 'broken_links',
      createdAt: '2026-04-25T00:00:00.000Z',
      total: 1,
      checked: 1,
      flagged: 1,
      confirmed: true,
      items: [
        { id: 'b1', title: '失效书签', url: 'https://bad.test', status: 'broken', message: '404', selected: true },
      ],
    },
    duplicateBookmarks: null,
  };

  const markup = renderToStaticMarkup(createElement(ReviewPage, {
    onRunWorkspaceTasks: () => {},
    onCancelWorkspaceTasks: () => {},
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    scopeGroups,
    scopeState: 'ready',
    selectedScopeIds: ['folder-jav'],
    tasks: { brokenLinks: true, duplicateBookmarks: false, organizeBookmarks: true },
    onScopeChange: () => {},
    onTasksChange: () => {},
    onRetryScopeLoad: () => {},
    onBackToSelection: () => {},
    onConfirmReviewIssues: () => {},
    executionState: {
      currentStepKey: 'organizeBookmarks',
      currentStepLabel: '整理书签',
      completedSteps: 0,
      totalSteps: 1,
      logs: ['正在切换到整理书签...'],
    },
    generateProgress: null,
    workflow: { stage: 'folder_review' as const, stages: { folder_review: 'done' as const, global_dedupe: null, suggestions_ready: null } },
    suggestions,
    taskResults: dashboard.taskResults,
    loading: 'confirmReviewIssues',
  }));

  assert.match(markup, /正在切换到整理书签\.\.\./);
  assert.match(markup, />取消执行</);
  assert.doesNotMatch(markup, /确认并整理/);
  assert.doesNotMatch(markup, /选择范围/);
});
