import { countBookmarksInTree, deriveBookmarkChange } from '@/lib/dashboard-metrics';
import type { BookmarkTreeNodeLike } from '@/lib/dashboard-metrics';

export const getBookmarkCountWithFallback = async (payload: {
  getTree: () => Promise<BookmarkTreeNodeLike[]>;
  fallbackCount: number;
  onError: (error: unknown) => void;
}): Promise<number> => {
  try {
    const tree = await payload.getTree();
    return countBookmarksInTree(tree);
  } catch (error) {
    payload.onError(error);
    return payload.fallbackCount;
  }
};

export const getBookmarkChangeWithFallback = async (payload: {
  getCurrentCount: () => Promise<number>;
  getLastSyncTime: () => Promise<string | null>;
  previousCount: number | null;
  onError: (error: unknown) => void;
}): Promise<{ change: number; period: string; nextPreviousCount: number | null }> => {
  try {
    const currentCount = await payload.getCurrentCount();
    const lastSaved = await payload.getLastSyncTime();
    const nextChange = deriveBookmarkChange({
      currentCount,
      previousCount: payload.previousCount,
      hasLastSyncedAt: Boolean(lastSaved),
    });

    return {
      change: nextChange.change,
      period: nextChange.period,
      nextPreviousCount: nextChange.nextPreviousCount,
    };
  } catch (error) {
    payload.onError(error);
    return {
      change: 0,
      period: '今天',
      nextPreviousCount: payload.previousCount,
    };
  }
};
