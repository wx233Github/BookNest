import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SyncEngine } from '@/core/services/sync-engine';
import type { BookmarkNode } from '@/core/types';
import type { Bookmark } from '@/core/types/bookmark';

const deviceTree = (withSecond = true): BookmarkNode[] => [{
  id: '0', title: '', children: [
    {
      id: '1', title: '书签栏', children: [
        { id: 'l1', title: '书签一', url: 'https://one.example', children: [] },
        ...(withSecond ? [{ id: 'l2', title: '书签二', url: 'https://two.example', children: [] }] : []),
      ],
    },
    { id: '2', title: '其他书签', children: [] },
  ],
}] as unknown as BookmarkNode[];

const createEngine = (initialBaseUrl = 'https://dav.example.com/shelvo/') => {
  const tree = deviceTree();
  let baseUrl = initialBaseUrl;
  let remote: Bookmark[] = [];
  let baseline: Record<string, unknown> | null = null;
  let manifest: Record<string, unknown> | null = null;
  let bindings: Record<string, unknown> | null = null;
  let auto = 0;

  const find = (id: string, nodes: BookmarkNode[] = tree): BookmarkNode | undefined => {
    for (const node of nodes) {
      if (node.id === id) return node;
      const found = node.children ? find(id, node.children) : undefined;
      if (found) return found;
    }
    return undefined;
  };

  const bookmarkAdapter = {
    getTree: async () => tree,
    getBookmarks: async (id: string) => find(id)?.children ?? [],
    createBookmark: async ({ title, url, parentId }: { title: string; url?: string; parentId?: string }) => {
      const node: BookmarkNode = url
        ? { id: `n${auto++}`, title, url, children: [] }
        : { id: `n${auto++}`, title, children: [] };
      find(parentId ?? tree[0].id)?.children?.push(node);
      return node;
    },
    updateBookmark: async (id: string, changes: Record<string, unknown>) => Object.assign(find(id)!, changes),
    deleteBookmark: async (id: string) => {
      const walk = (nodes: BookmarkNode[]): boolean => {
        const idx = nodes.findIndex((n) => n.id === id);
        if (idx >= 0) { nodes.splice(idx, 1); return true; }
        return nodes.some((n) => n.children && walk(n.children));
      };
      walk(tree);
    },
    moveBookmark: async (id: string, newParentId: string) => {
      const node = find(id)!;
      find(newParentId)?.children?.push(node);
      return node;
    },
    searchBookmarks: async () => [],
  };

  const storage = {
    getLocalBookmarks: async () => bindings,
    setLocalBookmarks: async (value: Record<string, unknown>) => { bindings = value; },
    getDeviceId: async () => 'dev-test',
    setLastSyncTime: async () => undefined,
    getSyncBaseline: async () => baseline,
    setSyncBaseline: async (value: Record<string, unknown>) => { baseline = value; },
    clearSyncBaseline: async () => { baseline = null; },
    getSettings: async () => ({ webdav: { baseUrl } }),
  };

  const manifestManager = {
    loadBookmarks: async () => remote,
    saveBookmarks: async (next: Bookmark[]) => { remote = next; },
    loadManifest: async () => manifest,
    saveManifest: async (next: Record<string, unknown>) => { manifest = next; },
  };
  const conflictResolver = { resolveAuto: async () => [] };
  const engine = new SyncEngine(
    storage as never,
    bookmarkAdapter as never,
    manifestManager as never,
    conflictResolver as never,
  );

  return {
    engine,
    tree,
    getRemote: () => remote,
    getBaseline: () => baseline,
    deleteLocal: async (id: string) => { await bookmarkAdapter.deleteBookmark(id); },
    clearBaseline: () => { baseline = null; },
    setBaseUrl: (value: string) => { baseUrl = value; },
  };
};

test('上传后写入基线，随后本地删除在合并时传播到云端', async () => {
  const { engine, getRemote, getBaseline, deleteLocal } = createEngine();

  await engine.push();
  assert.equal(getBaseline() !== null, true, '上传后应写入基线');
  assert.equal(getRemote().length, 2);

  // 模拟用户在本地删掉一条书签
  await deleteLocal('l1');

  const result = await engine.merge();
  assert.equal(result.success, true);
  const remoteTitles = getRemote().map((item) => item.title);
  assert.deepEqual(remoteTitles, ['书签二'], '本地删除应传播到云端，云端不再保留被删条目');
});

