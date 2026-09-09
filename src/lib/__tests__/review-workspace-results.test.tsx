import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { ReviewWorkspaceResults } from '@/components/review-workspace-results';
import { createMockDashboardData } from '@/lib/dashboard-defaults';

test('ReviewWorkspaceResults 在整理书签区使用与检测结果一致的标题骨架', () => {
  const dashboard = createMockDashboardData();
  const markup = renderToStaticMarkup(createElement(ReviewWorkspaceResults, {
    workflow: { stage: 'suggestions_ready', stages: { folder_review: 'done', global_dedupe: 'done', suggestions_ready: 'done' } },
    suggestions: dashboard.suggestions,
    taskResults: dashboard.taskResults,
    loading: null,
    generateProgress: null,
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    selectedScopeIds: [],
    scopeGroups: [],
  }));

  assert.match(markup, /scroll-mt-16 space-y-3/);
  assert.match(markup, /flex w-full items-center gap-2 text-left sm:w-auto/);
  assert.match(markup, /h-4 w-4 shrink-0 text-primary/);
  assert.doesNotMatch(markup, /border-foreground bg-foreground text-background shadow-sm/);
  assert.doesNotMatch(markup, /rounded-lg border border-primary\/15 bg-primary\/12 text-primary/);
  assert.doesNotMatch(markup, /rounded-full bg-primary\/10 px-2\.5 py-1 text-\[11px\] font-semibold text-primary/);
  assert.doesNotMatch(markup, /bg-muted\/15 p-4/);
  assert.doesNotMatch(markup, /ml-12 space-y-3/);
  assert.doesNotMatch(markup, /按当前筛选结果生成整理建议/);
  assert.match(markup, /rounded-2xl border border-border\/80 bg-card p-3/);
  assert.match(markup, /text-base font-semibold leading-6 text-foreground/);
  assert.match(markup, /mt-1 text-sm font-semibold text-foreground/);
  assert.doesNotMatch(markup, /执行前自动备份书签/);
  assert.doesNotMatch(markup, /重新选择/);
  assert.doesNotMatch(markup, /重新整理/);
});

test('ReviewWorkspaceResults 在 suggestions_ready 阶段不再显示底部任务导航', () => {
  const dashboard = createMockDashboardData();
  const markup = renderToStaticMarkup(createElement(ReviewWorkspaceResults, {
    workflow: { stage: 'suggestions_ready', stages: { folder_review: 'done', global_dedupe: 'done', suggestions_ready: 'done' } },
    suggestions: dashboard.suggestions,
    taskResults: dashboard.taskResults,
    loading: null,
    generateProgress: null,
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    selectedScopeIds: [],
    scopeGroups: [],
  }));

  assert.doesNotMatch(markup, /inline-flex h-10 min-w-0 items-center justify-center rounded-full/);
  assert.doesNotMatch(markup, />失效链接<\/span>/);
  assert.doesNotMatch(markup, />重复书签<\/span>/);
  assert.doesNotMatch(markup, />整理书签<\/span>/);
});

test('ReviewWorkspaceResults 单任务结果页不显示底部任务导航', () => {
  Object.defineProperty(globalThis, 'navigator', {
    value: { language: 'zh-CN' },
    configurable: true,
  });
  const dashboard = createMockDashboardData();
  dashboard.taskResults = {
    brokenLinks: null,
    duplicateBookmarks: {
      id: 'duplicate-1',
      type: 'duplicate_bookmarks',
      createdAt: '2026-04-25T00:00:00.000Z',
      total: 2,
      groups: 1,
      confirmed: true,
      items: [{
        id: 'group-1',
        url: 'about:blank',
        count: 2,
        items: [
          { id: 'a', title: '----- -----', url: 'about:blank', parentTitle: '书签栏', dateAdded: 1, selected: true },
          { id: 'b', title: '----- -----', url: 'about:blank', parentTitle: '书签栏', dateAdded: 2, selected: false },
        ],
      }],
    },
  };

  const markup = renderToStaticMarkup(createElement(ReviewWorkspaceResults, {
    workflow: { stage: 'idle', stages: { folder_review: null, global_dedupe: null, suggestions_ready: null } },
    suggestions: [],
    taskResults: dashboard.taskResults,
    loading: null,
    generateProgress: null,
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onApplyTaskResults: () => {},
    onRefreshResults: async () => {},
    selectedScopeIds: [],
    scopeGroups: [],
  }));

  assert.match(markup, /重复书签/);
  assert.match(markup, /自动备份/);
  assert.match(markup, />应用</);
  assert.doesNotMatch(markup, /inline-flex h-10 min-w-0 items-center justify-center rounded-full/);
  assert.doesNotMatch(markup, />失效链接<\/span>/);
  assert.doesNotMatch(markup, />整理书签<\/span>/);
  assert.doesNotMatch(markup, /pb-28/);
});

