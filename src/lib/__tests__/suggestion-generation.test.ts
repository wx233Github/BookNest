import test from 'node:test';
import assert from 'node:assert/strict';

import { defaultSettings } from '../dashboard-defaults';
import type { Bookmark, BookmarkNode } from '@/core/types/bookmark';
import type { ActionableSuggestion, BookmarkSuggestion } from '@/core/types/suggestion';
import type { TaskResultsState } from '@/core/types/task-results';
import type { ReviewProgressUpdate } from '../suggestion-generation';
import { buildFolderContext, buildSuggestionCandidates, buildSuggestionContext, createSuggestionGenerationAction, dedupeSuggestions, mergeAiSuggestions, pushProgressLog } from '../suggestion-generation';
import { pickScopedNodes } from '../review-scope';

const bookmarkTree: BookmarkNode[] = [{ id: '1', title: 'A', url: 'https://a.com' }];

const scopedOrganizeTree: BookmarkNode[] = [
  {
    id: '0',
    title: 'root',
    children: [
      {
        id: 'toolbar_____',
        title: '书签栏',
        children: [
          {
            id: 'folder-jav',
            title: 'JAV',
            children: [
              { id: 'folder-jav-pending', title: '待', children: [] },
              { id: 'bookmark-jav-1', title: 'IPX-580 禁欲の果て', url: 'https://javbus.com/1' },
            ],
          },
          {
            id: 'folder-other',
            title: '其他',
            children: [
              { id: 'bookmark-other-1', title: '模拟星球', url: 'https://alteredqualia.com/' },
              { id: 'bookmark-tieba-1', title: '百度贴吧表情高清大图_光铸骑吧_百度贴吧', url: 'https://tieba.baidu.com/p/1' },
            ],
          },
        ],
      },
    ],
  },
];

const createSuggestion = (id: string): ActionableSuggestion => ({
  id,
  type: 'rename',
  sourceId: id,
  confidence: 1,
  reason: 'test',
  newName: `N-${id}`,
  sourceTitle: `T-${id}`,
  sourceUrl: `https://example.com/${id}`,
  selected: true,
  status: 'pending',
  origin: 'ai',
});

test('buildSuggestionCandidates 会合并失效链接与重复书签规则建议', () => {
  const taskResults: TaskResultsState = {
    brokenLinks: {
      id: 'b',
      type: 'broken_links',
      createdAt: 'now',
      total: 1,
      checked: 1,
      flagged: 1,
      confirmed: true,
      items: [{ id: '1', title: 'A', url: 'https://a.com', status: 'broken', message: '404', selected: true }],
    },
    duplicateBookmarks: {
      id: 'd',
      type: 'duplicate_bookmarks',
      createdAt: 'now',
      total: 2,
      groups: 1,
      confirmed: true,
      items: [{
        id: 'g1',
        url: 'https://b.com',
        count: 2,
        items: [
          { id: '2', title: 'B1', url: 'https://b.com', parentTitle: 'P', dateAdded: 1, selected: true },
          { id: '3', title: 'B2', url: 'https://b.com', parentTitle: 'P', dateAdded: 2, selected: false },
        ],
      }],
    },
  };

  const result = buildSuggestionCandidates([
    { id: '1', title: 'A', url: 'https://a.com' },
    { id: '2', title: 'B1', url: 'https://b.com', parentTitle: 'P' },
    { id: '3', title: 'B2', url: 'https://b.com', parentTitle: 'P' },
  ] as BookmarkNode[], taskResults);

  assert.equal(result.actionableSuggestions.length, 2);
  assert.equal(result.aiBookmarks.length, 1);
  assert.equal(result.aiBookmarks[0]?.id, '2');
  assert.equal(result.blockedDeleteIds.has('2'), true);
});

test('mergeAiSuggestions / dedupeSuggestions / pushProgressLog 行为正确', () => {
  const merged = mergeAiSuggestions(
    [
      { id: 's1', type: 'rename', sourceId: '1', confidence: 0.5, reason: 'r', newName: 'n' },
      { id: 's2', type: 'delete', sourceId: '2', confidence: 0.9, reason: 'd' },
      { id: 's3', type: 'rename', sourceId: '1', confidence: 0.8, reason: 'r2', newName: 'n2' },
    ],
    new Map([['1', { id: '1', title: 'T1', url: 'u1', parentTitle: 'P1' }], ['2', { id: '2', title: 'T2', url: 'u2', parentTitle: 'P2' }]]),
    new Set(['2'])
  );

  const deduped = dedupeSuggestions(merged);
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0]?.sourceTitle, 'T1');
  assert.equal(deduped[0]?.confidence, 0.8);
  assert.deepEqual(pushProgressLog(['1', '2', '3', '4', '5'], '6'), ['2', '3', '4', '5', '6']);
});

