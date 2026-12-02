import test from 'node:test';
import assert from 'node:assert/strict';
import { createBookmarkMaintenanceActions } from '@/lib/bookmark-maintenance-actions';
import type { BookmarkNode } from '@/core/types';

type AnyNode = BookmarkNode & { children?: AnyNode[] };

const buildTree = (): AnyNode[] => [
  {
    id: '0',
    title: '',
    children: [
      {
        id: '1',
        title: 'Bookmarks bar',
        children: [
          { id: 'f1', title: '技术', children: [{ id: 'b1', title: 'GitHub', url: 'https://github.com' }] },
          { id: 'b2', title: '知乎', url: 'https://zhihu.com' },
        ],
      },
      { id: '2', title: 'Other bookmarks', children: [{ id: 'b3', title: '根书签', url: 'https://a.com' }] },
      { id: '3', title: '移动设备书签', children: [] },
      { id: '4', title: '阅读清单', children: [{ id: 'r1', title: '待读', url: 'https://r.com' }] },
    ],
  },
] as unknown as AnyNode[];

const find = (id: string, nodes: AnyNode[]): AnyNode | undefined => {
  for (const node of nodes) {
    if (node.id === id) return node;
    const hit = node.children ? find(id, node.children) : undefined;
    if (hit) return hit;
  }
  return undefined;
};

test('清空本地书签：删除书签与文件夹、保留根目录、不动阅读清单', async () => {
  const tree = buildTree();
  const logs: string[] = [];
  const actions = createBookmarkMaintenanceActions({
    bookmarkAdapter: {
      getTree: async () => tree,
      getBookmarks: async (id: string) => find(id, tree)?.children ?? [],
      deleteBookmark: async (id: string) => {
        const node = find(id, tree);
        assert.ok(node, `应存在节点 ${id}`);
        assert.equal(node.children?.length ?? 0, 0, `删除 ${id} 时应已无子节点`);
        const removeFrom = (nodes: AnyNode[]): boolean => {
          const index = nodes.findIndex((child) => child.id === id);
          if (index >= 0) {
            nodes.splice(index, 1);
            return true;
          }
          return nodes.some((child) => (child.children ? removeFrom(child.children) : false));
        };
        removeFrom(tree);
      },
    } as never,
    pushLog: (message: string) => { logs.push(message); },
  });

  const result = await actions.clearLocalBookmarks();

  assert.equal(result.removed, 4); // f1(技术) + b1(GitHub) + b2(知乎) + b3(根书签)
  assert.equal(tree[0].children?.length, 4); // 四个根目录仍在
  assert.deepEqual((find('1', tree) as AnyNode).children, []);
  assert.deepEqual((find('2', tree) as AnyNode).children, []);
  assert.equal((find('4', tree) as AnyNode).children?.length, 1); // 阅读清单不动
  assert.match(logs[logs.length - 1] ?? '', /已清空本地书签（4 项）/);
});

test('清空本地书签后清掉同步基线：否则下次合并会把这次清空当成整批删除推给云端', async () => {
  const tree = buildTree();
  let cleared = 0;
  const actions = createBookmarkMaintenanceActions({
    bookmarkAdapter: {
      getTree: async () => tree,
      getBookmarks: async (id: string) => find(id, tree)?.children ?? [],
      deleteBookmark: async (id: string) => {
        const parent = find('0', tree)?.children?.find((node) => node.children?.some((child) => child.id === id));
        void parent;
      },
    } as never,
    pushLog: () => undefined,
    clearSyncBaseline: async () => { cleared += 1; },
  });

  await actions.clearLocalBookmarks();
  assert.equal(cleared, 1);
});
