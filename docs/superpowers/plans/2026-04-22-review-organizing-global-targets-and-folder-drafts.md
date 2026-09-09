# Review Organizing Global Targets And Folder Drafts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让整理书签继续只分析当前选中范围内的书签，但移动决策可参考全库目录，并支持 AI 在建议阶段提出“预创建目录”，在应用时再真正创建目录并完成移动。

**Architecture:** 生成链路拆成“作用对象”和“目标目录池”两部分：书签候选仍来自 `pickScopedNodes(scopeIds)`，目录候选改为全树递归目录。AI 建议类型在现有 `rename/move/delete` 之外补一个目录草案载体，但仍统一落入建议流和应用流，应用阶段负责先创建缺失目录再执行移动，不新增用户说明文案。

**Tech Stack:** React、TypeScript、Chrome/Firefox bookmarks adapter、Node test runner (`tsx --test`)

---

### Task 1: 扩展建议数据模型与 AI 解析

**Files:**
- Modify: `src/core/types/suggestion.ts`
- Modify: `src/core/ai/service.ts`
- Test: `src/lib/__tests__/ai-service.test.ts`

- [ ] **Step 1: 写失败测试，定义新目录草案的解析结果**

```ts
test('AIService parseSuggestions 能解析 create_folder 草案并保留 parent/name/path', () => {
  const service = createOpenAIService();

  const suggestions = invokeParseSuggestions(
    service,
    JSON.stringify([
      {
        type: 'create_folder',
        sourceId: 'bookmark-1',
        draftParentId: 'toolbar_____',
        draftFolderName: '待整理',
        draftFolderPath: '书签栏/待整理',
        confidence: 0.82,
        reason: '现有目录都不合适，建议补一个待整理目录。',
      },
    ])
  );

  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0]?.type, 'create_folder');
  assert.equal(suggestions[0]?.draftParentId, 'toolbar_____');
  assert.equal(suggestions[0]?.draftFolderName, '待整理');
  assert.equal(suggestions[0]?.draftFolderPath, '书签栏/待整理');
});
```

- [ ] **Step 2: 跑测试确认当前会失败**

Run: `npx --yes tsx --test src/lib/__tests__/ai-service.test.ts`
Expected: FAIL，提示 `draftParentId` / `draftFolderName` / `create_folder` 不存在或被过滤

- [ ] **Step 3: 最小实现类型与解析扩展**

```ts
export type SuggestionType = 'rename' | 'move' | 'delete' | 'create_folder';

export interface BookmarkSuggestion {
  id: string;
  type: SuggestionType;
  sourceId: string;
  newName?: string;
  newParentId?: string;
  draftParentId?: string;
  draftFolderName?: string;
  draftFolderPath?: string;
  confidence: number;
  reason: string;
}
```

```ts
return parsed
  .filter((item) => item && typeof item === 'object')
  .map((item, index): BookmarkSuggestion => {
    const type = item.type;
    const sourceId = String(item.sourceId ?? '').replace(/^ID\s*=\s*/i, '').trim();
    const newName = typeof item.newName === 'string' ? item.newName.trim() : undefined;
    const newParentId = typeof item.newParentId === 'string' ? item.newParentId.trim() : undefined;
    const draftParentId = typeof item.draftParentId === 'string' ? item.draftParentId.trim() : undefined;
    const draftFolderName = typeof item.draftFolderName === 'string' ? item.draftFolderName.trim() : undefined;
    const draftFolderPath = typeof item.draftFolderPath === 'string' ? item.draftFolderPath.trim() : undefined;

    return {
      id: String(item.id ?? '').trim() || [type, sourceId, newName, newParentId, draftFolderPath].filter(Boolean).join(':') || `ai-suggestion-${index}`,
      type,
      sourceId,
      newName,
      newParentId,
      draftParentId,
      draftFolderName,
      draftFolderPath,
      confidence: typeof item.confidence === 'number' ? item.confidence : 0,
      reason: typeof item.reason === 'string' ? item.reason.trim() : '',
    };
  })
  .filter((item) => {
    if (!item.sourceId || !item.reason) return false;
    if (!['rename', 'move', 'delete', 'create_folder'].includes(item.type)) return false;
    if (item.type === 'rename' && !item.newName) return false;
    if (item.type === 'move' && !item.newParentId) return false;
    if (item.type === 'create_folder' && (!item.draftParentId || !item.draftFolderName || !item.draftFolderPath)) return false;
    return true;
  });
```

- [ ] **Step 4: 更新提示词，让 AI 可以返回目录草案**