test('buildSuggestionContext 会拼接 broken/duplicate 上下文', () => {
  const context = buildSuggestionContext({
    brokenLinks: {
      id: 'b',
      type: 'broken_links',
      createdAt: 'now',
      total: 1,
      checked: 1,
      flagged: 1,
      confirmed: true,
      items: [{ id: '1', title: 'A', url: 'https://a.com', status: 'broken', message: '404', selected: true }],
    },
    duplicateBookmarks: {
      id: 'd',
      type: 'duplicate_bookmarks',
      createdAt: 'now',
      total: 2,
      groups: 1,
      confirmed: true,
      items: [{
        id: 'g1',
        url: 'https://b.com',
        count: 2,
        items: [
          { id: '2', title: 'B1', url: 'https://b.com', parentTitle: 'P', dateAdded: 1, selected: true },
          { id: '3', title: 'B2', url: 'https://b.com', parentTitle: 'P', dateAdded: 2, selected: false },
        ],
      }],
    },
  });

  assert.match(context, /失效链接/);
  assert.match(context, /重复组/);
});

test('createSuggestionGenerationAction 成功时写回建议并更新进度/阶段', async () => {
  const logs: string[] = [];
  const progress: ReviewProgressUpdate[] = [];
  let stage = '';
  let savedSuggestions: BookmarkSuggestion[] = [];
  let abortController: AbortController | null = null;

  const action = createSuggestionGenerationAction({
    getSettings: async () => ({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        enabled: true,
        provider: 'openai',
        profiles: { openai: { baseUrl: 'https://a.com', apiKey: 'k', model: 'm', openaiApiMode: 'responses' } },
        maxBookmarks: 1,
      },
    }),
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    getTree: async () => bookmarkTree,
    pickScopedNodes: (tree) => tree,
    getScopeIds: () => [],
    setAbortController: (next) => { abortController = next; },
    getSuggestions: async () => [],
    setSuggestions: async (next) => { savedSuggestions = next; },
    restoreSuggestions: async (_next: ActionableSuggestion[]) => {},
    clearSuggestions: async () => { savedSuggestions = []; },
    updateReviewStage: (next) => { stage = next; },
    pushLog: async (message) => { logs.push(message); },
    throwIfAborted: () => {},
    createAiService: ((() => ({
      analyzeBookmarks: async () => ([{ id: 's1', type: 'rename', sourceId: '1', confidence: 1, reason: 'r', newName: 'N' }] as BookmarkSuggestion[]),
    })) as unknown) as typeof import('@/core/ai/service').AIService.create,
  });

  await action.run(undefined, (state) => progress.push(state));

  assert.equal(stage, 'suggestions_ready');
  assert.equal(savedSuggestions.length, 1);
  assert.equal(logs[logs.length - 1], 'AI 建议生成完成，共生成 1 条建议');
  assert.equal(abortController, null);
  assert.ok(progress.length > 0);
  const analyzingState = progress.find((state) => state.title === '正在分析第 1/1 批...');
  assert.ok(analyzingState);
  assert.equal(analyzingState?.logs[analyzingState.logs.length - 1], '正在分析 1 个书签');
  assert.equal(analyzingState?.processedCount, 0);
});

test('createSuggestionGenerationAction 只分析选中范围书签，但会把全库目录提供给 AI', async () => {
  let bookmarksSeen: import('@/core/types/bookmark').Bookmark[] = [];
  let contextSeen = '';

  const tree: BookmarkNode[] = [
    {
      id: '0',
      title: 'root',
      children: [
        {
          id: 'toolbar_____',
          title: '书签栏',
          children: [{ id: 'folder-a', title: 'A片', children: [{ id: 'b1', title: 'A', url: 'https://a.com' }] }],
        },
        {
          id: 'menu________',
          title: '其他书签',
          children: [{ id: 'folder-b', title: '归档', children: [] }],
        },
      ],
    },
  ];

  const action = createSuggestionGenerationAction({
    getSettings: async () => ({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        enabled: true,
        provider: 'openai',
        profiles: { openai: { baseUrl: 'https://a.com', apiKey: 'k', model: 'm', openaiApiMode: 'responses' } },
        maxBookmarks: 10,
      },
    }),
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    getTree: async () => tree,
    pickScopedNodes: (input) => pickScopedNodes(input, ['folder-a']),
    getScopeIds: () => ['folder-a'],
    setAbortController: () => {},
    getSuggestions: async () => [],
    setSuggestions: async () => {},
    restoreSuggestions: async () => {},
    clearSuggestions: async () => {},
    updateReviewStage: () => {},
    pushLog: async () => {},
    throwIfAborted: () => {},
    createAiService: ((() => ({
      analyzeBookmarks: async (bookmarks: Bookmark[], context: string) => {
        bookmarksSeen = bookmarks;
        contextSeen = context;
        return [];
      },
    })) as unknown) as typeof import('@/core/ai/service').AIService.create,
  });

  await action.run();

  assert.deepEqual(bookmarksSeen.map((item) => item.id), ['b1']);
  assert.match(contextSeen, /folder-a \| .*A片/);
  assert.doesNotMatch(contextSeen, /folder-b \| .*归档/);
});

