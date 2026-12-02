import type { BookmarkAdapter } from '@/core/adapters/bookmark';
import type { BookmarkNode } from '@/core/types';
import { getBookmarkRootKind } from '@/core/services/bookmark-sync-utils';

type PushLog = (message: string, level?: 'info' | 'warning' | 'error') => Promise<void> | void;

export interface BookmarkMaintenanceActions {
  /** 清空本地全部书签与文件夹，保留根目录（书签栏 / 其他书签 / 移动设备书签等） */
  clearLocalBookmarks: () => Promise<{ removed: number }>;
}

/**
 * 清空本地书签。
 * 只处理参与同步的书签根（书签栏 / 其他书签 / 移动设备书签），阅读清单等非书签根不动；
 * 子节点先删、文件夹后删（Chrome 的 remove 不能删非空文件夹）。
 */
export const createBookmarkMaintenanceActions = (deps: {
  bookmarkAdapter: BookmarkAdapter;
  pushLog: PushLog;
  /**
   * 清掉「上次同步的基线」。书签被整体清空后基线仍描述清空前的状态，
   * 下一次合并会把它读成「本地把这些全删了」，从而连带删掉云端。缺省时跳过（测试/预览）。
   */
  clearSyncBaseline?: () => Promise<void>;
}): BookmarkMaintenanceActions => {
  const removeNodeTree = async (node: BookmarkNode): Promise<number> => {
    const children = [...(node.children ?? (await deps.bookmarkAdapter.getBookmarks(node.id)))];
    let removed = 0;
    for (const child of children) {
      removed += await removeNodeTree(child);
    }
    await deps.bookmarkAdapter.deleteBookmark(node.id);
    return removed + 1;
  };

  return {
    clearLocalBookmarks: async () => {
      const tree = await deps.bookmarkAdapter.getTree();
      const roots = tree.length === 1 && tree[0].children ? tree[0].children : tree;
      let removed = 0;
      for (const root of roots) {
        if (getBookmarkRootKind(root) === null) continue;
        for (const child of [...(root.children ?? [])]) {
          removed += await removeNodeTree(child);
        }
      }
      await deps.clearSyncBaseline?.();
      await deps.pushLog(`已清空本地书签（${removed} 项）`, 'info');
      return { removed };
    },
  };
};