test('ReviewWorkspaceResults 检测结果页不再显示卡片内返回图标', () => {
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

  const markup = renderToStaticMarkup(createElement(ReviewWorkspaceResults, {
    workflow: { stage: 'idle', stages: { folder_review: null, global_dedupe: null, suggestions_ready: null } },
    suggestions: [],
    taskResults: dashboard.taskResults,
    loading: null,
    generateProgress: null,
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onApplyTaskResults: () => {},
    onRefreshResults: async () => {},
    onBackToSelection: () => {},
    selectedScopeIds: [],
    scopeGroups: [],
  }));

  assert.doesNotMatch(markup, /aria-label="返回选择"/);
  assert.match(markup, /失效链接/);
  assert.match(markup, />应用</);
});

test('ReviewWorkspaceResults 全部为 0 结果时显示完成态而不是空工作台', () => {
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

  const markup = renderToStaticMarkup(createElement(ReviewWorkspaceResults, {
    workflow: { stage: 'idle', stages: { folder_review: null, global_dedupe: null, suggestions_ready: null } },
    suggestions: [],
    taskResults: dashboard.taskResults,
    loading: null,
    generateProgress: null,
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    onBackToSelection: () => {},
    selectedScopeIds: [],
    scopeGroups: [],
  }));

  assert.match(markup, /检查完成/);
  assert.match(markup, /当前范围未发现需要处理的问题/);
  assert.match(markup, /返回选择/);
  assert.doesNotMatch(markup, /未发现重复书签。/);
  assert.doesNotMatch(markup, /inline-flex h-10 min-w-0 items-center justify-center rounded-full/);
  assert.match(markup, /text-card-foreground flex min-h-0 flex-1 flex-col rounded-2xl border border-border shadow-sm bg-card/);
  assert.match(markup, /rounded-xl border border-border\/45 px-3 py-3/);
  assert.match(markup, /pb-16/);
});

test('ReviewWorkspaceResults 在没有任何建议时不显示应用按钮', () => {
  const dashboard = createMockDashboardData();
  const markup = renderToStaticMarkup(createElement(ReviewWorkspaceResults, {
    workflow: { stage: 'suggestions_ready', stages: { folder_review: 'done', global_dedupe: 'done', suggestions_ready: 'done' } },
    suggestions: [],
    taskResults: dashboard.taskResults,
    loading: null,
    generateProgress: null,
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    selectedScopeIds: [],
    scopeGroups: [],
  }));

   assert.match(markup, /整理书签/);
   assert.doesNotMatch(markup, /已完成/);
   assert.match(markup, /0 条建议/);
   assert.doesNotMatch(markup, />应用</);
   assert.doesNotMatch(markup, /执行前自动备份书签/);
 });

test('ReviewWorkspaceResults 在有建议时把自动备份放在应用区域', () => {
  const dashboard = createMockDashboardData();
  const suggestions = [
    {
      id: 's-1',
      type: 'rename' as const,
      sourceId: 'bookmark-1',
      newName: 'OpenAI API 文档',
      confidence: 0.9,
      reason: '标题更清晰',
      sourceTitle: 'OpenAI Docs',
      sourceUrl: 'https://platform.openai.com/docs',
      currentParentTitle: '开发',
      selected: true,
      status: 'pending' as const,
      origin: 'ai' as const,
    },
    {
      id: 's-2',
      type: 'create_folder' as const,
      sourceId: 'bookmark-1',
      draftParentId: 'toolbar_____',
      draftFolderName: '待整理',
      draftFolderPath: '书签栏 / 待整理',
      confidence: 0.8,
      reason: '现有目录都不合适，建议补一个待整理目录。',
      sourceTitle: 'OpenAI Docs',
      sourceUrl: 'https://platform.openai.com/docs',
      currentParentTitle: '开发',
      selected: true,
      status: 'pending' as const,
      origin: 'ai' as const,
    },
  ];
  const markup = renderToStaticMarkup(createElement(ReviewWorkspaceResults, {
    workflow: { stage: 'suggestions_ready', stages: { folder_review: 'done', global_dedupe: 'done', suggestions_ready: 'done' } },
    suggestions,
    taskResults: dashboard.taskResults,
    loading: null,
    generateProgress: null,
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    selectedScopeIds: [],
    scopeGroups: [],
  }));

  assert.doesNotMatch(markup, /建议统计/);
  assert.doesNotMatch(markup, /待执行/);
  assert.match(markup, /自动备份/);
  assert.match(markup, />应用</);
  assert.match(markup, /重新整理/);
  assert.match(markup, /新建目录/);
  assert.doesNotMatch(markup, /1 条书签/);
  assert.match(markup, /h-9 rounded-xl px-3 text-xs/);
});