test('createSuggestionGenerationAction 不会把待处理类目录提供给 AI 作为可移动目标', async () => {
  let contextSeen = '';

  const action = createSuggestionGenerationAction({
    getSettings: async () => ({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        enabled: true,
        provider: 'openai',
        profiles: { openai: { baseUrl: 'https://a.com', apiKey: 'k', model: 'm', openaiApiMode: 'responses' } },
        maxBookmarks: 10,
      },
    }),
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    getTree: async () => scopedOrganizeTree,
    pickScopedNodes: (tree) => tree,
    getScopeIds: () => ['toolbar_____'],
    setAbortController: () => {},
    getSuggestions: async () => [],
    setSuggestions: async () => {},
    restoreSuggestions: async () => {},
    clearSuggestions: async () => {},
    updateReviewStage: () => {},
    pushLog: async () => {},
    throwIfAborted: () => {},
    createAiService: ((() => ({
      analyzeBookmarks: async (_bookmarks: Bookmark[], context: string) => {
        contextSeen = context;
        return [];
      },
    })) as unknown) as typeof import('@/core/ai/service').AIService.create,
  });

  await action.run();

  assert.match(contextSeen, /folder-jav \| root\/书签栏\/JAV/);
  assert.doesNotMatch(contextSeen, /333 \| 书签栏\/JAV\/待/);
});

test('createSuggestionGenerationAction 取消时记录日志并继续抛出', async () => {
  const logs: string[] = [];
  const action = createSuggestionGenerationAction({
    getSettings: async () => ({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        enabled: true,
        provider: 'openai',
        profiles: { openai: { baseUrl: 'https://a.com', apiKey: 'k', model: 'm', openaiApiMode: 'responses' } },
        maxBookmarks: 1,
      },
    }),
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    getTree: async () => bookmarkTree,
    pickScopedNodes: (tree) => tree,
    getScopeIds: () => [],
    setAbortController: () => {},
    getSuggestions: async () => [],
    setSuggestions: async () => {},
    restoreSuggestions: async (_next: ActionableSuggestion[]) => {},
    clearSuggestions: async () => {},
    updateReviewStage: () => {},
    pushLog: async (message) => { logs.push(message); },
    throwIfAborted: () => {},
    createAiService: ((() => ({
      analyzeBookmarks: async () => { throw new DOMException('stop', 'AbortError'); },
    })) as unknown) as typeof import('@/core/ai/service').AIService.create,
  });

  await assert.rejects(() => action.run(), (error: unknown) => error instanceof DOMException && error.name === 'AbortError');
  assert.equal(logs[logs.length - 1], '已取消生成整理建议');
});

test('createSuggestionGenerationAction 成功后写日志失败时不回滚 suggestions_ready 与建议结果', async () => {
  let stage = '';
  let savedSuggestions: BookmarkSuggestion[] = [];

  const action = createSuggestionGenerationAction({
    getSettings: async () => ({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        enabled: true,
        provider: 'openai',
        profiles: { openai: { baseUrl: 'https://a.com', apiKey: 'k', model: 'm', openaiApiMode: 'responses' } },
        maxBookmarks: 1,
      },
    }),
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    getTree: async () => bookmarkTree,
    pickScopedNodes: (tree) => tree,
    getScopeIds: () => [],
    setAbortController: () => {},
    getSuggestions: async () => [],
    setSuggestions: async (next) => { savedSuggestions = next; },
    restoreSuggestions: async (_next: ActionableSuggestion[]) => {},
    clearSuggestions: async () => { savedSuggestions = []; },
    updateReviewStage: (next) => { stage = next; },
    pushLog: async (_message, level) => {
      if (level === 'info') {
        throw new Error('log failed');
      }
    },
    throwIfAborted: () => {},
    createAiService: ((() => ({
      analyzeBookmarks: async () => ([{ id: 's1', type: 'rename', sourceId: '1', confidence: 1, reason: 'r', newName: 'N' }] as BookmarkSuggestion[]),
    })) as unknown) as typeof import('@/core/ai/service').AIService.create,
  });

  await assert.doesNotReject(() => action.run());
  assert.equal(stage, 'suggestions_ready');
  assert.equal(savedSuggestions.length, 1);
});

