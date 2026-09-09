# Review Organizing Target Folder Grouping Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把整理书签建议区从“按书签逐条展示且每条底部带目标目录选择器”改成“按目标文件夹位置分组，组头统一控制目标目录，组内条目不再重复显示目标位置”。

**Architecture:** 保留 `ReviewWorkspaceResults` 的顶部摘要和底部应用区，把主要改造收敛到 `ReviewSuggestionList`。列表层先基于 suggestion 的当前最终目标目录重新分组，再把目标目录选择器提到分组头，组头改动时批量写回整组 `move` 项；删除项继续作为独立分组，折叠只依赖视觉状态而不出现提示文案。

**Tech Stack:** React、TypeScript、Node test runner (`tsx --test`)、现有 `Select` 组件、现有 extension API

---

### Task 1: 重写建议列表的数据分组模型

**Files:**
- Modify: `src/components/review-suggestion-list.tsx`
- Test: `src/lib/__tests__/review-suggestion-list.test.tsx`

- [ ] **Step 1: 写失败测试，锁定列表不再按单书签平铺，而是按目标目录分组渲染**

```ts
test('ReviewSuggestionList 会按目标文件夹位置分组渲染 move 建议', () => {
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
      onTargetFolderChange: () => {},
    })
  );

  assert.match(markup, /书签栏 \/ JAV \/ 深田咏美/);
  assert.equal((markup.match(/javbus\.com/g) ?? []).length, 2);
});
```

- [ ] **Step 2: 跑测试确认当前失败**

Run: `npx --yes tsx --test src/lib/__tests__/review-suggestion-list.test.tsx`
Expected: FAIL，当前实现仍按单书签平铺渲染，只有条目级目录选择器

- [ ] **Step 3: 在 `review-suggestion-list.tsx` 中新增分组结构，区分目标目录分组和删除分组**

```ts
type SuggestionBucket = {
  key: string;
  targetLabel: string;
  targetParentId: string | null;
  kind: 'target-folder' | 'delete';
  entries: SuggestionGroup[];
};

const buildSuggestionBuckets = (
  groups: SuggestionGroup[],
  folderOptions: Array<{ id: string; path: string }>
) => {
  const buckets = new Map<string, SuggestionBucket>();

  for (const group of groups) {
    const moveEntry = group.entries.find((entry) => entry.type === 'move');
    const targetLabel = moveEntry ? (moveEntry.manualTargetParentTitle || getMoveTargetLabel(moveEntry, folderOptions)) : '';
    const targetParentId = moveEntry ? (moveEntry.manualTargetParentId || moveEntry.newParentId || null) : null;
    const bucketKey = moveEntry ? `target:${targetLabel}` : 'delete';
    const bucketKind = moveEntry ? 'target-folder' : 'delete';

    const current = buckets.get(bucketKey);
    if (current) {
      current.entries.push(group);
      continue;
    }

    buckets.set(bucketKey, {
      key: bucketKey,
      targetLabel: bucketKind === 'delete' ? '删除项' : targetLabel,
      targetParentId,
      kind: bucketKind,
      entries: [group],
    });
  }

  return Array.from(buckets.values());
};
```

- [ ] **Step 4: 跑测试确认分组结果已经出现**

Run: `npx --yes tsx --test src/lib/__tests__/review-suggestion-list.test.tsx`
Expected: PASS 或进入下一类失败，证明已从单条平铺切到分组结构

### Task 2: 把目标目录选择器提到分组头，并让组头修改覆盖整组

**Files:**
- Modify: `src/components/review-suggestion-list.tsx`
- Test: `src/lib/__tests__/review-suggestion-list.test.tsx`

- [ ] **Step 1: 写失败测试，锁定条目底部不再出现目录选择器，组头会出现目录选择器**

```ts
test('ReviewSuggestionList 把目标目录选择器提到分组头，而不是每条条目底部', () => {
  const targetCalls: Array<{ suggestionId: string; payload: { parentId: string; parentTitle: string } }> = [];

  const markup = renderToStaticMarkup(
    createElement(ReviewSuggestionList, {
      suggestions: [{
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
      }],
      scopeGroups: [{
        id: 'toolbar',
        title: '书签栏',
        description: '',
        options: [{ id: 'folder-jav-actor', title: '深田咏美', path: '书签栏 / JAV / 深田咏美', count: 1, type: 'folder', parentId: 'folder-jav' }],
      }],
      onToggle: () => {},
      onTargetFolderChange: (suggestionId, payload) => { targetCalls.push({ suggestionId, payload }); },
    })
  );

  assert.match(markup, /书签栏 \/ JAV \/ 深田咏美/);
  assert.doesNotMatch(markup, /max-w-\[360px\]/);
});
```

