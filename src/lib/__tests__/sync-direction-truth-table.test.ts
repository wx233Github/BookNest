import test from 'node:test';
import assert from 'node:assert/strict';

import { SyncEngine } from '@/core/services/sync-engine';
import { getDiffCategory } from '@/lib/sync-center-view-model';
import type { Bookmark } from '@/core/types/bookmark';

type B = { id: string; title: string; url?: string; type?: 'bookmark' | 'folder'; parentPath?: string[]; root?: string };
const mk = (id: string, over: Partial<B> = {}): B => ({ id, title: `T${id}`, url: `https://${id}.com`, type: 'bookmark', parentPath: [], root: 'toolbar', ...over });

const engineFor = (remote: B[], baseline: unknown) =>
  new SyncEngine(
    {
      getLocalBookmarks: async () => [],
      getSyncBaseline: async () => baseline,
      getDeviceId: async () => 'd',
      setSyncBaseline: async () => undefined,
      getSettings: async () => ({ webdav: {} }),
    } as never,
    {} as never,
    { loadBookmarks: async () => remote, loadManifest: async () => null } as never,
    {} as never
  );

const b = mk('b1');
const bMod = mk('b1', { title: 'Tb1-new', url: 'https://b1-new.com' });
const bOther = mk('b1', { title: 'Tb1-other', url: 'https://b1-other.com' });

type Case = {
  name: string;
  base: B[];
  local: B[];
  remote: B[];
  status: string;
  /** 每条差异的期望归类（顺序无关，逗号分隔排序后比较） */
  categories?: string;
};

const cases: Case[] = [
  { name: '完全一致', base: [b], local: [b], remote: [b], status: 'in_sync' },
  { name: '本地新增', base: [], local: [b], remote: [], status: 'local_ahead', categories: 'localAdded' },
  { name: '云端新增', base: [], local: [], remote: [b], status: 'remote_ahead', categories: 'remoteOnly' },
  { name: '仅本地改名', base: [b], local: [bMod], remote: [b], status: 'local_ahead', categories: 'localModified' },
  { name: '仅云端改名', base: [b], local: [b], remote: [bMod], status: 'remote_ahead', categories: 'remoteModified' },
  { name: '两侧都改', base: [b], local: [bMod], remote: [bOther], status: 'conflict', categories: 'both' },
  { name: '本地删除', base: [b], local: [], remote: [b], status: 'local_ahead', categories: 'localDeleted' },
  { name: '云端删除（别处删了）', base: [b], local: [b], remote: [], status: 'remote_ahead', categories: 'remoteDeleted' },
  { name: '本地删除+云端改名', base: [b], local: [], remote: [bMod], status: 'conflict', categories: 'both' },
  { name: '本地改名+云端删除', base: [b], local: [bMod], remote: [], status: 'conflict', categories: 'both' },
  { name: '无基线·两侧都有但不同', base: [], local: [bMod], remote: [bOther], status: 'conflict', categories: 'both' },
];

for (const c of cases) {
  test(`方向真值表：${c.name} → ${c.status}`, async () => {
    const baseline = c.base.length ? { version: 1, syncedAt: '2026-12-01T00:00:00.000Z', bookmarks: c.base } : null;
    const result = await engineFor(c.remote, baseline).compare({ local: c.local as unknown as Bookmark[], manifest: null });
    assert.equal(result.status, c.status);
    if (c.categories) {
      const cats = result.differences.map((d) => getDiffCategory(d as never)).sort().join(',');
      assert.equal(cats, c.categories);
    }
  });
}

// 文件夹移动、folder↔bookmark 同 id 也应归到本地改动
test('方向真值表：仅本地移动文件夹 → 上传', async () => {
  const fA = { id: 'f1', title: 'F', type: 'folder' as const, parentPath: ['A'], root: 'toolbar' };
  const fB = { id: 'f1', title: 'F', type: 'folder' as const, parentPath: ['B'], root: 'toolbar' };
  const baseline = { version: 1, syncedAt: 'x', bookmarks: [fA] };
  const result = await engineFor([fA], baseline).compare({ local: [fB] as unknown as Bookmark[], manifest: null });
  assert.equal(result.status, 'local_ahead');
  assert.equal(result.differences.map((d) => getDiffCategory(d as never)).join(','), 'localModified');
});

test('本地删除+云端改名：不再标成「纯本地删除」（deletedLocally=false，判两侧）', async () => {
  const baseline = { version: 1, syncedAt: 'x', bookmarks: [b] };
  const result = await engineFor([bMod], baseline).compare({ local: [] as unknown as Bookmark[], manifest: null });
  assert.equal(result.differences.length, 1);
  assert.equal(result.differences[0].side, 'both');
  assert.equal(result.differences[0].deletedLocally, false);
});

test('文件夹 id 变了、位置与名称没变：按内容指纹匹配，不误报「本地已删除 + 本地新增」', async () => {
  const cloudFolder = { id: 'cloud-f1', title: '待学习', type: 'folder' as const, parentPath: ['EVE'], root: 'toolbar' };
  const localFolder = { id: 'local-f9', title: '待学习', type: 'folder' as const, parentPath: ['EVE'], root: 'toolbar' };
  const baseline = { version: 1, syncedAt: 'x', bookmarks: [cloudFolder] };

  const result = await engineFor([cloudFolder], baseline).compare({ local: [localFolder] as unknown as Bookmark[], manifest: null });

  assert.equal(result.status, 'in_sync', '同一文件夹只是本地 id 不同，不该报差异');
  assert.equal(result.differences.length, 0);
});

test('书签 id 变了、链接与位置没变：按内容指纹匹配，不误报', async () => {
  const cloudBookmark = { id: 'cloud-b1', title: 'OneSSH', url: 'https://github.com/x', type: 'bookmark' as const, parentPath: ['AI'], root: 'toolbar' };
  const localBookmark = { id: 'local-b9', title: 'OneSSH', url: 'https://github.com/x', type: 'bookmark' as const, parentPath: ['AI'], root: 'toolbar' };

  const result = await engineFor([cloudBookmark], null).compare({ local: [localBookmark] as unknown as Bookmark[], manifest: null });

  assert.equal(result.status, 'in_sync');
  assert.equal(result.differences.length, 0);
});
