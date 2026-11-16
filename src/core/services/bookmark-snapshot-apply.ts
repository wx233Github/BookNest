import type { Bookmark, BookmarkBindingState } from '../types/bookmark';
import type { StorageAdapter } from '../adapters/storage';
import type { BookmarkAdapter } from '../adapters/bookmark';
import type { SyncProgress } from '../types/sync';
import {
  buildBookmarkMatchSignature,
  buildFolderIndex,
  buildLocalBookmarkSnapshot,
  ensureFolderPath,
  isFolderBookmark,
  isLeafBookmark,
  normalizeBookmarkBindingState,
} from './bookmark-sync-utils';

export type SnapshotApplyOptions = {
  bookmarkAdapter: BookmarkAdapter;
  storage: StorageAdapter;
  /** 要落盘的目标书签集合（远端快照或备份内容） */
  bookmarks: Bookmark[];
  /** 每批处理的条目数，默认 50；传入 Infinity 表示一次性跑完不切批 */
  batchSize?: number;
  onProgress?: (progress: SyncProgress) => void;
};

/**
 * 把一份书签快照落进本地书签树：按 stableId 绑定、签名兜底匹配、补齐目录、更新或新建书签，
 * 最后写回绑定状态。
 *
 * 同步（拉取/合并）与备份恢复原先各有一份实现，且已经分叉：同步那条分批让出主线程并上报进度，
 * 恢复那条一次跑完。这里收敛成一份，由 batchSize 与 onProgress 决定行为。
 */
export const applySnapshotToLocal = async ({
  bookmarkAdapter,
  storage,
  bookmarks,
  batchSize = 50,
  onProgress,
}: SnapshotApplyOptions): Promise<void> => {
  const tree = await bookmarkAdapter.getTree();
  const existingBindings = normalizeBookmarkBindingState(await storage.getLocalBookmarks());
  const snapshot = buildLocalBookmarkSnapshot(tree, existingBindings as unknown as Record<string, unknown>, 'chrome');
  const folderIndex = buildFolderIndex(tree);
  const localByStableId = new Map(snapshot.bookmarks.map((bookmark) => [bookmark.id, bookmark]));
  const localBySignature = new Map<string, Bookmark[]>();

  for (const bookmark of snapshot.bookmarks) {
    if (isFolderBookmark(bookmark)) {
      continue;
    }

    const signature = buildBookmarkMatchSignature(bookmark);
    const items = localBySignature.get(signature) ?? [];
    items.push(bookmark);
    localBySignature.set(signature, items);
  }

  const nextBindings: BookmarkBindingState = {
    version: snapshot.bindings.version,
    byLocalId: { ...snapshot.bindings.byLocalId },
    byStableId: { ...snapshot.bindings.byStableId },
  };

  const sortedBookmarks = [...bookmarks].sort((a, b) => {
    if (isFolderBookmark(a) && isLeafBookmark(b)) return -1;
    if (isLeafBookmark(a) && isFolderBookmark(b)) return 1;
    const aDepth = a.parentPath?.length ?? 0;
    const bDepth = b.parentPath?.length ?? 0;
    return aDepth - bDepth;
  });

  const total = sortedBookmarks.length;
  const step = Number.isFinite(batchSize) && batchSize > 0 ? Math.floor(batchSize) : total || 1;
  onProgress?.({ phase: 'processing', processed: 0, total });

  for (let i = 0; i < sortedBookmarks.length; i += step) {
    const batch = sortedBookmarks.slice(i, i + step);

    for (const bookmark of batch) {
      let localBookmark = localByStableId.get(bookmark.id);

      if (!localBookmark && isLeafBookmark(bookmark)) {
        const candidates = localBySignature.get(buildBookmarkMatchSignature(bookmark)) ?? [];
        if (candidates.length === 1) {
          localBookmark = candidates[0];
          nextBindings.byStableId[bookmark.id] = localBookmark.localId || localBookmark.id;
          nextBindings.byLocalId[localBookmark.localId || localBookmark.id] = bookmark.id;
        }
      }

      const targetParentId = await ensureFolderPath(
        bookmarkAdapter,
        folderIndex,
        bookmark.root ?? 'other',
        bookmark.parentPath ?? [],
      );

      if (isFolderBookmark(bookmark)) {
        const ensuredFolderId = await ensureFolderPath(
          bookmarkAdapter,
          folderIndex,
          bookmark.root ?? 'other',
          [...(bookmark.parentPath ?? []), bookmark.title],
        );

        if (ensuredFolderId) {
          nextBindings.byStableId[bookmark.id] = ensuredFolderId;
          nextBindings.byLocalId[ensuredFolderId] = bookmark.id;
        }
        continue;
      }

      if (localBookmark?.localId) {
        await bookmarkAdapter.updateBookmark(localBookmark.localId, {
          title: bookmark.title,
          url: bookmark.url,
        });

        if (targetParentId && targetParentId !== localBookmark.parentId) {
          await bookmarkAdapter.moveBookmark(localBookmark.localId, targetParentId);
        }

        nextBindings.byStableId[bookmark.id] = localBookmark.localId;
        nextBindings.byLocalId[localBookmark.localId] = bookmark.id;
      } else {
        const created = await bookmarkAdapter.createBookmark({
          title: bookmark.title,
          url: bookmark.url,
          parentId: targetParentId,
        });
        nextBindings.byStableId[bookmark.id] = created.id;
        nextBindings.byLocalId[created.id] = bookmark.id;
      }
    }

    onProgress?.({ phase: 'processing', processed: Math.min(i + step, total), total });
    if (i + step < sortedBookmarks.length) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  onProgress?.({ phase: 'finalizing', processed: total, total });
  await storage.setLocalBookmarks(nextBindings as unknown as Record<string, unknown>);
};
