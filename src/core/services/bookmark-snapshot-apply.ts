import type { Bookmark, BookmarkBindingState, BookmarkRoot } from '../types/bookmark';
import type { StorageAdapter } from '../adapters/storage';
import type { BookmarkAdapter } from '../adapters/bookmark';
import type { SyncProgress } from '../types/sync';
import { checkSyncSafety, SyncSafetyError } from './sync-safety';
import {
  buildBookmarkMatchSignature,
  buildFolderIndex,
  canonicalizeBookmarks,
  buildLocalBookmarkSnapshot,
  ensureFolderPath,
  isFolderBookmark,
  isLeafBookmark,
  normalizeBookmarkBindingState,
  resolveRootId,
} from './bookmark-sync-utils';
import type { FolderIndex } from './bookmark-sync-utils';

export type SnapshotApplyOptions = {
  bookmarkAdapter: BookmarkAdapter;
  storage: StorageAdapter;
  /** 要落盘的目标书签集合（远端快照或备份内容） */
  bookmarks: Bookmark[];
  /** 每批处理的条目数，默认 50；传入 Infinity 表示一次性跑完不切批 */
  batchSize?: number;
  /**
   * 落盘策略：
   * - 'merge'（默认）：按绑定/签名匹配后增量合并，保留本地独有条目（合并同步、备份恢复用）
   * - 'mirror'：先清空目标根目录下的本地内容，再严格按快照重建根目录与文件夹层级，
   *   保证与云端结构完全一致（下载到本地用）
   */
  mode?: 'merge' | 'mirror';
  /**
   * 增量合并时是否删除「本地有、目标里没有」的条目（三向合并传播删除用）。
   * 默认 false，保持旧的「只增不删」行为。
   */
  deleteMissing?: boolean;
  /**
   * 是否启用 20% 安全保护（仅自动同步传入 true）。启用时若本次删除或新增
   * 超过本地书签数的 20%，直接抛 SyncSafetyError，不做任何写入。
   */
  enforceSafety?: boolean;
  onProgress?: (progress: SyncProgress) => void;
};

/**
 * 把一份书签快照落进本地书签树：按 stableId 绑定、签名兜底匹配、补齐目录、更新或新建书签，
 * 最后写回绑定状态。
 *
 * 同步（拉取/合并）与备份恢复原先各有一份实现，且已经分叉：同步那条分批让出主线程并上报进度，
 * 恢复那条一次跑完。这里收敛成一份，由 batchSize 与 onProgress 决定行为。
 */
/**
 * 20% 安全保护：只看真正会被删掉与新建的条目数，不看前后总数之差。
 * 仅当调用方显式要求（自动同步）时才拦截；手动同步不拦。
 */
const assertSafety = (
  options: SnapshotApplyOptions,
  params: { beforeCount: number; deletions: number; additions: number },
): void => {
  if (!options.enforceSafety) return;
  const check = checkSyncSafety(params);
  if (check.blocked) {
    throw new SyncSafetyError(check);
  }
};