test('没有基线时合并退回并集，不会把本地缺的条目当成删除', async () => {
  const { engine, getRemote, deleteLocal, clearBaseline } = createEngine();

  await engine.push();
  clearBaseline(); // 模拟首次合并、尚无基线的旧状态
  await deleteLocal('l1');

  await engine.merge();
  assert.deepEqual(
    getRemote().map((item) => item.title).sort(),
    ['书签一', '书签二'],
    '无基线时无法区分删除与从未存在，应按并集保留',
  );
});

test('自动同步安全保护：基线口径下删除超过 20% 抛 SyncSafetyError，云端与基线不变', async () => {
  const { engine, getRemote, getBaseline, deleteLocal } = createEngine();

  await engine.push(); // 写入基线（2 条）
  const baselineBefore = JSON.stringify(getBaseline());

  // 本地删掉两条：相对基线 100% 删除，自动同步应被拦截
  await deleteLocal('l1');
  await deleteLocal('l2');

  await assert.rejects(
    () => engine.merge(undefined, { enforceSafety: true }),
    (error: unknown) => (error as { name?: string }).name === 'SyncSafetyError',
    '超过 20% 的删除应抛 SyncSafetyError',
  );

  assert.equal(getRemote().length, 2, '被拦截时不得改动云端');
  assert.equal(JSON.stringify(getBaseline()), baselineBefore, '被拦截时不得改动基线');
});

test('自动同步安全保护：删除不超过 20% 时正常传播', async () => {
  const { engine, getRemote, deleteLocal } = createEngine();

  await engine.push(); // 基线 2 条
  await deleteLocal('l1'); // 删除 1/2 = 50% > 20%，仍应拦截
  await assert.rejects(
    () => engine.merge(undefined, { enforceSafety: true }),
    (error: unknown) => (error as { name?: string }).name === 'SyncSafetyError',
  );

  // 手动同步（不传 enforceSafety）不受保护限制，删除可以传播
  const result = await engine.merge();
  assert.equal(result.success, true);
  assert.deepEqual(getRemote().map((item) => item.title), ['书签二']);
});

test('本地删除已同步书签后，compare 把它标成「本地已删除」而不是「云端独有」', async () => {
  const { engine, deleteLocal } = createEngine();

  await engine.push(); // 写入基线（l1、l2）
  await deleteLocal('l1');

  const result = await engine.compare();
  const deleted = result.differences.filter((diff) => diff.type === 'deleted');
  assert.equal(deleted.length, 1, '云端仍有一条本地已删的条目');
  assert.equal(deleted[0].deletedLocally, true, '基于基线应识别为本地删除');
  assert.match(deleted[0].summary ?? '', /本地已删除/);
});

test('从云端新增、本地从未有过的书签，compare 不算本地删除', async () => {
  const { engine, getRemote } = createEngine();

  await engine.push();
  getRemote().push({ id: 'r9', title: '云端新增', url: 'https://nine.example', type: 'bookmark', parentId: '1', parentPath: [], root: 'toolbar' } as never);

  const result = await engine.compare();
  const deleted = result.differences.filter((diff) => diff.type === 'deleted');
  assert.equal(deleted.length, 1);
  assert.equal(deleted[0].deletedLocally, false, '基线里没有该条目，应显示云端独有');
});

test('基线绑定云端地址：换了 WebDAV 目录后不再用它判断删除', async () => {
  const { engine, getRemote, getBaseline, deleteLocal, setBaseUrl } = createEngine();

  await engine.push();
  assert.equal((getBaseline() as { baseUrl?: string }).baseUrl, 'https://dav.example.com/shelvo/', '基线要记住自己属于哪个云端');

  // 本地删一条，然后把扩展指向另一个（内容不同的）云端目录
  await deleteLocal('l1');
  setBaseUrl('https://other.example.com/shelvo/');

  const result = await engine.merge();
  assert.equal(result.success, true);
  assert.deepEqual(
    getRemote().map((item) => item.title).sort(),
    ['书签一', '书签二'],
    '换云端后旧基线不成立：不能把「新云端还有这条」当成本地删除',
  );
});
