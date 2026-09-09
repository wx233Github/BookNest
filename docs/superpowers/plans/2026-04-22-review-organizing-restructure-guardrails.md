# Review Organizing Restructure Guardrails Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让整理书签从“AI 直接吐建议”升级为“AI 先给偏重构式整理方向，本地再做语义过滤与重命名补强”，消除错移到临时目录、语义冲突 move、目标等于当前目录的无效 move，并恢复更稳定的 rename 建议产出。

**Architecture:** 保留现有 review UI 和 `ActionableSuggestion` 应用链路，不改用户操作方式。生成阶段新增本地 guardrails：先把目录语义分类为常规目录、临时目录、归档目录，再对 AI 返回的 move/rename/create_folder 做后置过滤与补强；同时增加 rename 候选启发式，让 AI 在 move 之外也更容易产出可用 rename。

**Tech Stack:** React、TypeScript、Chrome/Firefox bookmarks adapter、Node test runner (`tsx --test`)

---

### Task 1: 建立目录语义与无效 move 过滤

**Files:**
- Modify: `src/lib/suggestion-generation.ts`
- Test: `src/lib/__tests__/suggestion-generation.test.ts`

- [ ] **Step 1: 写失败测试，锁定“移动到当前目录”会被过滤掉**

```ts
test('createSuggestionGenerationAction 会过滤目标等于当前目录的 move 建议', async () => {
  let savedSuggestions: ActionableSuggestion[] = [];

  const action = createSuggestionGenerationAction({
    ...createBaseDeps(),
    getTree: async () => bookmarkTree,
    pickScopedNodes: (tree) => tree,
    setSuggestions: async (next) => { savedSuggestions = next; },
    setCurrentSuggestions: (next) => { savedSuggestions = next; },
    createAiService: ((() => ({
      analyzeBookmarks: async () => ([{
        id: 'move-1',
        type: 'move',
        sourceId: '1',
        newParentId: 'folder-jav',
        confidence: 0.91,
        reason: '建议移到 JAV 目录',
      }] as BookmarkSuggestion[]),
    })) as unknown) as typeof AIService.create,
  });

  await action.run();

  assert.equal(savedSuggestions.length, 0);
});
```

- [ ] **Step 2: 写失败测试，锁定“临时目录待”不会被当默认目标目录**

```ts
test('createSuggestionGenerationAction 会过滤移入临时目录的 move 建议', async () => {
  let savedSuggestions: ActionableSuggestion[] = [];

  const action = createSuggestionGenerationAction({
    ...createBaseDeps(),
    getTree: async () => bookmarkTreeWithTempFolder,
    pickScopedNodes: (tree) => tree,
    setSuggestions: async (next) => { savedSuggestions = next; },
    setCurrentSuggestions: (next) => { savedSuggestions = next; },
    createAiService: ((() => ({
      analyzeBookmarks: async () => ([{
        id: 'move-1',
        type: 'move',
        sourceId: '1',
        newParentId: 'folder-jav-pending',
        confidence: 0.88,
        reason: '存在更具体的待整理目录',
      }] as BookmarkSuggestion[]),
    })) as unknown) as typeof AIService.create,
  });

  await action.run();

  assert.equal(savedSuggestions.length, 0);
});
```

- [ ] **Step 3: 跑测试确认当前失败**

Run: `npx --yes tsx --test src/lib/__tests__/suggestion-generation.test.ts`
Expected: FAIL，当前逻辑不会过滤“目标等于当前目录”或“临时目录待”

- [ ] **Step 4: 在生成链路里加入目录语义分类与 move 过滤**