- [ ] **Step 2: 跑测试确认当前失败**

Run: `npx --yes tsx --test src/lib/__tests__/review-suggestion-list.test.tsx`
Expected: FAIL，当前目录选择器仍在条目底部

- [ ] **Step 3: 最小实现组头目录选择器和整组覆盖写回**

```ts
const handleBucketTargetFolderChange = (
  bucket: SuggestionBucket,
  value: string,
  folderOptions: Array<{ id: string; path: string }>,
  onTargetFolderChange: (suggestionId: string, payload: { parentId: string; parentTitle: string }) => void
) => {
  const target = folderOptions.find((option) => option.id === value);
  if (!target) return;

  bucket.entries.forEach((group) => {
    group.entries
      .filter((entry) => entry.type === 'move')
      .forEach((entry) => {
        onTargetFolderChange(entry.id, { parentId: target.id, parentTitle: target.path });
      });
  });
};
```

- [ ] **Step 4: 从条目模板中删除 `moveEntry` 底部 `Select`，把 `Select` 移到分组头模板中**

```tsx
<div className="group-header-actions">
  <Select value={bucket.targetParentId ?? ''} onValueChange={(value) => handleBucketTargetFolderChange(bucket, value, folderOptions, onTargetFolderChange)}>
    <SelectTrigger className="h-8 text-xs">
      <Fragment>{bucket.targetLabel || '选择目标目录'}</Fragment>
    </SelectTrigger>
    <SelectContent>
      <SelectGroup>
        {folderOptions.map((option) => (
          <SelectItem key={option.id} value={option.id}>{option.path}</SelectItem>
        ))}
      </SelectGroup>
    </SelectContent>
  </Select>
</div>
```

- [ ] **Step 5: 跑测试确认组头目录选择器取代条目目录选择器**

Run: `npx --yes tsx --test src/lib/__tests__/review-suggestion-list.test.tsx`
Expected: PASS 或进入下一类折叠相关失败

### Task 3: 实现只靠视觉表达的折叠分组

**Files:**
- Modify: `src/components/review-suggestion-list.tsx`
- Test: `src/lib/__tests__/review-suggestion-list.test.tsx`

- [ ] **Step 1: 写失败测试，锁定折叠状态不出现“展开/收起”提示文字**

```ts
test('ReviewSuggestionList 的分组折叠只靠视觉状态，不显示展开收起文案', () => {
  const markup = renderToStaticMarkup(
    createElement(ReviewSuggestionList, {
      suggestions: [{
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
      }],
      scopeGroups: [{
        id: 'toolbar',
        title: '书签栏',
        description: '',
        options: [{ id: 'folder-jav-actor', title: '深田咏美', path: '书签栏 / JAV / 深田咏美', count: 1, type: 'folder', parentId: 'folder-jav' }],
      }],
      onToggle: () => {},
      onTargetFolderChange: () => {},
    })
  );

  assert.doesNotMatch(markup, /展开/);
  assert.doesNotMatch(markup, /收起/);
});
```

- [ ] **Step 2: 跑测试确认当前失败**

Run: `npx --yes tsx --test src/lib/__tests__/review-suggestion-list.test.tsx`
Expected: FAIL，当前或中间实现可能仍带文字型折叠提示

- [ ] **Step 3: 最小实现折叠状态，用 `details/summary` 和箭头图标表达，不放提示文字**

```tsx
<details className="rounded-xl border border-border/70 bg-background" open>
  <summary className="flex cursor-pointer list-none items-start justify-between gap-3 px-3 py-3">
    <div className="min-w-0">
      <div className="text-sm font-semibold text-foreground">{bucket.targetLabel}</div>
      <div className="mt-1 text-xs text-muted-foreground">{bucket.entries.length} 条书签</div>
    </div>
    <ChevronRight className="h-4 w-4 shrink-0 transition-transform group-open:rotate-90" />
  </summary>
  <div className="border-t border-border/70">...</div>
</details>
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npx --yes tsx --test src/lib/__tests__/review-suggestion-list.test.tsx`
Expected: PASS

