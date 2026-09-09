import type { TaskResultsState } from '@/core/types/task-results';

export const normalizeDuplicateSelectionGroup = <T extends { dateAdded: number | null; selected: boolean }>(items: T[]) => {
  if (items.length === 0) {
    return items;
  }

  const selectedItems = items.filter((item) => item.selected);
  const keeper = selectedItems.length === 1
    ? selectedItems[0]
    : [...items].sort((left, right) => {
        const leftTime = typeof left.dateAdded === 'number' ? left.dateAdded : Number.POSITIVE_INFINITY;
        const rightTime = typeof right.dateAdded === 'number' ? right.dateAdded : Number.POSITIVE_INFINITY;
        return leftTime - rightTime;
      })[0] ?? items[0];

  return items.map((item) => ({
    ...item,
    selected: item === keeper,
  }));
};

export const normalizeBrokenLinkSelections = (taskResults: TaskResultsState, selectedIds: string[], markConfirmed = false) => {
  if (!taskResults.brokenLinks) {
    return taskResults;
  }

  const selectedSet = new Set(selectedIds);

  return {
    ...taskResults,
    brokenLinks: {
      ...taskResults.brokenLinks,
      confirmed: markConfirmed,
      items: taskResults.brokenLinks.items.map((item) => ({
        ...item,
        selected: selectedSet.has(item.id),
      })),
    },
  };
};

export const normalizeDuplicateSelections = (taskResults: TaskResultsState, selectedIds: string[], markConfirmed = false) => {
  if (!taskResults.duplicateBookmarks) {
    return taskResults;
  }

  const selectedSet = new Set(selectedIds);
  const nextGroups = taskResults.duplicateBookmarks.items.map((group) => ({
    ...group,
    items: normalizeDuplicateSelectionGroup(
      group.items.map((item) => ({
        ...item,
        selected: selectedSet.has(item.id),
      }))
    ),
  }));

  return {
    ...taskResults,
    duplicateBookmarks: {
      ...taskResults.duplicateBookmarks,
      confirmed: markConfirmed && nextGroups.every((group) => group.items.filter((item) => item.selected).length === 1),
      items: nextGroups,
    },
  };
};
