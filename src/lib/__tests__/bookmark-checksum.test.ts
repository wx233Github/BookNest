import test from 'node:test';
import assert from 'node:assert/strict';

import { computeBookmarksChecksum } from '@/core/services/bookmark-checksum';
import type { Bookmark } from '@/core/types/bookmark';

const createBookmark = (overrides: Partial<Bookmark> = {}): Bookmark => ({
  id: 'b1',
  type: 'bookmark',
  title: 'EVE',
  url: 'https://eve.com/',
  root: 'toolbar',
  parentPath: ['游戏'],
  parentId: 'f1',
  createdAt: '2026-01-01T00:00:00.000Z',
  modifiedAt: '2026-01-01T00:00:00.000Z',
  platform: 'chrome',
  ...overrides,
});

test('同一份书签每次算出同一个指纹，时间戳变化不影响结果', () => {
  const a = [createBookmark(), createBookmark({ id: 'b2', title: '学习' })];
  const b = [
    createBookmark({ createdAt: '2026-02-02T00:00:00.000Z', modifiedAt: '2026-03-03T00:00:00.000Z' }),
    createBookmark({ id: 'b2', title: '学习', createdAt: '2026-02-02T00:00:00.000Z' }),
  ];

  assert.equal(computeBookmarksChecksum(a), computeBookmarksChecksum(b));
  // 顺序不影响结果：云端快照的顺序不保证稳定
  assert.equal(computeBookmarksChecksum([...a].reverse()), computeBookmarksChecksum(a));
});

test('名称、地址或所在位置变化都会改变指纹', () => {
  const base = computeBookmarksChecksum([createBookmark()]);

  assert.notEqual(computeBookmarksChecksum([createBookmark({ title: 'EVE 改名' })]), base);
  assert.notEqual(computeBookmarksChecksum([createBookmark({ url: 'https://eve.com/new' })]), base);
  assert.notEqual(computeBookmarksChecksum([createBookmark({ parentPath: ['游戏', '新分类'] })]), base);
  // 内容一样但在不同根（书签栏 → 移动设备书签）也是另一棵树，指纹必须变，否则会命中过期缓存
  assert.notEqual(computeBookmarksChecksum([createBookmark({ root: 'mobile' })]), base);
});
