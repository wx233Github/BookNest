import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { ReviewProgressCard } from '@/components/review-progress-card';

test('ReviewProgressCard 渲染新的单主区运行骨架', () => {
  const markup = renderToStaticMarkup(
    createElement(ReviewProgressCard, {
      state: {
        title: '正在分析第 1/1 批...',
        percent: 58,
        logs: ['读取筛选范围，发现 6 个候选书签', '已处理 6/18 项'],
        processedCount: 6,
        totalCount: 18,
        remaining: '约 18 秒',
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

  assert.match(markup, /正在分析书签/);
  assert.match(markup, /已处理 6\/18 项/);
  assert.match(markup, /预计 18 秒剩余/);
  assert.match(markup, /正在分析第 1\/1 批/);
  assert.doesNotMatch(markup, /当前动作：/);
  assert.doesNotMatch(markup, /速度：/);
  assert.match(markup, /已处理 6\/18 项/);
  assert.match(markup, /rounded-2xl border border-border\/70 bg-card p-3 shadow-none/);
  assert.doesNotMatch(markup, /h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-primary\/15 bg-primary\/12 text-primary/);
  assert.match(markup, /text-sm font-semibold text-foreground/);
  assert.match(markup, /rounded-full px-2\.5 py-1 text-\[11px\] font-semibold/);
  assert.match(markup, /text-xs text-muted-foreground/);
  assert.match(markup, /border-t border-border\/50 pt-3/);
  assert.match(markup, /min-h-\[32px\]/);
  assert.match(markup, /min-h-\[24px\]/);
});

test('ReviewProgressCard 在检查态也保留稳定骨架避免进度条贴底', () => {
  const markup = renderToStaticMarkup(
    createElement(ReviewProgressCard, {
      state: {
        title: '已扫描 64 / 128 条链接',
        percent: 50,
        logs: ['已扫描 64 / 128 条链接'],
        currentStepLabel: '正在检测失效链接',
      },
    })
  );

  assert.match(markup, /正在检测失效链接/);
  assert.match(markup, /已扫描 64 \/ 128 条链接/);
  assert.match(markup, /min-h-\[32px\]/);
  assert.match(markup, /min-h-\[24px\]/);
});

test('ReviewProgressCard 在 embedded 模式下不再渲染独立任务头', () => {
  const markup = renderToStaticMarkup(
    createElement(ReviewProgressCard, {
      embedded: true,
      state: {
        title: '正在分析第 1/1 批...',
        percent: 58,
        logs: ['读取筛选范围，发现 6 个候选书签'],
        processedCount: 0,
        totalCount: 6,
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

  assert.doesNotMatch(markup, /AI 后台整理任务/);
  assert.doesNotMatch(markup, /运行中/);
  assert.doesNotMatch(markup, /h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-primary\/15 bg-primary\/12 text-primary/);
  assert.match(markup, /正在分析第 1\/1 批/);
  assert.match(markup, /读取筛选范围，发现 6 个候选书签/);
});
