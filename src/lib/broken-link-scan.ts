import type { BookmarkNode } from '@/core/types/bookmark';
import type { BrokenLinkResultItem, BrokenLinksTaskResult } from '@/core/types/task-results';

export type BookmarkLinkCandidate = {
  id: string;
  title: string;
  url: string;
};

export const isProbeableBookmarkUrl = (url: string) => {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

export const collectBookmarkLinkCandidates = (nodes: BookmarkNode[]): BookmarkLinkCandidate[] => {
  const bookmarks: BookmarkLinkCandidate[] = [];

  const visit = (items: BookmarkNode[]) => {
    for (const node of items) {
      if (node.url) {
        bookmarks.push({
          id: node.id,
          title: node.title || '未命名书签',
          url: node.url,
        });
      }

      if (node.children) {
        visit(node.children);
      }
    }
  };

  visit(nodes);

  return bookmarks;
};

export const buildBrokenLinksTaskResult = (payload: {
  now: string;
  total: number;
  checked: number;
  brokenItems: BrokenLinkResultItem[];
}): BrokenLinksTaskResult => ({
  id: `broken-links-${new Date(payload.now).getTime()}`,
  type: 'broken_links',
  createdAt: payload.now,
  total: payload.total,
  checked: payload.checked,
  flagged: payload.brokenItems.length,
  confirmed: payload.brokenItems.length === 0,
  items: payload.brokenItems,
});

export const buildBrokenLinkCheckLogMessage = (payload: {
  checked: number;
  flagged: number;
  skipped: number;
}) =>
  payload.skipped > 0
    ? `失效链接检查完成，检查 ${payload.checked} 条网页链接，发现 ${payload.flagged} 条异常链接，另跳过 ${payload.skipped} 条非网页链接`
    : `失效链接检查完成，检查 ${payload.checked} 条网页链接，发现 ${payload.flagged} 条异常链接`;