```ts
type FolderDescriptor = {
  id: string;
  path: string[];
  pathLabel: string;
  semantics: 'regular' | 'temporary' | 'archive';
};

const classifyFolderSemantics = (segments: string[]) => {
  const normalized = segments.join('/');
  if (/(^|\/)(待整理|待查看|待|临时|temp|todo)(\/|$)/i.test(normalized)) return 'temporary';
  if (/(^|\/)(归档|archive|失效链接归档)(\/|$)/i.test(normalized)) return 'archive';
  return 'regular';
};

const shouldKeepMoveSuggestion = (suggestion: ActionableSuggestion, folders: Map<string, FolderDescriptor>) => {
  if (suggestion.type !== 'move') return true;
  const targetId = suggestion.manualTargetParentId || suggestion.newParentId;
  if (!targetId) return true;

  const target = folders.get(targetId);
  if (!target) return true;
  if (suggestion.currentParentTitle && target.path[target.path.length - 1] === suggestion.currentParentTitle) return false;
  if (target.semantics === 'temporary') return false;
  return true;
};
```

- [ ] **Step 5: 跑测试确认通过**

Run: `npx --yes tsx --test src/lib/__tests__/suggestion-generation.test.ts`
Expected: PASS

### Task 2: 加强提示词与 rename 产出

**Files:**
- Modify: `src/core/ai/service.ts`
- Modify: `src/lib/suggestion-generation.ts`
- Test: `src/lib/__tests__/ai-service.test.ts`
- Test: `src/lib/__tests__/suggestion-generation.test.ts`

- [ ] **Step 1: 写失败测试，锁定提示词里必须包含“只输出变化”和“已合理则 keep/忽略”约束**

```ts
test('AIService analyzeBookmarks 会把只输出变化和避免无效移动写进提示词', async () => {
  let requestBody = '';
  globalThis.fetch = async (_input, init) => {
    requestBody = String(init?.body ?? '');
    return Response.json({ output_text: '[]' });
  };

  const service = createOpenAIService();
  await service.analyzeBookmarks([{ id: 'bookmark-1', title: '贴吧', url: 'https://tieba.baidu.com', parentId: null, parentPath: ['书签栏', '其他'], createdAt: '', modifiedAt: '', platform: 'chrome' }]);

  assert.match(requestBody, /只输出需要变化的书签/);
  assert.match(requestBody, /如果当前目录已经合理，不要输出 move/);
  assert.match(requestBody, /不要把书签移动到“待整理”这类临时目录/);
});
```

- [ ] **Step 2: 写失败测试，锁定“长标题书签至少会产出 rename 建议”**

```ts
test('createSuggestionGenerationAction 会为长标题且无 move 的书签保留 rename 建议', async () => {
  let savedSuggestions: ActionableSuggestion[] = [];

  const action = createSuggestionGenerationAction({
    ...createBaseDeps(),
    getTree: async () => longTitleBookmarkTree,
    pickScopedNodes: (tree) => tree,
    setSuggestions: async (next) => { savedSuggestions = next; },
    setCurrentSuggestions: (next) => { savedSuggestions = next; },
    createAiService: ((() => ({
      analyzeBookmarks: async () => ([{
        id: 'rename-1',
        type: 'rename',
        sourceId: '1',
        newName: '贴吧表情图包',
        confidence: 0.84,
        reason: '原标题过长且冗余',
      }] as BookmarkSuggestion[]),
    })) as unknown) as typeof AIService.create,
  });

  await action.run();

  assert.equal(savedSuggestions.length, 1);
  assert.equal(savedSuggestions[0]?.type, 'rename');
});
```

- [ ] **Step 3: 跑测试确认当前失败或约束缺失**

Run: `npx --yes tsx --test src/lib/__tests__/ai-service.test.ts src/lib/__tests__/suggestion-generation.test.ts`
Expected: FAIL，提示词不含新约束，rename 用例不稳定

- [ ] **Step 4: 最小实现提示词增强与 rename 补强日志**

```ts
要求：
- 只输出需要变化的书签；如果当前目录已经合理，不要输出 move
- 不要把书签移动到“待整理”“待查看”“临时”“归档”这类临时或归档目录，除非书签本身就是待处理/归档对象
- 如果标题过长、站点尾巴过重、信息密度差，优先输出 rename 或 move + rename
```