export const applySnapshotToLocal = async (options: SnapshotApplyOptions): Promise<void> => {
  if (options.mode === 'mirror') {
    await mirrorSnapshotToLocal(options);
    return;
  }
  const { bookmarkAdapter, storage, bookmarks, batchSize = 50, onProgress } = options;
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

  // 本地有、目标里没有的条目：只有开了 deleteMissing 才会被删；深的先删，父文件夹不能先于子项
  const targetIds = new Set(bookmarks.map((bookmark) => bookmark.id));
  const staleBookmarks = options.deleteMissing
    ? snapshot.bookmarks
        .filter((bookmark) => !targetIds.has(bookmark.id) && bookmark.localId)
        .sort((a, b) => (b.parentPath?.length ?? 0) - (a.parentPath?.length ?? 0))
    : [];

  assertSafety(options, {
    beforeCount: snapshot.bookmarks.length,
    // 只增不删的合并没有删除量；开了 deleteMissing 才有
    deletions: options.deleteMissing ? staleBookmarks.length : 0,
    additions: bookmarks.filter((bookmark) => !localByStableId.has(bookmark.id)).length,
  });

  if (options.deleteMissing) {
    for (const bookmark of staleBookmarks) {
      const localId = bookmark.localId as string;
      await removeNodeTree(bookmarkAdapter, localId);
      // 绑定状态跟着删掉的节点一起清，否则只会越积越多、指向不存在的节点
      delete nextBindings.byLocalId[localId];
      delete nextBindings.byStableId[bookmark.id];
    }
  }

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
        // 没变就别写：每次同步都逐条 update/move，等于把整棵树的 IPC 全跑一遍，
        // 手机上这就是好几秒，还会顺带刷出一堆书签变更事件。
        if (localBookmark.title !== bookmark.title || localBookmark.url !== bookmark.url) {
          await bookmarkAdapter.updateBookmark(localBookmark.localId, {
            title: bookmark.title,
            url: bookmark.url,
          });
        }

        // parentId 是稳定 id（uuid）或根目录 key，targetParentId 是本地节点 id，
        // 不换算成同一个 id 空间直接比，会把每个书签都当成「位置变了」而白搬一遍。
        const currentParentLocalId = localBookmark.parentId
          ? nextBindings.byStableId[localBookmark.parentId] ?? folderIndex.folderKeyToLocalId.get(localBookmark.parentId)
          : undefined;
        if (targetParentId && currentParentLocalId !== targetParentId) {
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

const removeNodeTree = async (bookmarkAdapter: BookmarkAdapter, id: string): Promise<void> => {
  const children = [...(await bookmarkAdapter.getBookmarks(id))];
  for (const child of children) {
    await removeNodeTree(bookmarkAdapter, child.id);
  }
  await bookmarkAdapter.deleteBookmark(id);
};

/**
 * 镜像落盘：先清空快照涉及的书签根下的本地内容，再严格按快照的根目录与文件夹层级重建。
 * 目标是「下载到本地」后本地结构与云端完全一致，不残留旧条目、不把文件夹铺平。
 * 目标设备缺少某个根（如分身没有「书签栏」）时，直接把内容落到回退的真实根上，
 * 不再新建「书签栏 / 其他书签」这类同名容器文件夹——那不是浏览器真正的根目录。
 */
const mirrorSnapshotToLocal = async (options: SnapshotApplyOptions): Promise<void> => {
  const { bookmarkAdapter, storage, bookmarks, onProgress } = options;
  // 快照先收敛成规范树：同一路径只保留一条，避免重复文件夹被创建两次后留下空壳
  const source = canonicalizeBookmarks(bookmarks);
  const tree = await bookmarkAdapter.getTree();
  const folderIndex = buildFolderIndex(tree);
  const beforeBindings = normalizeBookmarkBindingState(await storage.getLocalBookmarks());
  const beforeSnapshot = buildLocalBookmarkSnapshot(tree, beforeBindings as unknown as Record<string, unknown>, 'chrome');

  // 安全保护按「真正会被清掉 / 新建的条目」算，而不是前后总数之差：
  // 前后都是 100 条但内容完全不同时净变化是 0，靠净变化永远拦不住一次错误覆盖。
  const targetIds = new Set(source.map((bookmark) => bookmark.id));
  const localIds = new Set(beforeSnapshot.bookmarks.map((bookmark) => bookmark.id));
  assertSafety(options, {
    beforeCount: beforeSnapshot.bookmarks.length,
    deletions: beforeSnapshot.bookmarks.filter((bookmark) => !targetIds.has(bookmark.id)).length,
    additions: source.filter((bookmark) => !localIds.has(bookmark.id)).length,
  });

  const total = source.length;
  onProgress?.({ phase: 'processing', processed: 0, total });

  // 清空本地所有参与同步的根（不只快照涉及的根），确保镜像后不残留旧数据
  for (const rootId of Object.values(folderIndex.rootIds)) {
    if (!rootId) continue;
    const children = [...(await bookmarkAdapter.getBookmarks(rootId))];
    for (const child of children) {
      await removeNodeTree(bookmarkAdapter, child.id);
    }
  }

  try {
    const nextBindings = await rebuildFromSnapshot({ bookmarkAdapter, folderIndex, source, onProgress });
    onProgress?.({ phase: 'finalizing', processed: total, total });
    await storage.setLocalBookmarks(nextBindings as unknown as Record<string, unknown>);
  } catch (error) {
    // 本地已经被清空过，失败时不回滚就等于把用户的书签树丢掉：用清空前的快照尽力重建
    // shortcut: 恢复副本只在内存里，service worker 在这几秒内被杀就救不回来；需要跨进程兜底时改成落 storage
    await rebuildFromSnapshot({ bookmarkAdapter, folderIndex, source: beforeSnapshot.bookmarks }).catch(() => undefined);
    throw error;
  }
};

/**
 * 按快照把内容逐条建到各根下（镜像的「建」这一半，失败回滚也复用它）。
 * 父先子后，父文件夹按「根 + 路径」索引；缺根时落到回退的真实根。
 */
const rebuildFromSnapshot = async (params: {
  bookmarkAdapter: BookmarkAdapter;
  folderIndex: FolderIndex;
  source: Bookmark[];
  onProgress?: (progress: SyncProgress) => void;
}): Promise<BookmarkBindingState> => {
  const { bookmarkAdapter, folderIndex, source, onProgress } = params;
  const anchorByRoot = new Map<BookmarkRoot, string>();
  for (const root of new Set(source.map((bookmark) => bookmark.root ?? 'other'))) {
    const direct = folderIndex.rootIds[root];
    const anchor = direct ?? resolveRootId(folderIndex, root);
    if (anchor) anchorByRoot.set(root, anchor);
  }

  const pathKey = (root: BookmarkRoot, path: string[]) => `${root}\u0001${path.join('\u0002')}`;
  const pathToId = new Map<string, string>();
  for (const [root, id] of anchorByRoot) {
    pathToId.set(pathKey(root, []), id);
  }

  const nextBindings: BookmarkBindingState = { version: 1, byLocalId: {}, byStableId: {} };

  // 父先子后：按 parentPath 深度升序，保证创建子项时父文件夹已存在
  const sorted = [...source].sort((a, b) => (a.parentPath?.length ?? 0) - (b.parentPath?.length ?? 0));
  const total = sorted.length;
  let processed = 0;
  for (const bookmark of sorted) {
    const root = bookmark.root ?? 'other';
    const parentPath = bookmark.parentPath ?? [];
    const parentId = pathToId.get(pathKey(root, parentPath)) ?? anchorByRoot.get(root);
    if (!parentId) continue;

    const created = await bookmarkAdapter.createBookmark({
      title: bookmark.title,
      ...(isFolderBookmark(bookmark) ? {} : { url: bookmark.url }),
      parentId,
    });
    if (isFolderBookmark(bookmark)) {
      pathToId.set(pathKey(root, [...parentPath, bookmark.title]), created.id);
    }
    nextBindings.byStableId[bookmark.id] = created.id;
    nextBindings.byLocalId[created.id] = bookmark.id;

    processed += 1;
    onProgress?.({ phase: 'processing', processed, total });
  }

  return nextBindings;
};