```ts
请返回以下格式的 JSON：
[
  {
    "type": "rename|move|delete|create_folder",
    "sourceId": "书签ID",
    "newName": "新名称(仅rename需要)",
    "newParentId": "新文件夹ID(仅move需要)",
    "draftParentId": "父文件夹ID(仅create_folder需要)",
    "draftFolderName": "拟创建文件夹名称(仅create_folder需要)",
    "draftFolderPath": "拟创建文件夹完整路径(仅create_folder需要)",
    "confidence": 0.95,
    "reason": "建议原因"
  }
]

要求：
- create_folder 仅用于现有目录都不合适时
- create_folder 的 draftParentId 必须从可用目录里选
- create_folder 的 draftFolderPath 必须基于 draftParentId 对应路径继续向下补一层，不要虚构根路径
```

- [ ] **Step 5: 跑测试确认通过**

Run: `npx --yes tsx --test src/lib/__tests__/ai-service.test.ts`
Expected: PASS

### Task 2: 生成阶段拆分“书签作用范围”和“目录目标池”

**Files:**
- Modify: `src/lib/suggestion-generation.ts`
- Test: `src/lib/__tests__/suggestion-generation.test.ts`

- [ ] **Step 1: 写失败测试，锁定“书签只取 scope，目录取全库”**

```ts
test('createSuggestionGenerationAction 只分析选中范围书签，但会把全库目录提供给 AI', async () => {
  let bookmarksSeen: Bookmark[] = [];
  let contextSeen = '';

  const tree: BookmarkNode[] = [
    {
      id: '0',
      title: 'root',
      children: [
        { id: 'toolbar_____', title: '书签栏', children: [{ id: 'folder-a', title: 'A片', children: [{ id: 'b1', title: 'A', url: 'https://a.com' }] }] },
        { id: 'menu________', title: '其他书签', children: [{ id: 'folder-b', title: '归档', children: [] }] },
      ],
    },
  ];

  const action = createSuggestionGenerationAction({
    ...createBaseDeps(),
    getTree: async () => tree,
    pickScopedNodes: (input) => pickScopedNodes(input, ['folder-a']),
    createAiService: ((() => ({
      analyzeBookmarks: async (bookmarks, context) => {
        bookmarksSeen = bookmarks;
        contextSeen = context;
        return [];
      },
    })) as unknown) as typeof AIService.create,
  });

  await action.run();

  assert.deepEqual(bookmarksSeen.map((item) => item.id), ['b1']);
  assert.match(contextSeen, /folder-a \| 书签栏\/A片/);
  assert.match(contextSeen, /folder-b \| 其他书签\/归档/);
});
```

- [ ] **Step 2: 跑测试确认当前失败**

Run: `npx --yes tsx --test src/lib/__tests__/suggestion-generation.test.ts`
Expected: FAIL，当前上下文只包含 scope 内目录，不含全库目录

- [ ] **Step 3: 最小实现目录池拆分**

```ts
export const buildFolderContext = (tree: BookmarkNode[]) => {
  const folders: Array<{ id: string; path: string }> = [];
  // 保持现有递归，但入参改为全树
};

const tree = await deps.getTree();
const scopedTree = deps.pickScopedNodes(tree, deps.getScopeIds());
const { aiBookmarks, actionableSuggestions, bookmarkMap, blockedDeleteIds } = buildSuggestionCandidates(scopedTree, taskResults);
const folderContext = buildFolderContext(tree);
```

- [ ] **Step 4: 支持 AI 目录草案合并进建议流**

```ts
const rawSuggestions = dedupeSuggestions([...actionableSuggestions, ...mergeAiSuggestions(allAiSuggestions, bookmarkMap, blockedDeleteIds)]);

const folderDrafts = rawSuggestions.filter((item) => item.type === 'create_folder');
const executableSuggestions = rawSuggestions.filter((item) => item.type !== 'create_folder');

const suggestions = executableSuggestions.map((item) => {
  if (item.type !== 'move' || item.newParentId) {
    return item;
  }

  const matchingDraft = folderDrafts.find((draft) => draft.sourceId === item.sourceId);
  return matchingDraft
    ? { ...item, draftParentId: matchingDraft.draftParentId, draftFolderName: matchingDraft.draftFolderName, draftFolderPath: matchingDraft.draftFolderPath }
    : item;
});
```

- [ ] **Step 5: 跑测试确认通过**

Run: `npx --yes tsx --test src/lib/__tests__/suggestion-generation.test.ts`
Expected: PASS

### Task 3: 应用阶段先创建目录再移动，并在列表中展示目录草案

**Files:**
- Modify: `src/lib/suggestion-apply.ts`
- Modify: `src/lib/suggestion-entry-actions.ts`
- Modify: `src/lib/extension-action-bundle.ts`
- Modify: `src/components/review-suggestion-list.tsx`
- Test: `src/lib/__tests__/suggestion-apply.test.ts`
- Test: `src/lib/__tests__/review-suggestion-list.test.tsx`

- [ ] **Step 1: 写失败测试，锁定“先创建目录再移动”**

