import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const previewSource = readFileSync(join(process.cwd(), 'preview', 'review-bookmark-ui-proposals.tsx'), 'utf8');
const progressPreviewSource = readFileSync(join(process.cwd(), 'preview', 'review-progress-jump-preview.tsx'), 'utf8');
const resultsPreviewSource = readFileSync(join(process.cwd(), 'preview', 'review-results-optimization-preview.tsx'), 'utf8');

test('运行态预览页展示项目化三阶段静态预览', () => {
  assert.match(previewSource, /整理流程静态预览/);
  assert.match(previewSource, /检查第 1 步/);
  assert.match(previewSource, /检查第 2 步/);
  assert.match(previewSource, /整理第 3 步/);
  assert.match(previewSource, /正在检测失效链接/);
  assert.match(previewSource, /正在检测重复书签/);
  assert.match(previewSource, /正在分析书签/);
  assert.match(previewSource, /当前发现 3 条失效链接/);
  assert.match(previewSource, /当前发现 12 组重复书签/);
  assert.match(previewSource, /正在分析第 1\/1 批/);
  assert.match(previewSource, /本批包含 3 个待整理书签/);
  assert.doesNotMatch(previewSource, /已锁定当前范围/);
  assert.doesNotMatch(previewSource, /当前是检查阶段/);
  assert.doesNotMatch(previewSource, /本次执行：/);
  assert.doesNotMatch(previewSource, /showFlowBar/);
  assert.doesNotMatch(previewSource, /function FlowBar/);
  assert.doesNotMatch(previewSource, /note:/);
  assert.doesNotMatch(previewSource, /正在执行第 1\/2 项检查/);
  assert.doesNotMatch(previewSource, /正在执行检测失效链接/);
  assert.doesNotMatch(previewSource, /正在执行检测重复书签/);
  assert.doesNotMatch(previewSource, /检查 1\/2/);
  assert.doesNotMatch(previewSource, /选择任务/);
  assert.doesNotMatch(previewSource, /选择书签/);
  assert.doesNotMatch(previewSource, /选择任务/);
});

test('运行态方案预览页展示方案B调整版的检查态与分析态', () => {
  assert.match(progressPreviewSource, /方案 B 调整版/);
  assert.match(progressPreviewSource, /检查态/);
  assert.match(progressPreviewSource, /分析态/);
  assert.match(progressPreviewSource, /正在检测失效链接/);
  assert.match(progressPreviewSource, /正在分析书签/);
  assert.match(progressPreviewSource, /当前范围 128 条链接/);
  assert.match(progressPreviewSource, /已扫描 64 条/);
  assert.match(progressPreviewSource, /本批 3 条书签/);
  assert.match(progressPreviewSource, /1\/1 批/);
  assert.match(progressPreviewSource, /已处理 0\/3 项/);
  assert.doesNotMatch(progressPreviewSource, /检查中/);
  assert.doesNotMatch(progressPreviewSource, /正在分析当前批次/);
  assert.doesNotMatch(progressPreviewSource, /正在分析第 1\/1 批/);
});

test('整理结果页优化预览展示三项优化方向', () => {
  assert.match(resultsPreviewSource, /整理结果页优化预览/);
  assert.match(resultsPreviewSource, /压缩统计区高度/);
  assert.match(resultsPreviewSource, /重命名/);
  assert.match(resultsPreviewSource, /3 条书签/);
  assert.match(resultsPreviewSource, /text-sm font-semibold text-foreground/);
  assert.match(resultsPreviewSource, /text-sm font-medium text-muted-foreground/);
  assert.doesNotMatch(resultsPreviewSource, /text-\[11px\] font-semibold tracking-\[0\.04em\] text-muted-foreground/);
  assert.match(resultsPreviewSource, /光铸骑吧表情高清大图/);
  assert.match(resultsPreviewSource, /模拟星球/);
  assert.match(resultsPreviewSource, /国外免费邮箱注册推荐/);
  assert.match(resultsPreviewSource, /bg-primary\/8/);
  assert.doesNotMatch(resultsPreviewSource, /grid-cols-4 gap-px border-b border-border\/70 bg-border\/70/);
  assert.doesNotMatch(resultsPreviewSource, /rounded-\[24px\] border border-border\/80 bg-card p-3/);
  assert.doesNotMatch(resultsPreviewSource, /rounded-2xl border border-border\/55 bg-card px-3 py-3 shadow-none/);
});
