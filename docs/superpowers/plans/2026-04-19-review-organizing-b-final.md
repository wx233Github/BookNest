# Review Organizing B Final Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将管理书签页“整理中”状态实现为已确认的 B 原版时间线样式，使用 5 条真实流程语义、只显示当前相关、去掉右上状态胶囊，并保持现有执行链路与取消/完成行为不变。

**Architecture:** 保持现有进度数据来源不变，继续由 `suggestion-generation.ts` 产出进度更新，再在 `ReviewProgressCard` 中把当前 `title + progress + logs` 重新组织成 B 原版时间线 UI。数据层只补最小语义映射字段，展示层负责把 5 条固定步骤语义和当前动态批次信息组合起来。

**Tech Stack:** React, TypeScript, Tailwind CSS, Node test runner, tsx

---

## File Structure

- Modify: `src/lib/suggestion-generation.ts`
  - 责任：把当前进度消息映射到稳定的 5 条步骤语义，并提供“当前相关”的动态信息来源。
- Modify: `src/components/review-progress-card.tsx`
  - 责任：把现有进度卡渲染成 B 原版时间线 UI。
- Modify: `src/lib/__tests__/suggestion-generation.test.ts`
  - 责任：验证真实整理链路会产出正确的 5 条步骤语义与当前批次细节。
- Create: `src/lib/__tests__/review-progress-card.test.tsx`
  - 责任：验证 B 原版时间线 UI 已按确认的细节渲染。
- Verify: `npm run build`
  - 责任：确认展示层改动未破坏构建。

### Task 1: Progress Semantics

**Files:**
- Modify: `src/lib/suggestion-generation.ts`
- Test: `src/lib/__tests__/suggestion-generation.test.ts`

- [ ] **Step 1: Write the failing test**

在 `src/lib/__tests__/suggestion-generation.test.ts` 追加一个新测试，卡住 5 条步骤语义和当前步骤的动态小字，不要直接复用用户示例句子。

```ts
test('createSuggestionGenerationAction 输出 B 原版所需的 5 条真实流程语义', async () => {
  const updates: ReviewProgressUpdate[] = [];

  const action = createSuggestionGenerationAction({
    getSettings: async () => createSettings(),
    loadTaskResults: async () => createTaskResults(),
    getTree: async () => createBookmarkTree(),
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
    createAiService: () => ({
      analyzeBookmarks: async () => [],
    }) as never,
  });

  await action.run(undefined, (state) => {
    updates.push(state);
  });

  const last = updates.at(-1);
  assert.ok(last);
  assert.deepEqual(last.steps?.map((step) => step.label), [
    '正在读取已筛选的书签',
    '正在准备整理内容',
    '正在分批分析书签',
    '正在写入整理建议',
    '整理建议已生成',
  ]);
  assert.equal(last.currentStepLabel, '整理建议已生成');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx --yes tsx --test src/lib/__tests__/suggestion-generation.test.ts`
Expected: FAIL，因为当前 `ReviewProgressUpdate` 还没有 `steps` / `currentStepLabel` 这种稳定步骤语义输出。

- [ ] **Step 3: Write minimal implementation**

在 `src/lib/suggestion-generation.ts` 里最小补充稳定语义映射，不改现有生成链路顺序。