```ts
test('move suggestion 带目录草案时会先创建目录再移动', async () => {
  const suggestion: ActionableSuggestion = {
    ...baseSuggestion,
    type: 'move',
    newName: undefined,
    newParentId: undefined,
    draftParentId: 'toolbar_____',
    draftFolderName: '待整理',
    draftFolderPath: '书签栏 / 待整理',
  };

  const actions: Array<{ kind: string; sourceId: string; payload?: Record<string, string> }> = [];

  const result = await executeSuggestionApplications({
    suggestions: [suggestion],
    suggestionIds: ['s1'],
    nowIso: '2026-04-22T10:00:00.000Z',
    applyAction: async (action) => {
      actions.push(action as never);
      if (action.kind === 'create_folder') {
        return { parentId: 'created-folder' } as never;
      }
      return undefined as never;
    },
  });

  assert.deepEqual(actions.map((item) => item.kind), ['create_folder', 'move']);
  assert.equal(result.nextSuggestions[0]?.status, 'applied');
});
```

- [ ] **Step 2: 写失败测试，锁定目录草案在列表里可见**

```ts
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
      draftParentId: 'folder-1',
      draftFolderName: '深田咏美',
      draftFolderPath: '其他书签 / JAV / 深田咏美',
      selected: true,
      status: 'pending',
      origin: 'ai',
    },
  ];

  const markup = renderToStaticMarkup(createElement(ReviewSuggestionList, {
    suggestions,
    scopeGroups: [],
    onToggle: () => {},
    onTargetFolderChange: () => {},
  }));

  assert.match(markup, /其他书签 \/ JAV \/ 深田咏美/);
});
```

- [ ] **Step 3: 跑测试确认当前失败**

Run: `npx --yes tsx --test src/lib/__tests__/suggestion-apply.test.ts src/lib/__tests__/review-suggestion-list.test.tsx`
Expected: FAIL，当前没有 `create_folder` 执行分支，也没有目录草案展示

- [ ] **Step 4: 最小实现应用动作扩展**

```ts
if (suggestion.type === 'move' && (suggestion.manualTargetParentId || suggestion.newParentId || (suggestion.draftParentId && suggestion.draftFolderName))) {
  return {
    kind: 'move' as const,
    sourceId: suggestion.sourceId,
    payload: {
      parentId: suggestion.manualTargetParentId || suggestion.newParentId,
      draftParentId: suggestion.draftParentId,
      draftFolderName: suggestion.draftFolderName,
      draftFolderPath: suggestion.draftFolderPath,
    },
  };
}
```

```ts
if (action.kind === 'move' && !action.payload.parentId && action.payload.draftParentId && action.payload.draftFolderName) {
  const created = await payload.applyAction({
    kind: 'create_folder',
    sourceId: action.sourceId,
    payload: { parentId: action.payload.draftParentId, title: action.payload.draftFolderName, path: action.payload.draftFolderPath ?? action.payload.draftFolderName },
  });

  await payload.applyAction({
    kind: 'move',
    sourceId: action.sourceId,
    payload: { parentId: created.parentId },
  });
}
```

```ts
if (action.kind === 'create_folder') {
  const created = await deps.bookmarkAdapter.createBookmark({ title: action.payload.title, parentId: action.payload.parentId });
  return { parentId: created.id };
}
```

- [ ] **Step 5: 最小实现建议列表展示目录草案**

```tsx
const getMoveTargetLabel = (suggestion, folderOptions) => {
  if (suggestion.manualTargetParentTitle) return suggestion.manualTargetParentTitle;
  if (suggestion.newParentId) {
    const matched = folderOptions.find((option) => option.id === suggestion.newParentId);
    if (matched) return matched.path;
  }
  if (suggestion.draftFolderPath) return suggestion.draftFolderPath;
  return suggestion.draftFolderName ? `将创建：${suggestion.draftFolderName}` : '目标文件夹未找到';
};
```

- [ ] **Step 6: 跑测试确认通过**

Run: `npx --yes tsx --test src/lib/__tests__/suggestion-apply.test.ts src/lib/__tests__/review-suggestion-list.test.tsx`
Expected: PASS

### Task 4: 全量定向验证与构建

**Files:**
- Test: `src/lib/__tests__/ai-service.test.ts`
- Test: `src/lib/__tests__/suggestion-generation.test.ts`
- Test: `src/lib/__tests__/suggestion-apply.test.ts`
- Test: `src/lib/__tests__/review-suggestion-list.test.tsx`

- [ ] **Step 1: 运行整理链路相关测试**

Run: `npx --yes tsx --test src/lib/__tests__/ai-service.test.ts src/lib/__tests__/suggestion-generation.test.ts src/lib/__tests__/suggestion-apply.test.ts src/lib/__tests__/review-suggestion-list.test.tsx`
Expected: PASS

- [ ] **Step 2: 运行构建验证**

Run: `npm run build`
Expected: Build succeeds；允许保留已知 Vite warning：`src/lib/extension.ts` 同时被动态和静态导入
