import test from 'node:test';
import assert from 'node:assert/strict';

import { SyncEngine } from '@/core/services/sync-engine';
import type { Bookmark } from '@/core/types/bookmark';

const makeEngine = ({ remote, baseline }: { remote: unknown[]; baseline: unknown }) =>
  new SyncEngine(
    {
      getLocalBookmarks: async () => [],
      getSyncBaseline: async () => baseline,
      getDeviceId: async () => 'dev-test',
      setSyncBaseline: async () => undefined,
      getSettings: async () => ({ webdav: {} }),
    } as never,
    {} as never,
    { loadBookmarks: async () => remote, loadManifest: async () => null } as never,
    {} as never
  );

test('同一 id 云端是文件夹、本地是书签：拆成「本地新增 + 云端文件夹已删除」，不判「已修改」', async () => {
  const local = [
    { id: 'v1', title: 'GitHub - Lyncrisy/OneSSH', url: 'https://github.com/Lyncrisy/OneSSH', type: 'bookmark' },
  ];
  const remote = [{ id: 'v1', title: '视频', type: 'folder' }];
  const baseline = { version: 1, syncedAt: '2026-12-01T00:00:00.000Z', bookmarks: [{ id: 'v1', title: '视频', type: 'folder' }] };

  const result = await makeEngine({ remote, baseline }).compare({
    local: local as unknown as Bookmark[],
    manifest: null,
  });

  const kinds = result.differences.map((item) => `${item.type}:${item.bookmark.type}`).sort();
  assert.deepEqual(kinds, ['added:bookmark', 'deleted:folder']);
  const deleted = result.differences.find((item) => item.type === 'deleted');
  assert.equal(deleted?.deletedLocally, true, '云端文件夹在上次基线里存在，属于「本地已删除」');
});

const baselineOne = (overrides: Record<string, unknown> = {}) => ({
  version: 1,
  syncedAt: '2026-12-01T00:00:00.000Z',
  bookmarks: [{ id: 'v1', title: 'Google', url: 'https://google.com', type: 'bookmark', parentPath: ['旧文件夹'], ...overrides }],
});

test('本地改名/移动、云端没变：判「本地修改」→ 上传，而不是合并冲突', async () => {
  const baseline = baselineOne();
  const local = [{ id: 'v1', title: 'GitHub - OneSSH', url: 'https://github.com/Lyncrisy/OneSSH', type: 'bookmark', parentPath: ['无限进步', 'AI'] }];
  const remote = [{ id: 'v1', title: 'Google', url: 'https://google.com', type: 'bookmark', parentPath: ['旧文件夹'] }];

  const result = await makeEngine({ remote, baseline }).compare({ local: local as unknown as Bookmark[], manifest: null });

  assert.equal(result.status, 'local_ahead', '只有本地改过 → 待上传');
  assert.equal(result.differences.length, 1);
  assert.equal(result.differences[0].type, 'modified');
  assert.equal(result.differences[0].side, 'local');
});

test('云端改名、本地没变：判「云端修改」→ 下载', async () => {
  const baseline = baselineOne();
  const local = [{ id: 'v1', title: 'Google', url: 'https://google.com', type: 'bookmark', parentPath: ['旧文件夹'] }];
  const remote = [{ id: 'v1', title: 'Google 新名', url: 'https://google.com', type: 'bookmark', parentPath: ['旧文件夹'] }];

  const result = await makeEngine({ remote, baseline }).compare({ local: local as unknown as Bookmark[], manifest: null });

  assert.equal(result.status, 'remote_ahead', '只有云端改过 → 待下载');
  assert.equal(result.differences[0].side, 'remote');
});

test('两侧都改过：才判冲突 → 合并', async () => {
  const baseline = baselineOne();
  const local = [{ id: 'v1', title: '本地改名', url: 'https://google.com', type: 'bookmark', parentPath: ['旧文件夹'] }];
  const remote = [{ id: 'v1', title: '云端改名', url: 'https://google.com', type: 'bookmark', parentPath: ['旧文件夹'] }];

  const result = await makeEngine({ remote, baseline }).compare({ local: local as unknown as Bookmark[], manifest: null });

  assert.equal(result.status, 'conflict');
  assert.equal(result.differences[0].side, 'both');
});
