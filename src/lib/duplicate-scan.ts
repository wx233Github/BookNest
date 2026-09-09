import type { DuplicateBookmarkResultItem } from '@/core/types/task-results';

type DuplicateScanNode = {
  id: string;
  title: string;
  url?: string;
  dateAdded?: number;
  children?: DuplicateScanNode[];
};

type DuplicateItem = {
  id: string;
  title: string;
  url: string;
  parentTitle: string;
  dateAdded: number | null;
};

export const collectDuplicateBookmarkMap = (
  nodes: DuplicateScanNode[],
  onVisit?: (visitedCount: number) => void
) => {
  const urlMap = new Map<string, DuplicateItem[]>();
  let visitedCount = 0;

  const scanBookmarks = (items: DuplicateScanNode[], parentTitle = '未分类') => {
    for (const node of items) {
      visitedCount += 1;
      onVisit?.(visitedCount);
      if (node.url) {
        const normalizedUrl = node.url.toLowerCase();
        if (!urlMap.has(normalizedUrl)) {
          urlMap.set(normalizedUrl, []);
        }
        urlMap.get(normalizedUrl)!.push({
          id: node.id,
          title: node.title || '未命名书签',
          url: node.url,
          parentTitle,
          dateAdded: typeof node.dateAdded === 'number' ? node.dateAdded : null,
        });
      }
      if (node.children) {
        scanBookmarks(node.children, node.title || parentTitle);
      }
    }
  };

  scanBookmarks(nodes);
  return urlMap;
};

export const buildDuplicateCheckSummary = (urlMap: Map<string, DuplicateItem[]>) => {
  let duplicateGroups = 0;
  let duplicateItems = 0;
  const results: DuplicateBookmarkResultItem[] = [];

  for (const items of urlMap.values()) {
    if (items.length > 1) {
      duplicateGroups++;
      duplicateItems += items.length;
    }
  }

  for (const [url, items] of urlMap.entries()) {
    if (items.length > 1) {
      const sortedItems = [...items].sort((a, b) => {
        const aTime = a.dateAdded ?? Number.MAX_SAFE_INTEGER;
        const bTime = b.dateAdded ?? Number.MAX_SAFE_INTEGER;
        return aTime - bTime;
      });
      results.push({
        id: `duplicate-group-${results.length + 1}`,
        url,
        count: items.length,
        items: sortedItems.map((item, index) => ({
          ...item,
          selected: index === 0,
        })),
      });
    }
  }

  return {
    duplicateGroups,
    duplicateItems,
    results: results.sort((a, b) => b.count - a.count),
  };
};