```ts
export type ReviewProgressStep = {
  key: 'read' | 'prepare' | 'analyze' | 'write' | 'done';
  label: string;
  state: 'done' | 'active' | 'pending';
  detail?: string;
};

export type ReviewProgressUpdate = {
  title: string;
  percent?: number;
  logs: string[];
  indeterminate?: boolean;
  trailingLabel?: string;
  steps?: ReviewProgressStep[];
  currentStepLabel?: string;
};

const REVIEW_PROGRESS_LABELS = {
  read: '正在读取已筛选的书签',
  prepare: '正在准备整理内容',
  analyze: '正在分批分析书签',
  write: '正在写入整理建议',
  done: '整理建议已生成',
} as const;

const buildReviewProgressSteps = (
  current: keyof typeof REVIEW_PROGRESS_LABELS,
  detail?: string
): ReviewProgressStep[] => {
  const order: Array<keyof typeof REVIEW_PROGRESS_LABELS> = ['read', 'prepare', 'analyze', 'write', 'done'];
  const currentIndex = order.indexOf(current);

  return order.map((key, index) => ({
    key,
    label: REVIEW_PROGRESS_LABELS[key],
    state: index < currentIndex ? 'done' : index === currentIndex ? 'active' : 'pending',
    detail: key === current ? detail : undefined,
  }));
};
```

并把 `updateProgress(...)` 的调用扩成传入语义 key：

```ts
const updateProgress = (
  stepKey: keyof typeof REVIEW_PROGRESS_LABELS,
  title: string,
  message: string,
  options?: { percent?: number; indeterminate?: boolean; trailingLabel?: string; detail?: string }
) => {
  progressLogs = pushProgressLog(progressLogs, message);
  onProgress?.({
    title,
    logs: progressLogs,
    percent: options?.percent,
    indeterminate: options?.indeterminate,
    trailingLabel: options?.trailingLabel,
    currentStepLabel: REVIEW_PROGRESS_LABELS[stepKey],
    steps: buildReviewProgressSteps(stepKey, options?.detail),
  });
};
```

关键调用改成：

```ts
updateProgress('read', '正在读取筛选后的书签...', '正在读取筛选后的书签...', {
  percent: 10,
  trailingLabel: '10%',
});

updateProgress('prepare', '正在整理待清理项...', '正在整理待清理项...', {
  percent: 22,
  trailingLabel: '22%',
});

updateProgress('analyze', `正在分析第 ${index + 1}/${batches.length} 批...`, `[Batch ${index + 1}/${batches.length}] 正在分析 ${batch.length} 个待整理书签...`, {
  indeterminate: true,
  trailingLabel: `${index + 1}/${batches.length} 批`,
  detail: `当前批次：正在分析 ${batch.length} 个书签`,
});

updateProgress('write', '正在写入整理建议...', '正在写入整理建议...', {
  percent: 95,
  trailingLabel: '95%',
});

updateProgress('done', '整理建议已生成', `已生成 ${suggestions.length} 条整理建议。`, {
  percent: 100,
  trailingLabel: '100%',
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx --yes tsx --test src/lib/__tests__/suggestion-generation.test.ts`
Expected: PASS，且步骤语义是 `读取书签 → 准备整理内容 → 分批分析 → 写入建议 → 整理建议已生成`。

### Task 2: Render B Final Card

**Files:**
- Modify: `src/components/review-progress-card.tsx`
- Create: `src/lib/__tests__/review-progress-card.test.tsx`

- [ ] **Step 1: Write the failing test**

新建 `src/lib/__tests__/review-progress-card.test.tsx`，直接卡最终预览里已经确认的展示细节。

```tsx
import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { ReviewProgressCard } from '@/components/review-progress-card';

test('ReviewProgressCard 渲染 B 原版最终版时间线', () => {
  const markup = renderToStaticMarkup(
    createElement(ReviewProgressCard, {
      state: {
        title: '正在分析第 1/1 批...',
        percent: 58,
        logs: [],
        currentStepLabel: '正在分批分析书签',
        steps: [
          { key: 'read', label: '正在读取已筛选的书签', state: 'done' },
          { key: 'prepare', label: '正在准备整理内容', state: 'done' },
          { key: 'analyze', label: '正在分批分析书签', state: 'active', detail: '当前批次：正在分析 6 个书签' },
          { key: 'write', label: '正在写入整理建议', state: 'pending' },
          { key: 'done', label: '整理建议已生成', state: 'pending' },
        ],
      },
    })
  );

  assert.match(markup, /正在准备整理内容/);
  assert.match(markup, /当前批次：正在分析 6 个书签/);
  assert.match(markup, /整理建议已生成/);
  assert.match(markup, /✓/);
  assert.doesNotMatch(markup, /第 1 \/ 1 批/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx --yes tsx --test src/lib/__tests__/review-progress-card.test.tsx`
