import assert from 'node:assert/strict';
import test from 'node:test';
import type { Bookmark } from '@/core/types/bookmark';
import { mergeWithBaseline, resolveBaselineForRemote } from '@/core/services/sync-baseline';
import { checkSyncSafety } from '@/core/services/sync-safety';

const bookmark = (id: string, title: string, extra: Partial<Bookmark> = {}): Bookmark => ({
  id,
  localId: id,
  type: 'bookmark',
  title,
  url: `https://example.com/${id}`,
  root: 'toolbar',
  parentPath: [],
  parentId: 'toolbar',
  createdAt: '2026-01-01T00:00:00.000Z',
  modifiedAt: '2026-01-01T00:00:00.000Z',
  platform: 'chrome',
  ...extra,
});

test('本地删除会传播到云端：基线有、本地无、云端未改 → 合并结果不含该条', () => {
  const a = bookmark('a', 'A');
  const b = bookmark('b', 'B');
  const outcome = mergeWithBaseline({ local: [a], remote: [a, b], baseline: [a, b] });

  assert.deepEqual(outcome.bookmarks.map((item) => item.id), ['a']);
  assert.equal(outcome.deletedRemotely, 1);
  assert.equal(outcome.deletedLocally, 0);
});

test('云端删除会传播到本地：基线有、云端无、本地未改 → 合并结果不含该条', () => {
  const a = bookmark('a', 'A');
  const b = bookmark('b', 'B');
  const outcome = mergeWithBaseline({ local: [a, b], remote: [a], baseline: [a, b] });

  assert.deepEqual(outcome.bookmarks.map((item) => item.id), ['a']);
  assert.equal(outcome.deletedLocally, 1);
  assert.equal(outcome.deletedRemotely, 0);
});

test('删除 vs 修改冲突时保留修改方并记录冲突', () => {
  const a = bookmark('a', 'A');
  const aChanged = bookmark('a', 'A 改名');
  // 本地删除 a，但云端把 a 改了名 → 不应删除，保留云端版本并标记冲突
  const outcome = mergeWithBaseline({ local: [], remote: [aChanged], baseline: [a] });

  assert.deepEqual(outcome.bookmarks.map((item) => item.id), ['a']);
  assert.equal(outcome.conflicts.length, 1);
  assert.equal(outcome.conflicts[0].conflictType, 'deleted_local');
});

test('单边修改取修改方，双方都改取本地并记冲突', () => {
  const base = bookmark('a', 'A');
  const localEdit = bookmark('a', 'A 本地');
  const remoteEdit = bookmark('a', 'A 云端');

  const oneSide = mergeWithBaseline({ local: [localEdit], remote: [base], baseline: [base] });
  assert.equal(oneSide.bookmarks[0].title, 'A 本地');
  assert.equal(oneSide.conflicts.length, 0);

  const both = mergeWithBaseline({ local: [localEdit], remote: [remoteEdit], baseline: [base] });
  assert.equal(both.bookmarks[0].title, 'A 本地');
  assert.equal(both.conflicts.length, 1);
  assert.equal(both.conflicts[0].conflictType, 'both_modified');
});

test('新增条目双边都能并入', () => {
  const a = bookmark('a', 'A');
  const localNew = bookmark('l1', '本地新增');
  const remoteNew = bookmark('r1', '云端新增');

  const outcome = mergeWithBaseline({
    local: [a, localNew],
    remote: [a, remoteNew],
    baseline: [a],
  });

  assert.deepEqual(outcome.bookmarks.map((item) => item.id).sort(), ['a', 'l1', 'r1']);
  // 新增必须分方向：本地新增要上传，云端新增要下载
  assert.equal(outcome.addedLocally, 1);
  assert.equal(outcome.addedRemotely, 1);
});

test('安全保护：删除或新增超过 20% 才拦截', () => {
  assert.equal(checkSyncSafety({ beforeCount: 100, deletions: 20, additions: 0 }).blocked, false);
  assert.equal(checkSyncSafety({ beforeCount: 100, deletions: 21, additions: 0 }).blocked, true);
  assert.equal(checkSyncSafety({ beforeCount: 100, deletions: 0, additions: 21 }).blocked, true);
  assert.equal(checkSyncSafety({ beforeCount: 0, deletions: 50, additions: 0 }).blocked, false);
});

test('基线绑定云端：换了 WebDAV 地址就当没有基线，退回并集而不是整批删除', () => {
  const baseline = {
    version: 1 as const,
    syncedAt: '2026-01-01T00:00:00.000Z',
    baseUrl: 'https://dav.example.com/shelvo/',
    bookmarks: [],
  };

  assert.equal(resolveBaselineForRemote(baseline, 'https://dav.example.com/shelvo/')?.baseUrl, 'https://dav.example.com/shelvo/');
  assert.equal(resolveBaselineForRemote(baseline, 'https://other.example.com/shelvo/'), null);
  // 缺归属信息（老数据/测试假适配器）时保持旧行为，不做判断
  assert.equal(resolveBaselineForRemote({ ...baseline, baseUrl: undefined }, 'https://other.example.com/')?.baseUrl, undefined);
  assert.equal(resolveBaselineForRemote(null, 'https://dav.example.com/'), null);
});

test('稳定 id 对不上时用 localId 认领同一条书签，不重复成「一增一删」', () => {
  // 云端条目的 id 是个陌生 uuid，但它记着本地认识的稳定 id
  const local = [bookmark('stable-1', '书签一')];
  const remote = [{ ...bookmark('other-uuid', '书签一'), localId: 'stable-1' }];

  const outcome = mergeWithBaseline({ local, remote, baseline: local });
  assert.equal(outcome.bookmarks.length, 1);
  assert.equal(outcome.addedLocally, 0);
  assert.equal(outcome.addedRemotely, 0);
  assert.equal(outcome.deletedRemotely, 0);
  assert.equal(outcome.deletedLocally, 0);
});
