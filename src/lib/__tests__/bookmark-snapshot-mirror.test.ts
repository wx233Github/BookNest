import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applySnapshotToLocal } from '@/core/services/bookmark-snapshot-apply';
import type { BookmarkAdapter } from '@/core/adapters/bookmark';
import type { BookmarkNode } from '@/core/types';
import type { Bookmark } from '@/core/types/bookmark';

/** 云端快照：root=toolbar，含嵌套 技术 > GitHub 与一个根书签 */
const remoteBookmarks = (): Bookmark[] => [
  { id: 'f-tech', type: 'folder', title: '技术', url: '', root: 'toolbar', parentPath: [], parentId: 'root' },
  { id: 'b-gh', type: 'bookmark', title: 'GitHub', url: 'https://github.com', root: 'toolbar', parentPath: ['技术'], parentId: 'f-tech' },
  { id: 'b-root', type: 'bookmark', title: '根书签', url: 'https://root.example', root: 'toolbar', parentPath: [], parentId: 'root' },
] as unknown as Bookmark[];

/** 分身设备：没有书签栏；其他书签里有一堆旧的铺开条目 */
const deviceTree = () => [{
  id: '0', title: '', children: [
    { id: 'mv', title: '移动设备书签', children: [] },
    { id: 'ot', title: '其他书签', children: [
      { id: 'old1', title: 'Quick Access', children: [] },
      { id: 'old2', title: 'Google', url: 'https://google.com', children: [] },
    ] },
    { id: 'rl', title: '阅读清单', children: [{ id: 'r1', title: '待读', url: 'https://read.example', children: [] }] },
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
  const remove = (id: string) => {
    const walk = (nodes: BookmarkNode[]): boolean => {
      const idx = nodes.findIndex((n) => n.id === id);
      if (idx >= 0) {
        nodes.splice(idx, 1);
        return true;
      }
      return nodes.some((n) => n.children && walk(n.children));
    };
    walk(tree);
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
    deleteBookmark: async (id) => { remove(id); },
    moveBookmark: async (id, newParentId) => {
      find(newParentId)?.children?.push(find(id)!);
      return find(id)!;
    },
    searchBookmarks: async () => [],
  };
  return { adapter };
};

test('镜像落盘：清空旧数据、按云端根目录与文件夹层级重建，不铺平', async () => {
  const tree = deviceTree();
  const { adapter } = createAdapter(tree);
  const bindings: Record<string, unknown> = {};

  await applySnapshotToLocal({
    bookmarkAdapter: adapter,
    storage: {
      getLocalBookmarks: async () => bindings,
      setLocalBookmarks: async (value: Record<string, unknown>) => { Object.assign(bindings, value); },
    } as never,
    bookmarks: remoteBookmarks(),
    mode: 'mirror',
  });

  const rootChildren = (tree[0].children ?? []) as BookmarkNode[];
  const other = rootChildren.find((n) => n.id === 'ot')!;
  const mobile = rootChildren.find((n) => n.id === 'mv')!;
  const reading = rootChildren.find((n) => n.id === 'rl')!;

  // 旧的铺开条目已清空
  assert.equal((other.children ?? []).length, 0);
  // 阅读清单不参与同步，保留
  assert.equal((reading.children ?? []).length, 1);
  // 缺「书签栏」时直接落到回退的真实根（移动设备书签），不再建同名容器文件夹
  const toolbarBox = mobile;
  assert.equal((mobile.children ?? []).some((n) => n.title === '书签栏'), false, '不应再创建“书签栏”容器文件夹');
  const tech = (toolbarBox!.children ?? []).find((n) => n.title === '技术');
  assert.ok(tech, '应创建“技术”文件夹');
  assert.equal((tech!.children ?? [])[0].url, 'https://github.com');
  // 根层书签与文件夹同时存在
  assert.equal((toolbarBox!.children ?? []).length, 2);
  // 绑定写回
  assert.ok(bindings.byStableId);
});

test('镜像落盘：同一路径的重复文件夹只建一份，不留空壳', async () => {
  const tree = deviceTree();
  const { adapter } = createAdapter(tree);
  const bindings: Record<string, unknown> = {};
  const duplicated: Bookmark[] = [
    { id: 'f-eve-1', type: 'folder', title: 'EVE', url: '', root: 'toolbar', parentPath: [], parentId: 'root' },
    { id: 'f-eve-2', type: 'folder', title: 'EVE', url: '', root: 'toolbar', parentPath: [], parentId: 'root' },
    { id: 'b-eve', type: 'bookmark', title: '官网', url: 'https://eve.example', root: 'toolbar', parentPath: ['EVE'], parentId: 'f-eve-1' },
  ] as unknown as Bookmark[];

  await applySnapshotToLocal({
    bookmarkAdapter: adapter,
    storage: {
      getLocalBookmarks: async () => bindings,
      setLocalBookmarks: async (value: Record<string, unknown>) => { Object.assign(bindings, value); },
    } as never,
    bookmarks: duplicated,
    mode: 'mirror',
  });

  const mobile = ((tree[0].children ?? []) as BookmarkNode[]).find((n) => n.id === 'mv')!;
  const toolbarBox = mobile;
  const eveFolders = (toolbarBox.children ?? []).filter((n) => n.title === 'EVE');
  assert.equal(eveFolders.length, 1, '重复的 EVE 文件夹只应创建一次');
  assert.equal((eveFolders[0].children ?? []).length, 1, 'EVE 下的书签应挂在唯一那份文件夹里');
});

test('镜像落盘可重复执行：同一快照跑两次结果一致', async () => {
  const tree = deviceTree();
  const { adapter } = createAdapter(tree);
  const bindings: Record<string, unknown> = {};
  const storage = {
    getLocalBookmarks: async () => bindings,
    setLocalBookmarks: async (value: Record<string, unknown>) => { Object.assign(bindings, value); },
  } as never;

  const countNodes = (nodes: BookmarkNode[]): number =>
    nodes.reduce((total, node) => total + 1 + (node.children ? countNodes(node.children) : 0), 0);

  await applySnapshotToLocal({ bookmarkAdapter: adapter, storage, bookmarks: remoteBookmarks(), mode: 'mirror' });
  const firstCount = countNodes(tree);
  await applySnapshotToLocal({ bookmarkAdapter: adapter, storage, bookmarks: remoteBookmarks(), mode: 'mirror' });
  assert.equal(countNodes(tree), firstCount, '重复下载不应不断堆积节点');
});

test('合并不变的内容不写本地：既不 update 也不 move', async () => {
  const tree = deviceTree();
  const calls: string[] = [];
  const base = createAdapter(tree);
  const adapter: BookmarkAdapter = {
    ...base.adapter,
    updateBookmark: async (id, changes) => {
      calls.push(`update:${id}`);
      return base.adapter.updateBookmark(id, changes);
    },
    moveBookmark: async (id, newParentId) => {
      calls.push(`move:${id}`);
      return base.adapter.moveBookmark(id, newParentId);
    },
  };
  const bindings: Record<string, unknown> = {};
  const storage = {
    getLocalBookmarks: async () => bindings,
    setLocalBookmarks: async (value: Record<string, unknown>) => { Object.assign(bindings, value); },
  } as never;
  const bookmarks = remoteBookmarks();

  // 第一次落盘建立本地结构
  await applySnapshotToLocal({ bookmarkAdapter: adapter, storage, bookmarks, mode: 'merge' });
  calls.length = 0;

  // 第二次同一快照：内容与位置都没变，不该产生任何写操作
  await applySnapshotToLocal({ bookmarkAdapter: adapter, storage, bookmarks, mode: 'merge' });

  assert.deepEqual(calls, []);
});

test('镜像安全保护：条数相同但内容完全不同时也要拦住（净变化口径拦不住）', async () => {
  const tree = deviceTree();
  const { adapter } = createAdapter(tree);
  const bindings: Record<string, unknown> = {};
  const storage = {
    getLocalBookmarks: async () => bindings,
    setLocalBookmarks: async (value: Record<string, unknown>) => { Object.assign(bindings, value); },
  } as never;

  // 本地 2 条（Quick Access 文件夹 + Google），目标也是 2 条但完全无关
  const unrelated: Bookmark[] = [
    { id: 'x1', type: 'bookmark', title: '甲', url: 'https://a.example', root: 'toolbar', parentPath: [], parentId: 'root' },
    { id: 'x2', type: 'bookmark', title: '乙', url: 'https://b.example', root: 'toolbar', parentPath: [], parentId: 'root' },
  ] as unknown as Bookmark[];

  await assert.rejects(
    () => applySnapshotToLocal({ bookmarkAdapter: adapter, storage, bookmarks: unrelated, mode: 'mirror', enforceSafety: true }),
    (error: Error) => error.name === 'SyncSafetyError',
  );
  // 拦截发生在清空之前：本地内容必须原样还在
  const other = ((tree[0].children ?? []) as BookmarkNode[]).find((n) => n.id === 'ot')!;
  assert.deepEqual((other.children ?? []).map((n) => n.title), ['Quick Access', 'Google']);
});

test('镜像安全保护：只有少量新增时放行', async () => {
  // 本地 10 条，目标 = 本地 10 条 + 2 条新增（20%，未超过阈值）
  const tree = [{
    id: '0', title: '', children: [
      { id: 'ot', title: '其他书签', children: Array.from({ length: 10 }, (_, index) => ({ id: `l${index}`, title: `书签${index}`, url: `https://s${index}.example`, children: [] })) },
    ],
  }] as unknown as BookmarkNode[];
  const { adapter } = createAdapter(tree);
  const byLocalId: Record<string, string> = {};
  const byStableId: Record<string, string> = {};
  for (let index = 0; index < 10; index += 1) {
    byLocalId[`l${index}`] = `s${index}`;
    byStableId[`s${index}`] = `l${index}`;
  }
  const bindings: Record<string, unknown> = { version: 1, byLocalId, byStableId };
  const storage = {
    getLocalBookmarks: async () => bindings,
    setLocalBookmarks: async (value: Record<string, unknown>) => { Object.assign(bindings, value); },
  } as never;

  const target: Bookmark[] = [
    ...Array.from({ length: 10 }, (_, index) => ({
      id: `s${index}`, type: 'bookmark' as const, title: `书签${index}`, url: `https://s${index}.example`, root: 'other' as const, parentPath: [], parentId: 'root',
    })),
    { id: 's-new-1', type: 'bookmark', title: '新一', url: 'https://new1.example', root: 'other', parentPath: [], parentId: 'root' },
    { id: 's-new-2', type: 'bookmark', title: '新二', url: 'https://new2.example', root: 'other', parentPath: [], parentId: 'root' },
  ] as unknown as Bookmark[];

  await applySnapshotToLocal({ bookmarkAdapter: adapter, storage, bookmarks: target, mode: 'mirror', enforceSafety: true });

  const other = (tree[0].children as BookmarkNode[]).find((n) => n.id === 'ot')!;
  assert.equal((other.children ?? []).length, 12);
});

test('镜像落盘失败时用清空前的快照把本地重建回去', async () => {
  const tree = deviceTree();
  const base = createAdapter(tree);
  let created = 0;
  const adapter: BookmarkAdapter = {
    ...base.adapter,
    createBookmark: async (input) => {
      created += 1;
      if (created === 2) throw new Error('创建失败');
      return base.adapter.createBookmark(input);
    },
  };
  const bindings: Record<string, unknown> = {};
  const storage = {
    getLocalBookmarks: async () => bindings,
    setLocalBookmarks: async (value: Record<string, unknown>) => { Object.assign(bindings, value); },
  } as never;

  await assert.rejects(
    () => applySnapshotToLocal({ bookmarkAdapter: adapter, storage, bookmarks: remoteBookmarks(), mode: 'mirror' }),
    /创建失败/,
  );

  // 回滚后本地原有内容回来了，不是被清空后的半套
  const other = ((tree[0].children ?? []) as BookmarkNode[]).find((n) => n.id === 'ot')!;
  const titles = (other.children ?? []).map((n) => n.title);
  assert.deepEqual(titles.sort(), ['Google', 'Quick Access'].sort());
});