test('ReviewWorkspaceResults 在目标文件夹分组模式下仍保留摘要统计和应用区', () => {
  const dashboard = createMockDashboardData();
  const suggestions = [
    {
      id: 'move-1',
      type: 'move' as const,
      sourceId: 'bookmark-1',
      sourceTitle: '深田咏美作品合集',
      sourceUrl: 'https://example.com/1',
      confidence: 0.91,
      reason: '建议移动到演员目录',
      newParentId: 'folder-jav-actor',
      selected: true,
      status: 'pending' as const,
      origin: 'ai' as const,
    },
    {
      id: 'create-1',
      type: 'create_folder' as const,
      sourceId: 'bookmark-2',
      sourceTitle: '深田咏美',
      sourceUrl: 'https://example.com/2',
      confidence: 0.9,
      reason: '建议建目录',
      draftParentId: 'toolbar',
      draftFolderName: '深田咏美',
      draftFolderPath: '书签栏 / JAV / 深田咏美',
      selected: true,
      status: 'pending' as const,
      origin: 'ai' as const,
    },
  ];

  const markup = renderToStaticMarkup(createElement(ReviewWorkspaceResults, {
    workflow: { stage: 'suggestions_ready', stages: { folder_review: 'done', global_dedupe: 'done', suggestions_ready: 'done' } },
    suggestions,
    taskResults: dashboard.taskResults,
    loading: null,
    generateProgress: null,
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    selectedScopeIds: [],
    scopeGroups: [{
      id: 'toolbar',
      title: '书签栏',
      description: '',
      options: [
        { id: 'toolbar', title: '书签栏', path: '书签栏', count: 1, type: 'root' as const, parentId: null },
        { id: 'folder-jav-actor', title: '深田咏美', path: '书签栏 / JAV / 深田咏美', count: 1, type: 'folder' as const, parentId: 'toolbar' },
      ],
    }],
  }));

  assert.match(markup, /data-bucket-kind="target-folder"/);
  assert.match(markup, /grid grid-cols-4 gap-px border-b border-border\/70 bg-border\/70/);
  assert.match(markup, /<div class="text-\[15px\] font-semibold leading-5 text-foreground">1<\/div><div class="mt-0\.5 text-\[10px\] leading-4 text-muted-foreground">移动<\/div>/);
  assert.match(markup, /<div class="text-\[15px\] font-semibold leading-5 text-foreground">1<\/div><div class="mt-0\.5 text-\[10px\] leading-4 text-muted-foreground">新建目录<\/div>/);
  assert.doesNotMatch(markup, /整理摘要/);
  assert.doesNotMatch(markup, /候选 2 个 · 已分析 2 个/);
  assert.doesNotMatch(markup, /已锁定 2 个待整理书签/);
  assert.doesNotMatch(markup, /已分析 2 个书签/);
  assert.doesNotMatch(markup, />生成记录</);
  assert.match(markup, /<div><div class="divide-y divide-border\/70 bg-card">/);
  assert.match(markup, /\[&amp;::-webkit-details-marker\]:hidden/);
  assert.match(markup, /目标文件夹<\/span><span class="truncate font-semibold text-foreground">JAV \/ 深田咏美/);
  assert.doesNotMatch(markup, /JAV \/ 深田咏美 · 1 条书签/);
  assert.match(markup, /aria-label="修改JAV \/ 深田咏美目标文件夹"/);
  assert.doesNotMatch(markup, />更改<\/button>/);
  assert.match(markup, /grid grid-cols-\[minmax\(0,1fr\)_auto_auto\] items-center gap-2/);
  assert.match(markup, /自动备份/);
  assert.match(markup, /h-9 rounded-xl px-3 text-xs">重新整理/);
  assert.match(markup, /h-9 rounded-xl px-4 text-xs">应用/);
  assert.doesNotMatch(markup, /overflow-hidden rounded-2xl border border-border\/80 bg-card shadow-none/);
});

test('ReviewWorkspaceResults 对草案目录型 move 也允许直接应用', () => {
  const dashboard = createMockDashboardData();
  const suggestions = [
    {
      id: 'move-draft-1',
      type: 'move' as const,
      sourceId: 'bookmark-draft-1',
      sourceTitle: '待移动书签',
      sourceUrl: 'https://example.com/draft-move',
      confidence: 0.9,
      reason: '建议先创建演员目录再移动。',
      selected: true,
      status: 'pending' as const,
      origin: 'ai' as const,
      draftParentId: 'folder-jav',
      draftFolderName: '深田咏美',
      draftFolderPath: '书签栏 / JAV / 深田咏美',
    },
  ];

  const markup = renderToStaticMarkup(createElement(ReviewWorkspaceResults, {
    workflow: { stage: 'suggestions_ready', stages: { folder_review: 'done', global_dedupe: 'done', suggestions_ready: 'done' } },
    suggestions,
    taskResults: dashboard.taskResults,
    loading: null,
    generateProgress: null,
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    selectedScopeIds: [],
    scopeGroups: [{
      id: 'toolbar',
      title: '书签栏',
      description: '',
      options: [
        { id: 'toolbar', title: '书签栏', path: '书签栏', count: 1, type: 'root' as const, parentId: null },
        { id: 'folder-jav', title: 'JAV', path: '书签栏 / JAV', count: 1, type: 'folder' as const, parentId: 'toolbar' },
      ],
    }],
  }));

  assert.match(markup, /data-bucket-key="target-draft-parent:folder-jav:书签栏 \/ JAV \/ 深田咏美"/);
  assert.match(markup, /书签栏 \/ JAV \/ 深田咏美/);
  assert.match(markup, /<button class="inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold transition-colors.*?bg-primary text-primary-foreground hover:bg-primary\/90 h-9 rounded-xl px-4 text-xs"[^>]*>应用<\/button>/s);
  assert.doesNotMatch(markup, /应用<\/button disabled=""/);
});

test('ReviewWorkspaceResults 在勾选保存中不让 footer 主按钮闪成 disabled', () => {
  const dashboard = createMockDashboardData();
  const suggestions = [
    {
      id: 's-1',
      type: 'rename' as const,
      sourceId: 'bookmark-1',
      newName: 'OpenAI API 文档',
      confidence: 0.9,
      reason: '标题更清晰',
      sourceTitle: 'OpenAI Docs',
      sourceUrl: 'https://platform.openai.com/docs',
      currentParentTitle: '开发',
      selected: true,
      status: 'pending' as const,
      origin: 'ai' as const,
    },
  ];

  const markup = renderToStaticMarkup(createElement(ReviewWorkspaceResults, {
    workflow: { stage: 'suggestions_ready', stages: { folder_review: 'done', global_dedupe: 'done', suggestions_ready: 'done' } },
    suggestions,
    taskResults: dashboard.taskResults,
    loading: null,
    generateProgress: null,
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    selectedScopeIds: [],
    scopeGroups: [],
  }));

  assert.match(markup, />重新整理</);
  assert.match(markup, />应用</);
  assert.doesNotMatch(markup, /重新整理<\/button disabled=""/);
  assert.doesNotMatch(markup, /应用<\/button disabled=""/);
});

test('ReviewWorkspaceResults 在写入或完成阶段也继续显示进度卡', () => {
  const dashboard = createMockDashboardData();
  const markup = renderToStaticMarkup(createElement(ReviewWorkspaceResults, {
    workflow: { stage: 'suggestions_ready', stages: { folder_review: 'done', global_dedupe: 'done', suggestions_ready: 'done' } },
    suggestions: [],
    taskResults: dashboard.taskResults,
    loading: null,
    generateProgress: {
      title: '整理建议已生成',
      percent: 100,
      logs: ['读取筛选范围，发现 6 个候选书签', '已过滤 1 条无效整理建议', '完成：当前范围没有需要整理的书签'],
      processedCount: 6,
      totalCount: 6,
      currentStepLabel: '整理建议已生成',
      steps: [
        { key: 'read', label: '正在读取已筛选的书签', state: 'done' },
        { key: 'prepare', label: '正在准备整理内容', state: 'done' },
        { key: 'analyze', label: '正在分批分析书签', state: 'done' },
        { key: 'write', label: '正在写入整理建议', state: 'done' },
        { key: 'done', label: '整理建议已生成', state: 'active' },
      ],
    },
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    selectedScopeIds: [],
    scopeGroups: [],
  }));

    assert.match(markup, /整理书签/);
    assert.doesNotMatch(markup, /已完成/);
    assert.match(markup, /候选/);
    assert.match(markup, /6 个/);
    assert.match(markup, /已过滤 1 条无效整理建议/);
    assert.match(markup, /0 条建议/);
    assert.doesNotMatch(markup, /AI 后台整理任务/);
  });

test('ReviewWorkspaceResults 在失败时显示失败收口态而不是继续显示运行中', () => {
  const dashboard = createMockDashboardData();
  const markup = renderToStaticMarkup(createElement(ReviewWorkspaceResults, {
    workflow: { stage: 'global_dedupe', stages: { folder_review: 'done', global_dedupe: 'done', suggestions_ready: null } },
    suggestions: [],
    taskResults: dashboard.taskResults,
    loading: null,
    generateProgress: {
      title: '处理失败',
      logs: ['读取筛选范围，发现 18 个候选书签', '已完成 6 个书签分析'],
      error: '服务器响应时间过长，请检查网络后重试',
    },
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    selectedScopeIds: [],
    scopeGroups: [],
  }));

   assert.doesNotMatch(markup, /整理任务未完成/);
   assert.match(markup, /分析超时/);
   assert.match(markup, /服务器响应时间过长，请检查网络后重试/);
   assert.match(markup, /重新整理/);
   assert.match(markup, /已中断/);
   assert.doesNotMatch(markup, /重试整理/);
   assert.doesNotMatch(markup, /AI 后台整理任务/);
   assert.match(markup, /整理书签/);
 });

test('ReviewWorkspaceResults 在整理进行中时即使前面有结果区也不显示底部任务导航', () => {
  const dashboard = createMockDashboardData();
  dashboard.taskResults = {
    brokenLinks: {
      id: 'broken-1',
      type: 'broken_links',
      createdAt: '2026-04-20T00:00:00.000Z',
      total: 3,
      checked: 3,
      flagged: 3,
      confirmed: false,
      items: [
        { id: 'b1', title: 'A', url: 'https://a.test', status: 'forbidden', statusCode: 403, message: '403', selected: true },
      ],
    },
    duplicateBookmarks: {
      id: 'duplicate-1',
      type: 'duplicate_bookmarks',
      createdAt: '2026-04-20T00:00:00.000Z',
      total: 0,
      groups: 0,
      confirmed: false,
      items: [],
    },
  };

  const markup = renderToStaticMarkup(createElement(ReviewWorkspaceResults, {
    workflow: { stage: 'global_dedupe', stages: { folder_review: 'done', global_dedupe: 'done', suggestions_ready: null } },
    suggestions: dashboard.suggestions,
    taskResults: dashboard.taskResults,
    loading: 'generateSuggestions',
    generateProgress: {
      title: '正在分析第 1/1 批...',
      percent: 58,
      logs: [],
      currentStepLabel: '正在分批分析书签',
      runtimeCard: {
        title: '正在分析书签',
        statusLabel: '运行中',
        progressLabel: '4/7 批',
        percent: 58,
        summaryText: '本批 20 条书签',
        summaryHighlight: '已处理 41/90 项',
      },
      steps: [
        { key: 'read', label: '正在读取已筛选的书签', state: 'done' },
        { key: 'prepare', label: '正在准备整理内容', state: 'done' },
        { key: 'analyze', label: '正在分批分析书签', state: 'active', detail: '当前批次：正在分析 6 个书签' },
        { key: 'write', label: '正在写入整理建议', state: 'pending' },
        { key: 'done', label: '整理建议已生成', state: 'pending' },
      ],
    },
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    selectedScopeIds: [],
    scopeGroups: [],
  }));

  assert.doesNotMatch(markup, /inline-flex h-10 min-w-0 items-center justify-center rounded-full/);
  assert.doesNotMatch(markup, />失效链接<\/span>/);
  assert.doesNotMatch(markup, />重复书签<\/span>/);
  assert.doesNotMatch(markup, />整理书签<\/span>/);
  assert.doesNotMatch(markup, /0 条建议/);
  assert.match(markup, /border-t border-border\/75 bg-card px-3 pt-3 pb-2 shadow-\[0_-4px_14px_rgba\(15,23,42,0\.04\)\]/);
  assert.doesNotMatch(markup, /AI 后台整理任务/);
  assert.match(markup, /正在分析书签/);
});

test('ReviewWorkspaceResults 失败时把重新整理放到独立底部按钮，浮窗不再内置按钮', () => {
  const dashboard = createMockDashboardData();
  const markup = renderToStaticMarkup(createElement(ReviewWorkspaceResults, {
    workflow: { stage: 'global_dedupe', stages: { folder_review: 'done', global_dedupe: 'done', suggestions_ready: null } },
    suggestions: [],
    taskResults: dashboard.taskResults,
    loading: 'generateSuggestions',
    generateProgress: {
      title: '处理失败',
      logs: ['读取筛选范围，发现 18 个候选书签'],
      error: '服务器响应时间过长，请检查网络后重试',
    },
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    selectedScopeIds: [],
    scopeGroups: [],
  }));

  assert.match(markup, /分析超时/);
  assert.match(markup, /服务器响应时间过长，请检查网络后重试/);
  assert.match(markup, />重新整理</);
  assert.match(markup, /border-t border-border\/75 bg-card px-3 pt-3 pb-2 shadow-\[0_-4px_14px_rgba\(15,23,42,0\.04\)\]/);
  assert.doesNotMatch(markup, />重试</);
  assert.doesNotMatch(markup, />取消整理</);
  assert.doesNotMatch(markup, /AI 后台整理任务/);
  assert.match(markup, /整理书签/);
});

test('ReviewWorkspaceResults 重新整理进行中时会隐藏上一轮建议结果', () => {
  const markup = renderToStaticMarkup(createElement(ReviewWorkspaceResults, {
    workflow: { stage: 'suggestions_ready', stages: { folder_review: 'done', global_dedupe: 'done', suggestions_ready: 'done' } },
    suggestions: [
      {
        id: 's-1',
        type: 'rename' as const,
        sourceId: 'bookmark-1',
        newName: '新标题',
        confidence: 0.9,
        reason: '标题更清晰',
        sourceTitle: '旧标题',
        sourceUrl: 'https://example.com',
        selected: true,
        status: 'pending' as const,
        origin: 'ai' as const,
      },
    ],
    taskResults: createMockDashboardData().taskResults,
    loading: 'generateSuggestions',
    generateProgress: {
      title: '正在分析第 1/1 批...',
      percent: 58,
      logs: ['正在清空上一轮整理建议...'],
      currentStepLabel: '正在分批分析书签',
      runtimeCard: {
        title: '正在分析书签',
        statusLabel: '运行中',
        progressLabel: '4/7 批',
        percent: 58,
        summaryText: '本批 20 条书签',
        summaryHighlight: '已处理 41/90 项',
      },
      steps: [
        { key: 'read', label: '正在读取已筛选的书签', state: 'done' },
        { key: 'prepare', label: '正在准备整理内容', state: 'done' },
        { key: 'analyze', label: '正在分批分析书签', state: 'active', detail: '当前批次：正在分析 6 个书签' },
        { key: 'write', label: '正在写入整理建议', state: 'pending' },
        { key: 'done', label: '整理建议已生成', state: 'pending' },
      ],
    },
    onGenerateSuggestions: () => {},
    onRerunSuggestions: () => {},
    onCancelGenerateSuggestions: () => {},
    onApplySuggestions: () => {},
    onRefreshResults: async () => {},
    selectedScopeIds: [],
    scopeGroups: [],
  }));

  assert.match(markup, /正在分析书签/);
  assert.match(markup, /4\/7 批/);
  assert.match(markup, /本批 20 条书签/);
  assert.match(markup, /已处理 41\/90 项/);
  assert.doesNotMatch(markup, /执行前自动备份书签/);
  assert.doesNotMatch(markup, /新标题/);
  assert.doesNotMatch(markup, /标题更清晰/);
});