test('createSuggestionGenerationAction 更新 suggestions_ready 失败时会恢复原 suggestions', async () => {
  const originalSuggestions = [createSuggestion('old-1'), createSuggestion('old-2')];
  let savedSuggestions: ActionableSuggestion[] = structuredClone(originalSuggestions);

  const action = createSuggestionGenerationAction({
    getSettings: async () => ({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        enabled: true,
        provider: 'openai',
        profiles: { openai: { baseUrl: 'https://a.com', apiKey: 'k', model: 'm', openaiApiMode: 'responses' } },
        maxBookmarks: 1,
      },
    }),
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    getTree: async () => bookmarkTree,
    pickScopedNodes: (tree) => tree,
    getScopeIds: () => [],
    setAbortController: () => {},
    getSuggestions: async () => savedSuggestions,
    setSuggestions: async (next) => { savedSuggestions = next; },
    restoreSuggestions: async (next: ActionableSuggestion[]) => { savedSuggestions = next; },
    clearSuggestions: async () => { savedSuggestions = []; },
    updateReviewStage: () => { throw new Error('stage failed'); },
    pushLog: async () => {},
    throwIfAborted: () => {},
    createAiService: ((() => ({
      analyzeBookmarks: async () => ([{ id: 's1', type: 'rename', sourceId: '1', confidence: 1, reason: 'r', newName: 'N' }] as BookmarkSuggestion[]),
    })) as unknown) as typeof import('@/core/ai/service').AIService.create,
  });

  await assert.rejects(() => action.run(), /stage failed/);
  assert.deepEqual(savedSuggestions, originalSuggestions);
});

test('createSuggestionGenerationAction 清空空建议后更新 suggestions_ready 失败时会恢复原 suggestions', async () => {
  const originalSuggestions = [createSuggestion('old-1')];
  let savedSuggestions: ActionableSuggestion[] = structuredClone(originalSuggestions);

  const action = createSuggestionGenerationAction({
    getSettings: async () => ({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        enabled: true,
        provider: 'openai',
        profiles: { openai: { baseUrl: 'https://a.com', apiKey: 'k', model: 'm', openaiApiMode: 'responses' } },
        maxBookmarks: 1,
      },
    }),
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    getTree: async () => [],
    pickScopedNodes: (tree) => tree,
    getScopeIds: () => [],
    setAbortController: () => {},
    getSuggestions: async () => savedSuggestions,
    setSuggestions: async (next) => { savedSuggestions = next; },
    restoreSuggestions: async (next: ActionableSuggestion[]) => { savedSuggestions = next; },
    clearSuggestions: async () => { savedSuggestions = []; },
    updateReviewStage: () => { throw new Error('stage failed'); },
    pushLog: async () => {},
    throwIfAborted: () => {},
    createAiService: ((() => ({
      analyzeBookmarks: async () => [] as BookmarkSuggestion[],
    })) as unknown) as typeof import('@/core/ai/service').AIService.create,
  });

  await assert.rejects(() => action.run(), /stage failed/);
  assert.deepEqual(savedSuggestions, originalSuggestions);
});

