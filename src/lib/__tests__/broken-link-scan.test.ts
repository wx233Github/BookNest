import test from 'node:test';
import assert from 'node:assert/strict';

import type { BookmarkNode } from '../../core/types/bookmark';
import type { BrokenLinkResultItem } from '../../core/types/task-results';
import {
  buildBrokenLinkCheckLogMessage,
  buildBrokenLinksTaskResult,
  collectBookmarkLinkCandidates,
  isProbeableBookmarkUrl,
} from '../broken-link-scan';

const tree: BookmarkNode[] = [
  {
    id: 'folder-1',
    title: '文件夹',
    children: [
      { id: '1', title: 'A', url: 'https://a.com' },
      { id: '2', title: '', url: 'ftp://a.com/file' },
      {
        id: 'folder-2',
        title: '子文件夹',
        children: [{ id: '3', title: 'C', url: 'http://c.com' }],
      },
    ],
  },
];

const brokenItems: BrokenLinkResultItem[] = [
  {
    id: '1',
    title: 'A',
    url: 'https://a.com',
    status: 'broken',
    statusCode: 404,
    message: '链接异常（404）',
    selected: true,
  },
];

test('collectBookmarkLinkCandidates 会递归收集书签并填充默认标题', () => {
  assert.deepEqual(collectBookmarkLinkCandidates(tree), [
    { id: '1', title: 'A', url: 'https://a.com' },
    { id: '2', title: '未命名书签', url: 'ftp://a.com/file' },
    { id: '3', title: 'C', url: 'http://c.com' },
  ]);
});

test('isProbeableBookmarkUrl 只接受 http / https', () => {
  assert.equal(isProbeableBookmarkUrl('https://a.com'), true);
  assert.equal(isProbeableBookmarkUrl('http://a.com'), true);
  assert.equal(isProbeableBookmarkUrl('ftp://a.com'), false);
  assert.equal(isProbeableBookmarkUrl('not-a-url'), false);
});

test('buildBrokenLinksTaskResult 会生成稳定结果结构', () => {
  const result = buildBrokenLinksTaskResult({
    now: '2026-04-10T12:00:00.000Z',
    total: 3,
    checked: 2,
    brokenItems,
  });

  assert.deepEqual(result, {
    id: 'broken-links-1775822400000',
    type: 'broken_links',
    createdAt: '2026-04-10T12:00:00.000Z',
    total: 3,
    checked: 2,
    flagged: 1,
    confirmed: false,
    items: brokenItems,
  });
});

test('buildBrokenLinkCheckLogMessage 会区分是否存在跳过项', () => {
  assert.equal(
    buildBrokenLinkCheckLogMessage({ checked: 2, flagged: 1, skipped: 1 }),
    '失效链接检查完成，检查 2 条网页链接，发现 1 条异常链接，另跳过 1 条非网页链接'
  );

  assert.equal(
    buildBrokenLinkCheckLogMessage({ checked: 2, flagged: 0, skipped: 0 }),
    '失效链接检查完成，检查 2 条网页链接，发现 0 条异常链接'
  );
});
