import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canonicalizeBookmarks } from '@/core/services/bookmark-sync-utils';
import type { Bookmark } from '@/core/types/bookmark';

const make = (input: Partial<Bookmark> & Pick<Bookmark, 'id' | 'title'>): Bookmark =>
  ({ type: 'bookmark', url: 'https://example.com', root: 'other', parentPath: [], ...input }) as Bookmark;

test('canonicalizeBookmarks 丢弃同路径重复文件夹与重复书签', () => {
  const result = canonicalizeBookmarks([
    make({ id: 'f1', title: 'EVE', type: 'folder', url: '', root: 'toolbar' }),
    make({ id: 'f2', title: 'EVE', type: 'folder', url: '', root: 'toolbar' }),
    make({ id: 'b1', title: '官网', url: 'https://eve.example', root: 'toolbar', parentPath: ['EVE'] }),
    make({ id: 'b2', title: '官网', url: 'https://eve.example', root: 'toolbar', parentPath: ['EVE'] }),
  ]);

  assert.equal(result.filter((item) => item.type === 'folder').length, 1);
  assert.equal(result.filter((item) => item.type === 'bookmark').length, 1);
});

test('canonicalizeBookmarks 不做跨根去重：同一书签同时存在于两个根是合法状态', () => {
  const result = canonicalizeBookmarks([
    make({ id: 'o-eve', title: 'EVE', type: 'folder', url: '', root: 'other' }),
    make({ id: 'o-eve-b', title: '待动画', url: 'https://a.example', root: 'other', parentPath: ['EVE'] }),
    make({ id: 'm-eve', title: 'EVE', type: 'folder', url: '', root: 'mobile' }),
    make({ id: 'm-eve-b', title: '待动画', url: 'https://a.example', root: 'mobile', parentPath: ['EVE'] }),
  ]);

  assert.equal(result.length, 4, '两个根里各有一份，都不应被当成冗余删掉');
  assert.deepEqual(
    result.filter((item) => item.type === 'folder').map((item) => item.root),
    ['other', 'mobile'],
  );
});

test('canonicalizeBookmarks 只有单一根时不做合并', () => {
  const input = [
    make({ id: 'a', title: '书签栏内书签', root: 'toolbar' }),
    make({ id: 'b', title: '其他书签内书签', root: 'other' }),
  ];
  assert.equal(canonicalizeBookmarks(input).length, 2);
});
