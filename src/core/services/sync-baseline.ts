import type { Bookmark } from '../types/bookmark';
import type { SyncConflict } from '../types/sync';

/**
 * 上次成功同步后的基线快照。
 *
 * 三向合并（本地 / 云端 / 基线）靠它区分「删除」和「从未存在」：
 * 基线里有、本地没有的条目，才可能是「本地删除」，否则只是本地从未有过。
 */
export interface SyncBaseline {
  version: 1;
  syncedAt: string;
  /** 基线所属的 WebDAV 地址：换了云端后旧基线不成立，否则会被读成「云端把书签全删了」 */
  baseUrl?: string;
  bookmarks: Bookmark[];
}

/**
 * 只接受「同一个云端」的基线。
 *
 * 换 WebDAV 地址/目录后旧基线描述的是另一份数据，拿它判断删除会把云端或本地整批清掉；
 * 任一侧缺少地址信息（老数据、测试假适配器）时保持旧行为，不做判断。
 */
export const resolveBaselineForRemote = (
  baseline: SyncBaseline | null,
  currentBaseUrl: string | undefined,
): SyncBaseline | null => {
  if (!baseline) return null;
  const recorded = (baseline.baseUrl ?? '').trim();
  const current = (currentBaseUrl ?? '').trim();
  if (!recorded || !current) return baseline;
  return recorded === current ? baseline : null;
};

export interface BaselineMergeOutcome {
  /** 合并后的目标书签集合（已含删除结果） */
  bookmarks: Bookmark[];
  /** 无法自动判定、需要用户注意的冲突（删除 vs 修改） */
  conflicts: SyncConflict[];
  /** 因本地删除而需要从云端删除的数量 */
  deletedRemotely: number;
  /** 因云端删除而需要从本地删除的数量 */
  deletedLocally: number;
  /** 本地新增（要写到云端） */
  addedLocally: number;
  /** 云端新增（要落到本地） */
  addedRemotely: number;
  /** 本地修改（要写到云端） */
  modifiedLocally: number;
  /** 云端修改（要落到本地） */
  modifiedRemotely: number;
}

/** 内容是否完全相同（类型 / 名称 / 链接 / 根 / 父路径）；用于三向判断「哪一侧改过」 */
export const sameBookmark = (a: Bookmark, b: Bookmark): boolean =>
  (a.type ?? 'bookmark') === (b.type ?? 'bookmark') &&
  a.title === b.title &&
  a.url === b.url &&
  (a.root ?? 'other') === (b.root ?? 'other') &&
  (a.parentPath ?? []).join('\u0002') === (b.parentPath ?? []).join('\u0002');

/**
 * 三向合并：以基线为共同祖先，推导本地/云端的增删改。
 *
 * 规则（对齐 floccus 的双向 diff）：
 * - 基线有、本地无、云端未改 → 本地删除，删云端
 * - 基线有、本地无、云端已改 → 冲突（删除 vs 修改），保留云端并记冲突
 * - 基线有、云端无、本地未改 → 云端删除，删本地
 * - 基线有、云端无、本地已改 → 冲突，保留本地并记冲突
 * - 两边都有 → 谁改了就取谁；两边都改则取本地并记冲突
 * - 基线没有（新增）→ 只在一侧则并入，两侧都有则取本地
 */
export const mergeWithBaseline = (params: {
  local: Bookmark[];
  remote: Bookmark[];
  baseline: Bookmark[];
}): BaselineMergeOutcome => {
  // 与 compare 的判定口径对齐：稳定 id 对不上时，云端条目的 localId 也可能是本地认识的稳定 id。
  // 基线与本地是可信的一侧；只有云端条目的 id 谁也不认识、localId 却认识时才改用它做键，
  // 否则同一书签会被拆成「云端删了一条 + 云端多了一条」。正常路径不受影响。
  const knownIds = new Set<string>();
  for (const list of [params.baseline, params.local]) {
    for (const bookmark of list) knownIds.add(bookmark.id);
  }
  const mergeKey = (bookmark: Bookmark): string =>
    (bookmark.localId && knownIds.has(bookmark.localId) && !knownIds.has(bookmark.id) ? bookmark.localId : bookmark.id);

  const localMap = new Map(params.local.map((b) => [mergeKey(b), b]));
  const remoteMap = new Map(params.remote.map((b) => [mergeKey(b), b]));
  const baselineMap = new Map(params.baseline.map((b) => [b.id, b]));
  const conflicts: SyncConflict[] = [];

  const bookmarks: Bookmark[] = [];
  let deletedRemotely = 0;
  let deletedLocally = 0;
  // 增改都按方向分开记：两边都叫「新增/修改」，混在一起日志就丢了方向
  let addedLocally = 0;
  let addedRemotely = 0;
  let modifiedLocally = 0;
  let modifiedRemotely = 0;

  const ids = new Set<string>();
  for (const map of [baselineMap, localMap, remoteMap]) {
    for (const id of map.keys()) ids.add(id);
  }

  for (const id of ids) {
    const base = baselineMap.get(id);
    const local = localMap.get(id);
    const remote = remoteMap.get(id);

    // 本地删除的判定
    if (base && !local && remote) {
      if (sameBookmark(base, remote)) {
        // 云端未改 → 传播删除到云端
        deletedRemotely += 1;
      } else {
        // 云端改过 → 保留云端的改动，落到本地
        bookmarks.push(remote);
        modifiedRemotely += 1;
        conflicts.push({
          id,
          conflictType: 'deleted_local',
          localBookmark: base,
          remoteBookmark: remote,
        });
      }
      continue;
    }

    // 云端删除的判定
    if (base && local && !remote) {
      if (sameBookmark(base, local)) {
        // 本地未改 → 删除本地
        deletedLocally += 1;
      } else {
        // 本地改过 → 保留本地的改动，写到云端
        bookmarks.push(local);
        modifiedLocally += 1;
        conflicts.push({
          id,
          conflictType: 'deleted_remote',
          localBookmark: local,
          remoteBookmark: base,
        });
      }
      continue;
    }

    if (local && remote) {
      if (!base) {
        // 两侧都新增（多半是绑定的稳定 id），以本地为准
        bookmarks.push(local);
        addedLocally += 1;
        continue;
      }
      const localChanged = !sameBookmark(local, base);
      const remoteChanged = !sameBookmark(remote, base);
      if (localChanged && remoteChanged && !sameBookmark(local, remote)) {
        bookmarks.push(local);
        modifiedLocally += 1;
        conflicts.push({
          id,
          conflictType: 'both_modified',
          localBookmark: local,
          remoteBookmark: remote,
        });
      } else if (remoteChanged && !localChanged) {
        bookmarks.push(remote);
        modifiedRemotely += 1;
      } else {
        bookmarks.push(local);
        if (localChanged) modifiedLocally += 1;
      }
      continue;
    }

    if (local && !remote) {
      bookmarks.push(local);
      addedLocally += 1;
      continue;
    }

    if (!local && remote) {
      bookmarks.push(remote);
      addedRemotely += 1;
      continue;
    }

    // 两边都没有 → 已经都删了
  }

  return { bookmarks, conflicts, deletedRemotely, deletedLocally, addedLocally, addedRemotely, modifiedLocally, modifiedRemotely };
};