```ts
const renameHeuristicCandidates = aiBookmarks.filter((bookmark) => {
  const title = bookmark.title.trim();
  return title.length >= 24 || /(-\s*Official|官网|首页|Home$|Wikipedia$)/i.test(title);
});
```

- [ ] **Step 5: 跑测试确认通过**

Run: `npx --yes tsx --test src/lib/__tests__/ai-service.test.ts src/lib/__tests__/suggestion-generation.test.ts`
Expected: PASS

### Task 3: 增加语义冲突过滤，阻止“贴吧 -> JAV”这类错移

**Files:**
- Modify: `src/lib/suggestion-generation.ts`
- Test: `src/lib/__tests__/suggestion-generation.test.ts`

- [ ] **Step 1: 写失败测试，锁定明显语义冲突的 move 会被过滤**

```ts
test('createSuggestionGenerationAction 会过滤与目标目录语义冲突的 move 建议', async () => {
  let savedSuggestions: ActionableSuggestion[] = [];

  const action = createSuggestionGenerationAction({
    ...createBaseDeps(),
    getTree: async () => bookmarkTree,
    pickScopedNodes: (tree) => tree,
    setSuggestions: async (next) => { savedSuggestions = next; },
    setCurrentSuggestions: (next) => { savedSuggestions = next; },
    createAiService: ((() => ({
      analyzeBookmarks: async () => ([{
        id: 'move-1',
        type: 'move',
        sourceId: 'tieba-1',
        newParentId: 'folder-jav',
        confidence: 0.92,
        reason: '移动到 JAV 目录可统一管理贴吧资源',
      }] as BookmarkSuggestion[]),
    })) as unknown) as typeof AIService.create,
  });

  await action.run();

  assert.equal(savedSuggestions.length, 0);
});
```

- [ ] **Step 2: 跑测试确认当前失败**

Run: `npx --yes tsx --test src/lib/__tests__/suggestion-generation.test.ts`
Expected: FAIL，当前不会识别“贴吧”和“JAV”的语义冲突

- [ ] **Step 3: 在本地增加最小语义冲突表**

```ts
const inferBookmarkTopic = (bookmark: { title: string; url: string }) => {
  const source = `${bookmark.title} ${bookmark.url}`.toLowerCase();
  if (/tieba|贴吧/.test(source)) return 'community';
  if (/jav|javbus|javlibrary/.test(source)) return 'adult-video';
  if (/alteredqualia|three\.js|webgl|visual/i.test(source)) return 'creative-tech';
  return 'unknown';
};

const inferFolderTopic = (path: string[]) => {
  const source = path.join('/').toLowerCase();
  if (/jav/.test(source)) return 'adult-video';
  if (/社区|论坛|community/.test(source)) return 'community';
  if (/其他|misc|other/.test(source)) return 'general';
  return 'unknown';
};

if (bookmarkTopic !== 'unknown' && folderTopic !== 'unknown' && bookmarkTopic !== folderTopic && folderTopic !== 'general') {
  return false;
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npx --yes tsx --test src/lib/__tests__/suggestion-generation.test.ts`
Expected: PASS

### Task 4: 回归验证整理结果区摘要与构建

**Files:**
- Test: `src/lib/__tests__/review-workspace-results.test.tsx`
- Test: `src/lib/__tests__/review-suggestion-list.test.tsx`

- [ ] **Step 1: 跑整理相关回归测试**

Run: `npx --yes tsx --test src/lib/__tests__/ai-service.test.ts src/lib/__tests__/suggestion-generation.test.ts src/lib/__tests__/review-workspace-results.test.tsx src/lib/__tests__/review-suggestion-list.test.tsx src/lib/__tests__/suggestion-apply.test.ts src/lib/__tests__/suggestion-entry-actions.test.ts`
Expected: PASS

- [ ] **Step 2: 跑构建验证**

Run: `npm run build`
Expected: 构建通过；允许保留既有 `src/lib/extension.ts` 动态/静态导入 warning