test('createSuggestionGenerationAction 输出 B 原版所需的 5 条真实流程语义', async () => {
  const sixBookmarks: BookmarkNode[] = Array.from({ length: 6 }, (_, index) => ({
    id: `${index + 1}`,
    title: `Bookmark ${index + 1}`,
    url: `https://example.com/${index + 1}`,
  }));
  const updates: ReviewProgressUpdate[] = [];

  const action = createSuggestionGenerationAction({
    getSettings: async () => ({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        enabled: true,
        provider: 'openai',
        profiles: { openai: { baseUrl: 'https://a.com', apiKey: 'k', model: 'm', openaiApiMode: 'responses' } },
        maxBookmarks: 10,
      },
    }),
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    getTree: async () => sixBookmarks,
    pickScopedNodes: (tree) => tree,
    getScopeIds: () => ['root-1'],
    setAbortController: () => {},
    getSuggestions: async () => [],
    setSuggestions: async () => {},
    restoreSuggestions: async () => {},
    clearSuggestions: async () => {},
    updateReviewStage: () => {},
    pushLog: async () => {},
    throwIfAborted: () => {},
    createAiService: ((() => ({
      analyzeBookmarks: async () => [] as BookmarkSuggestion[],
    })) as unknown) as typeof import('@/core/ai/service').AIService.create,
  });

  await action.run(undefined, (state) => {
    updates.push(state);
  });

  const analyzeUpdate = updates.find((state) => state.currentStepLabel === '正在分批分析书签');
  const last = updates[updates.length - 1];

  assert.ok(analyzeUpdate);
  assert.deepEqual(analyzeUpdate.steps?.map((step) => step.label), [
    '正在读取已筛选的书签',
    '正在准备整理内容',
    '正在分批分析书签',
    '正在写入整理建议',
    '整理建议已生成',
  ]);
  assert.equal(analyzeUpdate.steps?.find((step) => step.state === 'active')?.detail, '当前批次：正在分析 6 个书签');
  assert.ok(last);
  assert.equal(last.currentStepLabel, '整理建议已生成');
});

test('createSuggestionGenerationAction 会说明候选书签如何分到 AI 判断与规则直处', async () => {
  const updates: ReviewProgressUpdate[] = [];
  const scopedTree: BookmarkNode[] = [
    { id: '1', title: 'Bookmark 1', url: 'https://example.com/1' },
    { id: '2', title: 'Bookmark 2', url: 'https://example.com/2' },
    { id: '3', title: 'Bookmark 3', url: 'https://example.com/3' },
    { id: '4', title: 'Bookmark 4', url: 'https://example.com/4' },
    { id: '5', title: 'Bookmark 5', url: 'https://example.com/5' },
    { id: '6', title: 'Bookmark 6', url: 'https://example.com/6' },
  ];

  const action = createSuggestionGenerationAction({
    getSettings: async () => ({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        enabled: true,
        provider: 'openai',
        profiles: { openai: { baseUrl: 'https://a.com', apiKey: 'k', model: 'm', openaiApiMode: 'responses' } },
        maxBookmarks: 10,
      },
    }),
    loadTaskResults: async () => ({
      brokenLinks: {
        id: 'broken-1',
        type: 'broken_links',
        createdAt: 'now',
        total: 2,
        checked: 2,
        flagged: 2,
        confirmed: true,
        items: [
          { id: '1', title: 'Bookmark 1', url: 'https://example.com/1', status: 'broken', message: '404', selected: true },
          { id: '2', title: 'Bookmark 2', url: 'https://example.com/2', status: 'broken', message: '404', selected: true },
        ],
      },
      duplicateBookmarks: {
        id: 'dup-1',
        type: 'duplicate_bookmarks',
        createdAt: 'now',
        total: 2,
        groups: 1,
        confirmed: true,
        items: [{
          id: 'group-1',
          url: 'https://example.com/3',
          count: 2,
          items: [
            { id: '3', title: 'Bookmark 3', url: 'https://example.com/3', parentTitle: '目录', dateAdded: 2, selected: false },
            { id: '4', title: 'Bookmark 4', url: 'https://example.com/3', parentTitle: '目录', dateAdded: 1, selected: true },
          ],
        }],
      },
    }),
    getTree: async () => scopedTree,
    pickScopedNodes: (tree) => tree,
    getScopeIds: () => ['root-1'],
    setAbortController: () => {},
    getSuggestions: async () => [],
    setSuggestions: async () => {},
    restoreSuggestions: async () => {},
    clearSuggestions: async () => {},
    updateReviewStage: () => {},
    pushLog: async () => {},
    throwIfAborted: () => {},
    createAiService: ((() => ({
      analyzeBookmarks: async () => [] as BookmarkSuggestion[],
    })) as unknown) as typeof import('@/core/ai/service').AIService.create,
  });

  await action.run(undefined, (state) => {
    updates.push(state);
  });

  assert.ok(updates.some((state) => state.logs.includes('读取筛选范围，发现 6 个候选书签')));
  assert.ok(updates.some((state) => state.logs.includes('候选已分类：3 个进入 AI 判断，3 个按规则直接处理')));
});

