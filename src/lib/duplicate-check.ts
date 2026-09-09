import type { DuplicateBookmarkResultItem, DuplicateBookmarksTaskResult } from '@/core/types/task-results';

export const buildDuplicateCheckTaskResult = (payload: {
  now: string;
  duplicateGroups: number;
  duplicateItems: number;
  results: DuplicateBookmarkResultItem[];
}): DuplicateBookmarksTaskResult => ({
  id: `duplicate-${new Date(payload.now).getTime()}`,
  type: 'duplicate_bookmarks',
  createdAt: payload.now,
  total: payload.duplicateItems,
  groups: payload.duplicateGroups,
  confirmed: payload.duplicateGroups === 0,
  items: [...payload.results].sort((a, b) => b.count - a.count),
});

export const buildDuplicateCheckLogMessage = (payload: {
  duplicateGroups: number;
  duplicateItems: number;
}) => `重复书签检查完成，发现 ${payload.duplicateGroups} 组重复书签（共 ${payload.duplicateItems} 个重复项）`;