### Task 4: 保住外层摘要和应用区行为不回退

**Files:**
- Modify: `src/components/review-workspace-results.tsx`
- Test: `src/lib/__tests__/review-workspace-results.test.tsx`

- [ ] **Step 1: 写失败测试，锁定顶部统计和底部应用区在新分组列表下仍存在**

```ts
test('ReviewWorkspaceResults 在目标文件夹分组模式下仍保留摘要统计和应用区', () => {
  const markup = renderToStaticMarkup(
    createElement(ReviewWorkspaceResults, {
      workflow: { stage: 'suggestions_ready', startedAt: '1', lastCompletedAt: '2' },
      suggestions: [
        {
          id: 'create-1',
          type: 'create_folder',
          sourceId: 'b1',
          sourceTitle: '深田咏美',
          sourceUrl: 'https://example.com',
          confidence: 0.9,
          reason: '建议建目录',
          draftParentId: 'toolbar',
          draftFolderName: '深田咏美',
          draftFolderPath: '书签栏 / JAV / 深田咏美',
          selected: true,
          status: 'pending',
          origin: 'ai',
        },
      ],
      taskResults: {},
      loading: null,
      generateProgress: null,
      onGenerateSuggestions: () => {},
      onRerunSuggestions: () => {},
      onCancelGenerateSuggestions: () => {},
      onApplySuggestions: () => {},
      onRefreshResults: async () => {},
      selectedScopeIds: [],
      scopeGroups: [],
    })
  );

  assert.match(markup, /新建目录/);
  assert.match(markup, /应用/);
});
```

- [ ] **Step 2: 跑测试确认当前行为被保护住**

Run: `npx --yes tsx --test src/lib/__tests__/review-workspace-results.test.tsx`
Expected: PASS 或暴露新列表接入导致的回归问题

- [ ] **Step 3: 如果接入新列表后有回归，做最小修正，保持 `ReviewWorkspaceResults` 只负责摘要和应用区**

```tsx
<ReviewSuggestionList
  suggestions={suggestions}
  scopeGroups={scopeGroups}
  onToggle={handleSuggestionToggle}
  onTargetFolderChange={handleSuggestionTargetFolder}
/>
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npx --yes tsx --test src/lib/__tests__/review-workspace-results.test.tsx`
Expected: PASS

### Task 5: 补回归验证并收口视觉实现

**Files:**
- Modify: `src/components/review-suggestion-list.tsx`
- Test: `src/lib/__tests__/review-suggestion-list.test.tsx`
- Test: `src/lib/__tests__/review-workspace-results.test.tsx`

- [ ] **Step 1: 用 `ui-ux-pro-max` 的约束检查新列表视觉是否符合现有页面风格**

```ts
// 检查点：
// 1. 组头选择器高度沿用现有 h-8 text-xs
// 2. 条目标题沿用 text-sm / line-clamp-2
// 3. 不增加新的重型卡片阴影系统
// 4. 折叠仅靠箭头和边框，不加入解释性文案
```

- [ ] **Step 2: 跑列表与结果区回归测试**

Run: `npx --yes tsx --test src/lib/__tests__/review-suggestion-list.test.tsx src/lib/__tests__/review-workspace-results.test.tsx`
Expected: PASS

- [ ] **Step 3: 跑构建验证**

Run: `npm run build`
Expected: build 成功；允许继续存在仓库当前已知的 Vite warning：`src/lib/extension.ts` 同时被动态和静态导入

- [ ] **Step 4: 提交**

```bash
git add docs/superpowers/specs/2026-04-24-review-organizing-target-folder-grouping-design.md docs/superpowers/plans/2026-04-24-review-organizing-target-folder-grouping-implementation.md src/components/review-suggestion-list.tsx src/components/review-workspace-results.tsx src/lib/__tests__/review-suggestion-list.test.tsx src/lib/__tests__/review-workspace-results.test.tsx
git commit -m "feat(review): 改成目标目录分组审查"
```