test('createSuggestionGenerationAction 会把可移动目录候选传给 AI，便于生成 move 建议', async () => {
  const scopedTree: BookmarkNode[] = [{
    id: '1',
    title: '书签栏',
    children: [{
      id: 'folder-1',
      title: '百科',
      children: [{
        id: 'bookmark-1',
        title: 'Wikipedia',
        url: 'https://wikipedia.org',
      }],
    }, {
      id: 'folder-2',
      title: '前端',
      children: [],
    }],
  }];
  let capturedContext = '';

  const action = createSuggestionGenerationAction({
    getSettings: async () => ({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        enabled: true,
        provider: 'openai',
        profiles: { openai: { baseUrl: 'https://a.com', apiKey: 'k', model: 'm', openaiApiMode: 'responses' } },
        maxBookmarks: 10,
      },
    }),
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    getTree: async () => scopedTree,
    pickScopedNodes: (tree) => tree,
    getScopeIds: () => ['1'],
    setAbortController: () => {},
    getSuggestions: async () => [],
    setSuggestions: async () => {},
    restoreSuggestions: async () => {},
    clearSuggestions: async () => {},
    updateReviewStage: () => {},
    pushLog: async () => {},
    throwIfAborted: () => {},
    createAiService: ((() => ({
      analyzeBookmarks: async (_bookmarks: BookmarkSuggestion[], context: string) => {
        capturedContext = context;
        return [] as BookmarkSuggestion[];
      },
    })) as unknown) as typeof import('@/core/ai/service').AIService.create,
  });

  await action.run();

  assert.match(capturedContext, /可用目录/);
  assert.match(capturedContext, /folder-1 \| 书签栏\/百科/);
  assert.match(capturedContext, /folder-2 \| 书签栏\/前端/);
});

test('createSuggestionGenerationAction 只有 create_folder 建议时也会保留下来', async () => {
  let savedSuggestions: ActionableSuggestion[] = [];
  let stage = '';
  const action = createSuggestionGenerationAction({
    getSettings: async () => ({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        enabled: true,
        provider: 'openai',
        profiles: { openai: { baseUrl: 'https://a.com', apiKey: 'k', model: 'm', openaiApiMode: 'responses' } },
        maxBookmarks: 10,
      },
    }),
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    getTree: async () => bookmarkTree,
    pickScopedNodes: (tree) => tree,
    getScopeIds: () => [],
    setAbortController: () => {},
    getSuggestions: async () => [],
    setSuggestions: async (next) => { savedSuggestions = next; },
    restoreSuggestions: async () => {},
    setCurrentSuggestions: (next) => { savedSuggestions = next; },
    clearSuggestions: async () => { savedSuggestions = []; },
    updateReviewStage: (next) => { stage = next; },
    pushLog: async () => {},
    throwIfAborted: () => {},
    createAiService: ((() => ({
      analyzeBookmarks: async () => ([{
        id: 'draft-1',
        type: 'create_folder',
        sourceId: '1',
        draftParentId: 'toolbar_____',
        draftFolderName: '待整理',
        draftFolderPath: '书签栏 / 待整理',
        confidence: 0.91,
        reason: '现有目录都不合适，建议补一个待整理目录。',
      }] as BookmarkSuggestion[]),
    })) as unknown) as typeof import('@/core/ai/service').AIService.create,
  });

  await action.run();

  assert.equal(stage, 'suggestions_ready');
  assert.equal(savedSuggestions.length, 1);
  assert.equal(savedSuggestions[0]?.type, 'create_folder');
  assert.equal(savedSuggestions[0]?.draftFolderPath, '书签栏 / 待整理');
});

test('createSuggestionGenerationAction 会过滤目标等于当前目录的 move 建议', async () => {
  let savedSuggestions: ActionableSuggestion[] = [];

  const action = createSuggestionGenerationAction({
    getSettings: async () => ({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        enabled: true,
        provider: 'openai',
        profiles: { openai: { baseUrl: 'https://a.com', apiKey: 'k', model: 'm', openaiApiMode: 'responses' } },
        maxBookmarks: 10,
      },
    }),
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    getTree: async () => scopedOrganizeTree,
    pickScopedNodes: (tree) => tree,
    getScopeIds: () => ['toolbar_____'],
    setAbortController: () => {},
    getSuggestions: async () => [],
    setSuggestions: async (next) => { savedSuggestions = next; },
    setCurrentSuggestions: (next) => { savedSuggestions = next; },
    restoreSuggestions: async () => {},
    clearSuggestions: async () => { savedSuggestions = []; },
    updateReviewStage: () => {},
    pushLog: async () => {},
    throwIfAborted: () => {},
    createAiService: ((() => ({
      analyzeBookmarks: async () => ([{
        id: 'move-same-folder',
        type: 'move',
        sourceId: 'bookmark-other-1',
        newParentId: 'folder-other',
        confidence: 0.92,
        reason: '移动到其他目录更合适',
      }] as BookmarkSuggestion[]),
    })) as unknown) as typeof import('@/core/ai/service').AIService.create,
  });

  await action.run();

  assert.equal(savedSuggestions.length, 0);
});

