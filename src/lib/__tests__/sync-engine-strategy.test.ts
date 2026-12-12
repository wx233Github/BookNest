import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SyncEngine } from '@/core/services/sync-engine';
import { computeBookmarksChecksum } from '@/core/services/bookmark-checksum';
import type { BookmarkNode } from '@/core/types';
import type { Bookmark } from '@/core/types/bookmark';

const deviceTree = (): BookmarkNode[] => [{
  id: '0', title: '', children: [
    { id: '1', title: '书签栏', children: [
      { id: 'l1', title: '本地书签', url: 'https://local.example', dateAdded: 1735689600000, dateModified: 1735689600000, children: [] },
    ] },
    { id: '2', title: '其他书签', children: [] },
  ],
}] as unknown as BookmarkNode[];

const createEngine = (remote: Bookmark[], bindings: Record<string, unknown> | null = null) => {
  const tree = deviceTree();
  const saved: Bookmark[] = [];
  const bindingWrites: number[] = [];
  let manifest: Record<string, unknown> | null = null;
  const find = (id: string, nodes: BookmarkNode[] = tree): BookmarkNode | undefined => {
    for (const node of nodes) {
      if (node.id === id) return node;
      const found = node.children ? find(id, node.children) : undefined;
      if (found) return found;
    }
    return undefined;
  };
  let auto = 0;
  const bookmarkAdapter = {
    getTree: async () => tree,
    getBookmarks: async (id: string) => find(id)?.children ?? [],
    createBookmark: async ({ title, url, parentId }: { title: string; url?: string; parentId?: string }) => {
      const node: BookmarkNode = url
        ? { id: `n${auto++}`, title, url, children: [] }
        : { id: `n${auto++}`, title, children: [] };
      const parent = parentId ? find(parentId) : tree[0];
      parent?.children?.push(node);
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
  // 参数 bindings 只作为初始值；写入落在 bindingState 上，才能验证「第二次比对不再写」
  const bindingState: Record<string, unknown> = bindings ?? {};
  const storage = {
    getLocalBookmarks: async () => bindingState,
    setLocalBookmarks: async (next: Record<string, unknown>) => {
      if (next) Object.assign(bindingState, next);
      bindingWrites.push(1);
    },
    getDeviceId: async () => 'dev-test',
    setLastSyncTime: async () => undefined,
  };
  const manifestManager = {
    loadBookmarks: async () => remote,
    saveBookmarks: async (next: Bookmark[]) => { saved.push(...next); },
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
  return { engine, saved, tree, bindingWrites, getManifest: () => manifest };
};

test('上传以本地为准整体覆盖云端，不合并云端旧数据', async () => {
  const remote = [
    { id: 'r1', type: 'folder', title: 'EVE', url: '', root: 'other', parentPath: [], parentId: 'root' },
    { id: 'r2', type: 'bookmark', title: '旧书签', url: 'https://old.example', root: 'other', parentPath: ['EVE'], parentId: 'r1' },
  ] as unknown as Bookmark[];
  const { engine, saved } = createEngine(remote);

  await engine.push();

  assert.equal(saved.length, 1, '云端应只留下本地快照中的条目');
  assert.equal(saved[0].title, '本地书签');
  assert.equal(saved[0].url, 'https://local.example');
});

test('上传后把内容指纹写进 manifest，供下次比对跳过整份快照', async () => {
  const { engine, saved, getManifest } = createEngine([]);

  await engine.push();

  const manifest = getManifest() as { checksum: string; bookmarkCount: number };
  assert.equal(manifest.checksum, computeBookmarksChecksum(saved));
  assert.equal(manifest.bookmarkCount, saved.length);
});

test('检查同步是幂等的：连查两次结果一致，且不写本地绑定', async () => {
  const remote = [
    { id: 'r1', type: 'folder', title: 'EVE', url: '', root: 'other', parentPath: [], parentId: 'root' },
    { id: 'r2', type: 'bookmark', title: '云端书签', url: 'https://cloud.example', root: 'other', parentPath: ['EVE'], parentId: 'r1' },
  ] as unknown as Bookmark[];
  const { engine, bindingWrites, saved } = createEngine(remote);

  // 首次比对会补一次绑定关系（未绑定的书签需要稳定 id），之后不该再写
  const first = await engine.compare();
  bindingWrites.length = 0;

  const second = await engine.compare();

  assert.deepEqual(second.status, first.status);
  assert.deepEqual(second.differences, first.differences);
  assert.equal(second.localBookmarkCount, first.localBookmarkCount);
  assert.equal(second.remoteBookmarkCount, first.remoteBookmarkCount);
  // 重复检查：零写入、结果逐字一致，才算幂等
  assert.deepEqual(bindingWrites, []);
  assert.deepEqual(saved, []);
});

test('合并在无基线（首次并集）时也回报新增数量', async () => {
  const remote = [
    { id: 'r1', type: 'folder', title: 'EVE', url: '', root: 'other', parentPath: [], parentId: 'root' },
  ] as unknown as Bookmark[];
  const { engine } = createEngine(remote);

  const result = await engine.merge();

  assert.ok(result.summary, '合并必须返回变更摘要');
  // 首次合并没有基线：本地独有的推到云端（上传新增），云端独有的落到本地（下载新增）
  assert.equal(result.summary!.uploaded.added, 1, '本地独有的那条应计入上传新增');
  assert.equal(result.summary!.downloaded.added, 1, '云端独有的一条应计入下载新增');
  assert.equal(result.summary!.uploaded.deleted + result.summary!.downloaded.deleted, 0);
});

test('下载以云端为准整体重建，不把本地独有条目合并进来', async () => {
  const remote = [
    { id: 'r1', type: 'folder', title: 'EVE', url: '', root: 'toolbar', parentPath: [], parentId: 'root' },
    { id: 'r2', type: 'bookmark', title: '云端书签', url: 'https://cloud.example', root: 'toolbar', parentPath: ['EVE'], parentId: 'r1' },
  ] as unknown as Bookmark[];
  const { engine, tree } = createEngine(remote);

  await engine.pull();

  const bar = ((tree[0].children ?? []) as BookmarkNode[]).find((n) => n.id === '1')!;
  const titles: string[] = [];
  const walk = (nodes: BookmarkNode[]) => nodes.forEach((n) => { titles.push(n.title); if (n.children) walk(n.children); });
  walk(bar.children ?? []);
  assert.deepEqual(titles, ['EVE', '云端书签']);
  assert.ok(!titles.includes('本地书签'), '本地独有条目应被清理');
});

test('差异描述说清「改了什么」：带上改动前后的名称', async () => {
  const remote = [
    { id: 'r1', type: 'bookmark', title: '待动画（云端旧名）', url: 'https://local.example', root: 'toolbar', parentPath: [], parentId: 'p' },
  ] as unknown as Bookmark[];
  const bindings = { version: 1, byLocalId: { l1: 'r1' }, byStableId: { r1: 'l1' } };
  const { engine } = createEngine(remote, bindings);
  const result = await engine.compare();
  const modified = result.differences.find((item) => item.type === 'modified');
  assert.ok(modified, '名称不同应判为已修改');
  const summary = String(modified?.summary ?? '');
  assert.match(summary, /待动画（云端旧名）/);
  assert.match(summary, /本地书签/);
});