Expected: FAIL，因为当前组件还是旧的 `title + trailingLabel + 进度条 + logs`，没有时间线结构，也还会显示旧的 trailing label。

- [ ] **Step 3: Write minimal implementation**

在 `src/components/review-progress-card.tsx` 里按已确认的最终预览实现，不再显示右上胶囊，也不把未来步骤全部展开成重信息块。

```tsx
export function ReviewProgressCard({ state, className }: { state: ReviewProgressState; className?: string }) {
  const steps = state.steps ?? [];
  const completed = steps.filter((step) => step.state === 'done');
  const current = steps.find((step) => step.state === 'active') ?? null;
  const upcoming = steps.filter((step) => step.state === 'pending').slice(0, 2);

  return (
    <div className={cn('rounded-2xl border border-border bg-card px-5 py-4 shadow-sm', className)}>
      <div className="flex items-start gap-3">
        <div className="text-sm font-semibold text-foreground">整理书签</div>
      </div>

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
        {state.indeterminate ? (
          <div className="progress-flow-indeterminate h-full w-1/3 rounded-full bg-primary" />
        ) : (
          <div className="progress-flow-bar h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${Math.min(100, Math.max(0, state.percent ?? 0))}%` }} />
        )}
      </div>

      <div className="mt-4 space-y-3">
        {completed.map((step) => (
          <div key={step.key} className="grid grid-cols-[14px_1fr] gap-2">
            <div className="text-green-600">✓</div>
            <div className="text-sm text-foreground/85">{step.label}</div>
          </div>
        ))}

        {current ? (
          <div className="grid grid-cols-[14px_1fr] gap-2">
            <div className="h-2 w-2 rounded-full bg-primary shadow-[0_0_0_5px_rgba(52,103,235,0.1)]" />
            <div>
              <div className="text-sm font-semibold text-primary">{current.label}</div>
              {current.detail ? <div className="text-xs text-muted-foreground">{current.detail}</div> : null}
            </div>
          </div>
        ) : null}

        {upcoming.length > 0 ? (
          <div className="border-t border-dashed border-border pt-3 space-y-3">
            {upcoming.map((step) => (
              <div key={step.key} className="grid grid-cols-[14px_1fr] gap-2 opacity-65">
                <div className="h-2 w-2 rounded-full bg-slate-300" />
                <div className="text-sm text-muted-foreground">{step.label}</div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx --yes tsx --test src/lib/__tests__/review-progress-card.test.tsx`
Expected: PASS，且不再出现右上 `第 1 / 1 批` 胶囊。

### Task 3: Full Verification

**Files:**
- Test: `src/lib/__tests__/suggestion-generation.test.ts`
- Test: `src/lib/__tests__/review-progress-card.test.tsx`
- Verify: `src/components/review-workspace-results.tsx`

- [ ] **Step 1: Run targeted tests together**

Run: `npx --yes tsx --test src/lib/__tests__/suggestion-generation.test.ts src/lib/__tests__/review-progress-card.test.tsx`
Expected: PASS，确认语义映射和展示层一致。

- [ ] **Step 2: Run build verification**

Run: `npm run build`
Expected: PASS，确认整理中 UI 改动未破坏现有页面构建。

- [ ] **Step 3: Re-check plan coverage**

Checklist:
- [ ] 5 条步骤语义已按真实链路落地
- [ ] 第二步文案是 `正在准备整理内容`
- [ ] 当前步骤小字显示具体数量
- [ ] 完成态是 `整理建议已生成`
- [ ] 右上状态胶囊已去掉
- [ ] 已完成步骤保留勾号感