test('createSuggestionGenerationAction 会过滤移入待目录的 move 建议', async () => {
  let savedSuggestions: ActionableSuggestion[] = [];

  const action = createSuggestionGenerationAction({
    getSettings: async () => ({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        enabled: true,
        provider: 'openai',
        profiles: { openai: { baseUrl: 'https://a.com', apiKey: 'k', model: 'm', openaiApiMode: 'responses' } },
        maxBookmarks: 10,
      },
    }),
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    getTree: async () => scopedOrganizeTree,
    pickScopedNodes: (tree) => tree,
    getScopeIds: () => ['toolbar_____'],
    setAbortController: () => {},
    getSuggestions: async () => [],
    setSuggestions: async (next) => { savedSuggestions = next; },
    setCurrentSuggestions: (next) => { savedSuggestions = next; },
    restoreSuggestions: async () => {},
    clearSuggestions: async () => { savedSuggestions = []; },
    updateReviewStage: () => {},
    pushLog: async () => {},
    throwIfAborted: () => {},
    createAiService: ((() => ({
      analyzeBookmarks: async () => ([{
        id: 'move-temp-folder',
        type: 'move',
        sourceId: 'bookmark-jav-1',
        newParentId: 'folder-jav-pending',
        confidence: 0.9,
        reason: '存在更具体的待整理目录',
      }] as BookmarkSuggestion[]),
    })) as unknown) as typeof import('@/core/ai/service').AIService.create,
  });

  await action.run();

  assert.equal(savedSuggestions.length, 0);
});

test('createSuggestionGenerationAction 会保留语义冲突的 move 建议供用户审查', async () => {
  let savedSuggestions: ActionableSuggestion[] = [];

  const action = createSuggestionGenerationAction({
    getSettings: async () => ({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        enabled: true,
        provider: 'openai',
        profiles: { openai: { baseUrl: 'https://a.com', apiKey: 'k', model: 'm', openaiApiMode: 'responses' } },
        maxBookmarks: 10,
      },
    }),
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    getTree: async () => scopedOrganizeTree,
    pickScopedNodes: (tree) => tree,
    getScopeIds: () => ['toolbar_____'],
    setAbortController: () => {},
    getSuggestions: async () => [],
    setSuggestions: async (next) => { savedSuggestions = next; },
    setCurrentSuggestions: (next) => { savedSuggestions = next; },
    restoreSuggestions: async () => {},
    clearSuggestions: async () => { savedSuggestions = []; },
    updateReviewStage: () => {},
    pushLog: async () => {},
    throwIfAborted: () => {},
    createAiService: ((() => ({
      analyzeBookmarks: async () => ([{
        id: 'move-tieba-to-jav',
        type: 'move',
        sourceId: 'bookmark-tieba-1',
        newParentId: 'folder-jav',
        confidence: 0.93,
        reason: '移动到 JAV 目录可统一管理贴吧相关资源',
      }] as BookmarkSuggestion[]),
    })) as unknown) as typeof import('@/core/ai/service').AIService.create,
  });

  await action.run();

  assert.equal(savedSuggestions.length, 1);
  assert.equal(savedSuggestions[0]?.type, 'move');
  assert.equal(savedSuggestions[0]?.newParentId, 'folder-jav');
});

test('createSuggestionGenerationAction 空结果终态会保留候选与已分析统计', async () => {
  const updates: ReviewProgressUpdate[] = [];

  const action = createSuggestionGenerationAction({
    getSettings: async () => ({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        enabled: true,
        provider: 'openai',
        profiles: { openai: { baseUrl: 'https://a.com', apiKey: 'k', model: 'm', openaiApiMode: 'responses' } },
        maxBookmarks: 10,
      },
    }),
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    getTree: async () => scopedOrganizeTree,
    pickScopedNodes: (tree) => tree,
    getScopeIds: () => ['toolbar_____'],
    setAbortController: () => {},
    getSuggestions: async () => [],
    setSuggestions: async () => {},
    setCurrentSuggestions: () => {},
    restoreSuggestions: async () => {},
    clearSuggestions: async () => {},
    updateReviewStage: () => {},
    pushLog: async () => {},
    throwIfAborted: () => {},
    createAiService: ((() => ({
      analyzeBookmarks: async () => ([{
        id: 'move-same-folder',
        type: 'move',
        sourceId: 'bookmark-other-1',
        newParentId: 'folder-other',
        confidence: 0.9,
        reason: '移动到当前目录',
      }] as BookmarkSuggestion[]),
    })) as unknown) as typeof import('@/core/ai/service').AIService.create,
  });

  await action.run(undefined, (state) => updates.push(state));

  const finalUpdate = updates[updates.length - 1];
  assert.equal(finalUpdate?.title, '整理建议已生成');
  assert.equal(finalUpdate?.totalCount, 3);
  assert.equal(finalUpdate?.processedCount, 3);
  assert.ok(finalUpdate?.logs.some((log: string) => /已过滤 1 条无效整理建议/.test(log)));
});

