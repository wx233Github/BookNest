export type BookmarkTreeNodeLike = {
  url?: string;
  children?: BookmarkTreeNodeLike[];
};

export const countBookmarksInTree = (nodes: BookmarkTreeNodeLike[]): number => {
  let count = 0;

  for (const node of nodes) {
    if (node.url) {
      count += 1;
    }
    if (node.children) {
      count += countBookmarksInTree(node.children);
    }
  }

  return count;
};

export const deriveBookmarkChange = ({
  currentCount,
  previousCount,
  hasLastSyncedAt,
}: {
  currentCount: number;
  previousCount: number | null;
  hasLastSyncedAt: boolean;
}) => {
  if (previousCount === null) {
    return {
      nextPreviousCount: currentCount,
      change: hasLastSyncedAt ? currentCount : 0,
      period: hasLastSyncedAt ? '上次同步' : '今天',
    } as const;
  }

  return {
    nextPreviousCount: currentCount,
    change: Math.abs(currentCount - previousCount),
    period: '刚刚',
  } as const;
};
