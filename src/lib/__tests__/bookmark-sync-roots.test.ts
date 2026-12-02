import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLocalBookmarkSnapshot } from '@/core/services/bookmark-sync-utils';
import { applySnapshotToLocal } from '@/core/services/bookmark-snapshot-apply';
import type { BookmarkAdapter } from '@/core/adapters/bookmark';
import type { BookmarkNode } from '@/core/types';

/** Android/狐猴 常见根：移动设备书签 + 书签栏 + 阅读清单；分身设备只有 移动设备书签 + 其他书签 + 阅读清单 */
const sourceTree = () => [{
  id: '0', title: '', children: [
    { id: 'mv', title: '移动设备书签', children: [] },
    { id: '1', title: '书签栏', children: [
      { id: 'f1', title: 'EVE', children: [
        { id: 'f2', title: '游戏', children: [{ id: 'b1', title: '游戏A', url: 'https://a.example' }] },
      ] },
      { id: 'b2', title: '根书签', url: 'https://y.example' },
    ] },
    { id: 'rl', title: '阅读清单', children: [{ id: 'r1', title: '待读', url: 'https://read.example' }] },
  ],
}] as unknown as BookmarkNode[];

const destTree = () => [{
  id: '0', title: '', children: [
    { id: 'mv2', title: '移动设备书签', children: [] },
    { id: '2', title: '其他书签', children: [] },
    { id: 'rl2', title: '阅读清单', children: [] },
  ],
}] as unknown as BookmarkNode[];

const createAdapter = (tree: BookmarkNode[]) => {
  let auto = 0;
  const find = (id: string, nodes: BookmarkNode[] = tree): BookmarkNode | undefined => {
    for (const node of nodes) {
      if (node.id === id) return node;
      const found = node.children ? find(id, node.children) : undefined;
      if (found) return found;
    }
    return undefined;
  };
  const adapter: BookmarkAdapter = {
    getTree: async () => tree,
    getBookmarks: async (id) => find(id)?.children ?? [],
    createBookmark: async ({ title, url, parentId }) => {
      const node: BookmarkNode = url
        ? { id: `n${auto++}`, title, url, children: [] }
        : { id: `n${auto++}`, title, children: [] };
      const parent = parentId ? find(parentId) : tree[0];
      parent?.children?.push(node);
      return node;
    },
    updateBookmark: async (id, changes) => Object.assign(find(id)!, changes),
    deleteBookmark: async () => {},
    moveBookmark: async (id, newParentId) => {
      find(newParentId)?.children?.push(find(id)!);
      return find(id)!;
    },
    searchBookmarks: async () => [],
  };
  return { adapter, find };
};

test('识别 Android 根：书签栏=toolbar、移动设备书签=mobile、阅读清单不参与', () => {
  const snapshot = buildLocalBookmarkSnapshot(sourceTree(), {}, 'chrome');
  const rootOf = (title: string) => snapshot.bookmarks.find((b) => b.title === title)?.root;
  assert.equal(rootOf('EVE'), 'toolbar');
  assert.equal(rootOf('根书签'), 'toolbar');
  assert.equal(snapshot.bookmarks.some((b) => b.title === '待读'), false);
});

test('目标设备缺少书签栏时落到移动设备书签，且保持文件夹层级', async () => {
  const snapshot = buildLocalBookmarkSnapshot(sourceTree(), {}, 'chrome');
  const tree = destTree();
  const { adapter, find } = createAdapter(tree);
  const storage = { getLocalBookmarks: async () => ({}), setLocalBookmarks: async () => {} };

  await applySnapshotToLocal({
    bookmarkAdapter: adapter,
    storage: storage as never,
    bookmarks: snapshot.bookmarks,
    batchSize: 50,
  });

  const mobile = find('mv2')!;
  const eve = mobile.children!.find((n) => n.title === 'EVE');
  assert.ok(eve, 'EVE 应创建在移动设备书签下');
  const game = eve!.children!.find((n) => n.title === '游戏');
  assert.ok(game, '游戏 子文件夹应保留');
  assert.equal(game!.children![0].title, '游戏A');
  assert.ok(mobile.children!.some((n) => n.title === '根书签'));

  // 不污染其他根与阅读清单
  assert.equal(find('2')!.children!.length, 0);
  assert.equal(find('rl2')!.children!.length, 0);
  // 不应出现重复的 EVE
  assert.equal((find('mv2')!.children ?? []).filter((n) => n.title === 'EVE').length, 1);
});

/** Firefox 的三个书签根：书签栏 / 书签菜单 / 未分类书签（= Chrome 的「其他书签」） */
const firefoxTree = () => [{
  id: 'root________', title: '', children: [
    { id: 'toolbar_____', title: 'Bookmarks Toolbar', children: [{ id: 'fb1', title: '工具栏书签', url: 'https://b.example' }] },
    { id: 'menu________', title: '书签菜单', children: [{ id: 'fm1', title: '菜单书签', url: 'https://m.example' }] },
    { id: 'unfiled_____', title: '未分类书签', children: [{ id: 'fu1', title: '未分类书签项', url: 'https://u.example' }] },
  ],
}] as unknown as BookmarkNode[];

test('Firefox 三根分别成桶：书签菜单不和其他书签合并，未分类书签算其他书签', () => {
  const snapshot = buildLocalBookmarkSnapshot(firefoxTree(), null, 'firefox');
  const rootOf = (title: string) => snapshot.bookmarks.find((bookmark) => bookmark.title === title)?.root;

  assert.equal(rootOf('工具栏书签'), 'toolbar');
  assert.equal(rootOf('菜单书签'), 'menu');
  assert.equal(rootOf('未分类书签项'), 'other');
  assert.equal(snapshot.bookmarks.length, 3);
});

test('同一标题同时存在于书签菜单与其他书签时两条都保留，不被当成重复', () => {
  const tree = [{
    id: 'root________', title: '', children: [
      { id: 'menu________', title: '书签菜单', children: [{ id: 'a', title: '同名', url: 'https://same.example' }] },
      { id: 'unfiled_____', title: '未分类书签', children: [{ id: 'b', title: '同名', url: 'https://same.example' }] },
    ],
  }] as unknown as BookmarkNode[];

  const snapshot = buildLocalBookmarkSnapshot(tree, null, 'firefox');
  assert.equal(snapshot.bookmarks.length, 2, '两棵真实根里的同名书签是两条数据，不能去重掉一条');
});

test('下载到 Chrome：书签菜单的内容落到「其他书签」，不新建同名容器文件夹', async () => {
  const tree = destTree();
  const { adapter, find } = createAdapter(tree);
  const snapshot = buildLocalBookmarkSnapshot(firefoxTree(), null, 'firefox');

  await applySnapshotToLocal({
    bookmarkAdapter: adapter,
    storage: { getLocalBookmarks: async () => null, setLocalBookmarks: async () => {} } as never,
    bookmarks: snapshot.bookmarks,
    mode: 'mirror',
  });

  const other = find('2')!;
  assert.ok(other.children!.some((n) => n.title === '菜单书签'), '菜单书签应落到其他书签');
  assert.equal(other.children!.some((n) => n.title === '书签菜单'), false, '不应创建「书签菜单」容器文件夹');
});