test('createSuggestionGenerationAction 会保留独立 rename 建议', async () => {
  let savedSuggestions: ActionableSuggestion[] = [];

  const action = createSuggestionGenerationAction({
    getSettings: async () => ({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        enabled: true,
        provider: 'openai',
        profiles: { openai: { baseUrl: 'https://a.com', apiKey: 'k', model: 'm', openaiApiMode: 'responses' } },
        maxBookmarks: 10,
      },
    }),
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    getTree: async () => scopedOrganizeTree,
    pickScopedNodes: (tree) => tree,
    getScopeIds: () => ['toolbar_____'],
    setAbortController: () => {},
    getSuggestions: async () => [],
    setSuggestions: async (next) => { savedSuggestions = next; },
    setCurrentSuggestions: (next) => { savedSuggestions = next; },
    restoreSuggestions: async () => {},
    clearSuggestions: async () => { savedSuggestions = []; },
    updateReviewStage: () => {},
    pushLog: async () => {},
    throwIfAborted: () => {},
    createAiService: ((() => ({
      analyzeBookmarks: async () => ([{
        id: 'rename-tieba-title',
        type: 'rename',
        sourceId: 'bookmark-tieba-1',
        newName: '贴吧表情图包',
        confidence: 0.86,
        reason: '原标题过长且冗余',
      }] as BookmarkSuggestion[]),
    })) as unknown) as typeof import('@/core/ai/service').AIService.create,
  });

  await action.run();

  assert.equal(savedSuggestions.length, 1);
  assert.equal(savedSuggestions[0]?.type, 'rename');
  assert.equal(savedSuggestions[0]?.newName, '贴吧表情图包');
});

test('createSuggestionGenerationAction 会过滤从正常目录降级移动到待目录的建议', async () => {
  let savedSuggestions: ActionableSuggestion[] = [];

  const action = createSuggestionGenerationAction({
    getSettings: async () => ({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        enabled: true,
        provider: 'openai',
        profiles: { openai: { baseUrl: 'https://a.com', apiKey: 'k', model: 'm', openaiApiMode: 'responses' } },
        maxBookmarks: 10,
      },
    }),
    loadTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
    getTree: async () => scopedOrganizeTree,
    pickScopedNodes: (tree) => tree,
    getScopeIds: () => ['toolbar_____'],
    setAbortController: () => {},
    getSuggestions: async () => [],
    setSuggestions: async (next) => { savedSuggestions = next; },
    setCurrentSuggestions: (next) => { savedSuggestions = next; },
    restoreSuggestions: async () => {},
    clearSuggestions: async () => { savedSuggestions = []; },
    updateReviewStage: () => {},
    pushLog: async () => {},
    throwIfAborted: () => {},
    createAiService: ((() => ({
      analyzeBookmarks: async () => ([{
        id: 'move-to-pending',
        type: 'move',
        sourceId: 'bookmark-jav-1',
        newParentId: 'folder-jav-pending',
        confidence: 0.91,
        reason: '建议先放入待目录。',
      }] as BookmarkSuggestion[]),
    })) as unknown) as typeof import('@/core/ai/service').AIService.create,
  });

  await action.run();

  assert.deepEqual(savedSuggestions, []);
});

test('buildFolderContext 会保留空目录作为可移动目标候选', () => {
  const scopedTree: BookmarkNode[] = [{
    id: '1',
    title: '书签栏',
    children: [{
      id: 'folder-1',
      title: '百科',
      children: [{
        id: 'bookmark-1',
        title: 'Wikipedia',
        url: 'https://wikipedia.org',
      }],
    }, {
      id: 'folder-2',
      title: '前端',
      children: [],
    }],
  }];

  const context = buildFolderContext(scopedTree);

  assert.match(context, /folder-1 \| 书签栏\/百科/);
  assert.match(context, /folder-2 \| 书签栏\/前端/);
});
