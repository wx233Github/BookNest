import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { BrokenLinksResultsSection } from '@/components/task-results-panel';
import { DuplicateBookmarksResultsSection } from '@/components/task-results-panel';

test('BrokenLinksResultsSection 在只有一个状态分组时不重复显示条数气泡', () => {
  const markup = renderToStaticMarkup(createElement(BrokenLinksResultsSection, {
    embedded: true,
    result: {
      id: 'broken-links-1',
      type: 'broken_links',
      createdAt: new Date().toISOString(),
      total: 3,
      checked: 3,
      flagged: 3,
      confirmed: false,
      items: [
        { id: '1', title: 'A', url: 'https://a.test', status: 'forbidden', statusCode: 403, message: '403', selected: true },
        { id: '2', title: 'B', url: 'https://b.test', status: 'forbidden', statusCode: 403, message: '403', selected: true },
        { id: '3', title: 'C', url: 'https://c.test', status: 'forbidden', statusCode: 403, message: '403', selected: true },
      ],
    },
    onSelectionChange: () => {},
  }));

  assert.match(markup, />3 条</);
  assert.doesNotMatch(markup, /异常 3 条/);
  assert.equal((markup.match(/>3 条</g) ?? []).length, 1);
});

test('BrokenLinksResultsSection 多状态分组时去掉右侧条数气泡并轻微强调状态码', () => {
  const markup = renderToStaticMarkup(createElement(BrokenLinksResultsSection, {
    embedded: true,
    result: {
      id: 'broken-links-multi',
      type: 'broken_links',
      createdAt: new Date().toISOString(),
      total: 2,
      checked: 2,
      flagged: 2,
      confirmed: false,
      items: [
        { id: '1', title: 'A', url: 'https://a.test', status: 'server_error', statusCode: 501, message: '501', selected: true },
        { id: '2', title: 'B', url: 'https://b.test', status: 'server_error', statusCode: 502, message: '502', selected: true },
      ],
    },
    onSelectionChange: () => {},
  }));

  assert.match(markup, /text-warning">501<\/span><span class="text-foreground\/85"> 服务器异常<\/span>/);
  assert.match(markup, /text-warning">502<\/span><span class="text-foreground\/85"> 服务器异常<\/span>/);
  assert.doesNotMatch(markup, />1 条</);
});

test('DuplicateBookmarksResultsSection 使用轻量标题骨架', () => {
  const markup = renderToStaticMarkup(createElement(DuplicateBookmarksResultsSection, {
    embedded: true,
    result: {
      id: 'duplicate-1',
      type: 'duplicate_bookmarks',
      createdAt: new Date().toISOString(),
      total: 0,
      groups: 0,
      confirmed: false,
      items: [],
    },
    onSelectionChange: () => {},
  }));

  assert.match(markup, /flex w-full items-center gap-2 text-left sm:w-auto/);
  assert.match(markup, /h-4 w-4 shrink-0 text-primary/);
  assert.match(markup, /text-base font-semibold leading-6 text-foreground/);
  assert.doesNotMatch(markup, /rounded-lg border border-primary\/15 bg-primary\/12 text-primary/);
});

test('失效链接与重复书签空态提示文案使用一致的左边距', () => {
  const brokenMarkup = renderToStaticMarkup(createElement(BrokenLinksResultsSection, {
    embedded: true,
    result: {
      id: 'broken-empty',
      type: 'broken_links',
      createdAt: new Date().toISOString(),
      total: 0,
      checked: 0,
      flagged: 0,
      confirmed: true,
      items: [],
    },
    onSelectionChange: () => {},
  }));

  const duplicateMarkup = renderToStaticMarkup(createElement(DuplicateBookmarksResultsSection, {
    embedded: true,
    result: {
      id: 'duplicate-empty-2',
      type: 'duplicate_bookmarks',
      createdAt: new Date().toISOString(),
      total: 0,
      groups: 0,
      confirmed: true,
      items: [],
    },
    onSelectionChange: () => {},
  }));

  assert.match(brokenMarkup, /px-3 py-3 text-sm text-muted-foreground/);
  assert.match(duplicateMarkup, /px-3 py-3 text-sm text-muted-foreground/);
});

test('BrokenLinksResultsSection 与 DuplicateBookmarksResultsSection 统一标题字号，且失效链接标题限制两行', () => {
  Object.defineProperty(globalThis, 'navigator', {
    value: { language: 'zh-CN' },
    configurable: true,
  });

  const brokenMarkup = renderToStaticMarkup(createElement(BrokenLinksResultsSection, {
    embedded: true,
    result: {
      id: 'broken-links-2',
      type: 'broken_links',
      createdAt: new Date().toISOString(),
      total: 1,
      checked: 1,
      flagged: 1,
      confirmed: false,
      items: [
        {
          id: '1',
          title: '很长很长很长很长的失效链接标题，用来验证这里只显示两行而不是无限撑高卡片',
          url: 'https://broken.test',
          status: 'forbidden',
          statusCode: 403,
          message: '403',
          selected: true,
        },
      ],
    },
    onSelectionChange: () => {},
  }));

  const duplicateMarkup = renderToStaticMarkup(createElement(DuplicateBookmarksResultsSection, {
    embedded: true,
    result: {
      id: 'duplicate-2',
      type: 'duplicate_bookmarks',
      createdAt: new Date().toISOString(),
      total: 2,
      groups: 1,
      confirmed: false,
      items: [
        {
          id: 'group-1',
          url: 'https://same.test',
          count: 2,
          items: [
            { id: 'a', title: '标题 A', url: 'https://same.test', parentTitle: '目录 A', dateAdded: 1, selected: true },
            { id: 'b', title: '标题 B', url: 'https://same.test', parentTitle: '目录 B', dateAdded: 2, selected: false },
          ],
        },
      ],
    },
    onSelectionChange: () => {},
  }));

  assert.match(brokenMarkup, /text-sm font-semibold leading-5 text-foreground line-clamp-1/);
  assert.match(duplicateMarkup, /text-sm font-semibold leading-5 text-foreground/);
});

test('检测结果区使用紧凑卡片列表视觉，适配确认页', () => {
  const brokenMarkup = renderToStaticMarkup(createElement(BrokenLinksResultsSection, {
    embedded: true,
    result: {
      id: 'broken-links-3',
      type: 'broken_links',
      createdAt: new Date().toISOString(),
      total: 1,
      checked: 1,
      flagged: 1,
      confirmed: false,
      items: [
        { id: '1', title: '失效链接', url: 'https://broken.test', status: 'timeout', message: 'timeout', selected: true },
      ],
    },
    onSelectionChange: () => {},
  }));

  const duplicateMarkup = renderToStaticMarkup(createElement(DuplicateBookmarksResultsSection, {
    embedded: true,
    result: {
      id: 'duplicate-3',
      type: 'duplicate_bookmarks',
      createdAt: new Date().toISOString(),
      total: 2,
      groups: 1,
      confirmed: false,
      items: [
        {
          id: 'group-1',
          url: 'https://same.test',
          count: 2,
          items: [
            { id: 'a', title: '标题 A', url: 'https://same.test', parentTitle: '目录 A', dateAdded: 1, selected: true },
            { id: 'b', title: '标题 B', url: 'https://same.test', parentTitle: '目录 B', dateAdded: 2, selected: false },
          ],
        },
      ],
    },
    onSelectionChange: () => {},
  }));

  assert.match(brokenMarkup, /divide-y divide-border\/45 rounded-md border border-border\/45 bg-card/);
  assert.match(brokenMarkup, /flex min-h-11 items-start gap-2 px-2 py-1.5/);
  assert.match(brokenMarkup, /aria-label="打开链接"/);
  assert.doesNotMatch(brokenMarkup, /underline-offset-2 text-muted-foreground hover:text-primary hover:underline/);
  assert.doesNotMatch(brokenMarkup, /px-3 py-3 first:pt-2\.5 last:pb-2\.5/);
  assert.match(duplicateMarkup, /overflow-hidden rounded-md border border-border\/45 bg-card/);
  assert.match(duplicateMarkup, /<details[^>]*class="group px-2 py-1.5/);
  assert.match(duplicateMarkup, /rounded-md border border-border\/45 bg-card/);
  assert.doesNotMatch(duplicateMarkup, /bg-primary\/\[0\.06\]/);
  assert.doesNotMatch(duplicateMarkup, /未发现重复书签/);

  const emptyDuplicateMarkup = renderToStaticMarkup(createElement(DuplicateBookmarksResultsSection, {
    embedded: true,
    result: {
      id: 'duplicate-empty',
      type: 'duplicate_bookmarks',
      createdAt: new Date().toISOString(),
      total: 0,
      groups: 0,
      confirmed: false,
      items: [],
    },
    onSelectionChange: () => {},
  }));

  assert.match(emptyDuplicateMarkup, /未发现重复书签。/);
  assert.doesNotMatch(emptyDuplicateMarkup, /overflow-hidden rounded-md border border-border\/45 bg-card/);
});
