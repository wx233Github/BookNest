import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { ReviewScopePicker } from '@/components/review-scope-picker';
import type { ReviewScopeGroup } from '@/lib/review-workspace-types';

const groups: ReviewScopeGroup[] = [{
  id: 'toolbar',
  title: '默认分组',
  description: '默认分组描述',
  options: [
    { id: 'root-1', title: '书签栏', count: 3, type: 'root', parentId: null },
    { id: 'child-1', title: '百科', count: 1, type: 'folder', parentId: 'root-1' },
  ],
}];

test('ReviewScopePicker 只渲染范围列表，不渲染全选和说明行', () => {
  const markup = renderToStaticMarkup(createElement(ReviewScopePicker, {
    groups,
    selectedIds: [],
    onChange: () => {},
    state: 'ready',
  }));

  assert.match(markup, /书签栏/);
  assert.doesNotMatch(markup, /书签栏[\s\S]*?bg-slate-50 text-foreground/);
  assert.doesNotMatch(markup, /书签栏[\s\S]*?bg-blue-50 text-blue-700/);
  assert.doesNotMatch(markup, /hover:bg-accent\/15/);
  assert.doesNotMatch(markup, /选择文件夹|选择要让 AI 整理的文件夹|全选|取消全选/);
  assert.doesNotMatch(markup, /勾选要让 AI 整理的文件夹/);
});

test('ReviewScopePicker 在父级选中时子项继承勾选但不显示说明文案', () => {
  const markup = renderToStaticMarkup(createElement(ReviewScopePicker, {
    groups,
    selectedIds: ['root-1'],
    onChange: () => {},
    state: 'ready',
  }));

  const wikiRow = markup.match(/百科[\s\S]*?<div class="([^"]+)">(?:.*?)<\/div><\/button>/);
  assert.ok(wikiRow);
  assert.match(wikiRow[1], /border-primary bg-primary text-primary-foreground/);
  assert.doesNotMatch(markup, /含子项|包含全部子文件夹|已包含/);
  assert.doesNotMatch(markup, /bg-primary\/\[0\.035\]/);
  assert.doesNotMatch(markup, /hover:bg-primary\/\[0\.04\]/);
});

test('ReviewScopePicker 在 D 方案里突出当前选中路径', () => {
  const markup = renderToStaticMarkup(createElement(ReviewScopePicker, {
    groups,
    selectedIds: ['child-1'],
    onChange: () => {},
    state: 'ready',
    variant: 'd',
  }));

  assert.match(markup, /class="[^"]*bg-slate-50 text-foreground[^"]*"[\s\S]*?百科/);
  assert.doesNotMatch(markup, /class="[^"]*bg-blue-50 text-blue-700[^"]*"[\s\S]*?百科/);
  assert.doesNotMatch(markup, /bg-slate-50\/80|bg-slate-50\/40/);
  assert.doesNotMatch(markup, /hover:bg-accent\/15/);
  assert.doesNotMatch(markup, /class="[^"]*ring-1 ring-blue-100[^"]*"[\s\S]*?百科/);
  assert.match(markup, /class="[^"]*rounded-md px-3[^"]*"[\s\S]*?百科/);
  assert.doesNotMatch(markup, /class="[^"]*rounded-xl[^"]*"[\s\S]*?百科/);
  assert.match(markup, /lucide-chevron-right/);
  assert.match(markup, /border-l border-border\/60/);
  assert.match(markup, /class="[^"]*bg-slate-50 text-foreground[^"]*"[\s\S]*?书签栏/);
  assert.doesNotMatch(markup, /rounded-2xl border border-border\/70 bg-card\/95/);
});

test('ReviewScopePicker 在 D 方案里全选根节点时不使用外描边', () => {
  const markup = renderToStaticMarkup(createElement(ReviewScopePicker, {
    groups,
    selectedIds: ['root-1'],
    onChange: () => {},
    state: 'ready',
    variant: 'd',
  }));

  assert.match(markup, /class="[^"]*bg-blue-50 text-blue-700[^"]*"[\s\S]*?书签栏/);
  assert.doesNotMatch(markup, /class="[^"]*ring-1 ring-blue-100[^"]*"[\s\S]*?书签栏/);
  assert.match(markup, /class="[^"]*rounded-lg px-3 py-2[^"]*"[\s\S]*?书签栏/);
  assert.doesNotMatch(markup, /class="[^"]*rounded-xl[^"]*"[\s\S]*?书签栏/);
  assert.match(markup, /class="[^"]*bg-slate-50[^"]*"[\s\S]*?百科/);
  assert.doesNotMatch(markup, /bg-slate-50\/80|bg-slate-50\/40/);
  assert.doesNotMatch(markup, /hover:bg-accent\/15/);
  assert.doesNotMatch(markup, /class="[^"]*bg-white[^"]*"[\s\S]*?百科/);
});
