import type { AutoOrganizeRecentFolder, AutoOrganizeSuggestion } from '../../core/types/auto-organize';
import type { ActionableSuggestion } from '../../core/types/suggestion';
import type { TaskResultsState, DuplicateBookmarkChoice, DuplicateBookmarkResultItem, BrokenLinkStatus, BrokenLinkResultItem } from '../../core/types/task-results';
import type {
  RawAutoOrganizeRecentFolder,
  RawAutoOrganizeSuggestion,
  RawActionableSuggestion,
  RawTaskResults,
  RawDuplicateGroup,
  RawDuplicateChoice,
} from '../../core/types/storage-raw';
import { isRecord, isUnknownArray } from '../../core/types/storage-raw';

export const normalizeAutoOrganizeRecentFolder = (folder: unknown): AutoOrganizeRecentFolder | null => {
  if (!isRecord(folder)) {
    return null;
  }

  const raw = folder as RawAutoOrganizeRecentFolder;
  if (!raw.id || !raw.path) {
    return null;
  }

  return {
    id: String(raw.id),
    title: String(raw.title || raw.path),
    path: String(raw.path),
    usedAt: typeof raw.usedAt === 'string' ? raw.usedAt : new Date().toISOString(),
  };
};

export const normalizeAutoOrganizeSuggestion = (suggestion: unknown): AutoOrganizeSuggestion | null => {
  if (!isRecord(suggestion)) {
    return null;
  }

  const raw = suggestion as RawAutoOrganizeSuggestion;
  return {
    id: raw.id ? String(raw.id) : `auto-organize-${Date.now()}`,
    bookmarkId: raw.bookmarkId ? String(raw.bookmarkId) : '',
    bookmarkTitle: raw.bookmarkTitle ? String(raw.bookmarkTitle) : '未命名书签',
    bookmarkUrl: raw.bookmarkUrl ? String(raw.bookmarkUrl) : '',
    suggestedTitle: raw.suggestedTitle ? String(raw.suggestedTitle) : raw.bookmarkTitle ? String(raw.bookmarkTitle) : '未命名书签',
    suggestedParentId: raw.suggestedParentId ? String(raw.suggestedParentId) : '',
    suggestedParentPath: raw.suggestedParentPath ? String(raw.suggestedParentPath) : '未分类',
    confidence: typeof raw.confidence === 'number' ? raw.confidence : 0.5,
    reasons: isUnknownArray(raw.reasons) ? raw.reasons.map(String) : [],
    mode: raw.mode === 'fallback' ? 'fallback' : 'ai',
    status: raw.status === 'applied' || raw.status === 'dismissed' ? raw.status : 'pending',
    createdAt: raw.createdAt ? String(raw.createdAt) : new Date().toISOString(),
    manualParentId: raw.manualParentId ? String(raw.manualParentId) : undefined,
    manualParentPath: raw.manualParentPath ? String(raw.manualParentPath) : undefined,
    manualTitle: raw.manualTitle ? String(raw.manualTitle) : undefined,
  };
};

export const createEmptyTaskResults = (): TaskResultsState => ({
  brokenLinks: null,
  duplicateBookmarks: null,
});

export const normalizeSuggestions = (suggestions: unknown): ActionableSuggestion[] => {
  if (!isUnknownArray(suggestions)) {
    return [];
  }

  return suggestions.map((item, index): ActionableSuggestion => {
    if (!isRecord(item)) {
      return {
        id: `suggestion-${index}`,
        type: 'rename',
        sourceId: '',
        confidence: 0.5,
        reason: '待确认建议',
        sourceTitle: '未命名书签',
        sourceUrl: '',
        selected: true,
        status: 'pending',
        origin: 'ai',
      };
    }

    const raw = item as RawActionableSuggestion;
    return {
      id: raw.id ? String(raw.id) : `suggestion-${index}`,
      type: raw.type === 'move' || raw.type === 'delete' || raw.type === 'create_folder' ? raw.type : 'rename',
      sourceId: raw.sourceId ? String(raw.sourceId) : '',
      newName: raw.newName ? String(raw.newName) : undefined,
      newParentId: raw.newParentId ? String(raw.newParentId) : undefined,
      draftParentId: raw.draftParentId ? String(raw.draftParentId) : undefined,
      draftFolderName: raw.draftFolderName ? String(raw.draftFolderName) : undefined,
      draftFolderPath: raw.draftFolderPath ? String(raw.draftFolderPath) : undefined,
      confidence: typeof raw.confidence === 'number' ? raw.confidence : 0.5,
      reason: raw.reason ? String(raw.reason) : '待确认建议',
      sourceTitle: raw.sourceTitle ? String(raw.sourceTitle) : '未命名书签',
      sourceUrl: raw.sourceUrl ? String(raw.sourceUrl) : '',
      currentParentTitle: raw.currentParentTitle ? String(raw.currentParentTitle) : undefined,
      selected: raw.selected !== false,
      status: raw.status === 'applied' || raw.status === 'skipped' || raw.status === 'failed' ? raw.status : 'pending',
      origin: raw.origin === 'rule' ? 'rule' : 'ai',
      manualTargetParentId: raw.manualTargetParentId ? String(raw.manualTargetParentId) : undefined,
      manualTargetParentTitle: raw.manualTargetParentTitle ? String(raw.manualTargetParentTitle) : undefined,
      appliedAt: raw.appliedAt ? String(raw.appliedAt) : undefined,
      errorMessage: raw.errorMessage ? String(raw.errorMessage) : undefined,
    };
  });
};

const normalizeDuplicateSelectionItems = (items: DuplicateBookmarkChoice[]): DuplicateBookmarkChoice[] => {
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

export const normalizeTaskResults = (results: unknown): TaskResultsState => {
  if (!isRecord(results)) {
    return createEmptyTaskResults();
  }

  const raw = results as RawTaskResults;

  const brokenLinks = raw.brokenLinks && isRecord(raw.brokenLinks)
    ? {
        id: raw.brokenLinks.id ? String(raw.brokenLinks.id) : '',
        type: 'broken_links' as const,
        createdAt: raw.brokenLinks.createdAt ? String(raw.brokenLinks.createdAt) : new Date().toISOString(),
        total: typeof raw.brokenLinks.total === 'number' ? raw.brokenLinks.total : 0,
        checked: typeof raw.brokenLinks.checked === 'number' ? raw.brokenLinks.checked : 0,
        flagged: typeof raw.brokenLinks.flagged === 'number' ? raw.brokenLinks.flagged : 0,
        confirmed: Boolean(raw.brokenLinks.confirmed),
        items: isUnknownArray(raw.brokenLinks.items)
          ? raw.brokenLinks.items.filter(isRecord).map((item): BrokenLinkResultItem => ({
              id: item.id ? String(item.id) : '',
              title: item.title ? String(item.title) : '',
              url: item.url ? String(item.url) : '',
              status: (typeof item.status === 'string' ? item.status : 'broken') as BrokenLinkStatus,
              statusCode: typeof item.statusCode === 'number' ? item.statusCode : undefined,
              message: item.message ? String(item.message) : '',
              selected: item.selected !== false,
            }))
          : [],
      }
    : null;

  const duplicateBookmarks = raw.duplicateBookmarks && isRecord(raw.duplicateBookmarks)
    ? (() => {
        const rawItems = raw.duplicateBookmarks.items;
        if (!isUnknownArray(rawItems)) {
          return null;
        }

        const normalizedGroups: DuplicateBookmarkResultItem[] = rawItems
          .filter(isRecord)
          .map((group, groupIndex): DuplicateBookmarkResultItem | null => {
            const rawGroup = group as RawDuplicateGroup;
            const groupId = rawGroup.id ? String(rawGroup.id) : `duplicate-group-${groupIndex}`;

            const hasItems = isUnknownArray(rawGroup.items) && rawGroup.items.length > 0;
            const hasTitles = isUnknownArray(rawGroup.titles) && rawGroup.titles.length > 0;

            let items: DuplicateBookmarkChoice[];
            if (hasItems) {
              items = (rawGroup.items as unknown[])
                .filter(isRecord)
                .map((item): DuplicateBookmarkChoice => {
                  const rawItem = item as RawDuplicateChoice;
                  return {
                    id: rawItem.id ? String(rawItem.id) : '',
                    title: rawItem.title ? String(rawItem.title) : '',
                    url: rawItem.url ? String(rawItem.url) : (rawGroup.url ? String(rawGroup.url) : ''),
                    parentTitle: rawItem.parentTitle ? String(rawItem.parentTitle) : '未分类',
                    dateAdded: typeof rawItem.dateAdded === 'number' ? rawItem.dateAdded : null,
                    selected: rawItem.selected !== false,
                  };
                });
            } else if (hasTitles) {
              items = (rawGroup.titles as unknown[]).map((title, itemIndex): DuplicateBookmarkChoice => ({
                id: `${groupId}-legacy-${itemIndex}`,
                title: String(title),
                url: rawGroup.url ? String(rawGroup.url) : '',
                parentTitle: '未分类',
                dateAdded: null,
                selected: itemIndex === 0,
              }));
            } else {
              return null;
            }

            return {
              id: groupId,
              url: rawGroup.url ? String(rawGroup.url) : '',
              count: typeof rawGroup.count === 'number' ? rawGroup.count : items.length,
              items: normalizeDuplicateSelectionItems(items),
            };
          })
          .filter((group): group is DuplicateBookmarkResultItem => group !== null);

        return {
          id: raw.duplicateBookmarks.id ? String(raw.duplicateBookmarks.id) : '',
          type: 'duplicate_bookmarks' as const,
          createdAt: raw.duplicateBookmarks.createdAt ? String(raw.duplicateBookmarks.createdAt) : new Date().toISOString(),
          total: typeof raw.duplicateBookmarks.total === 'number' ? raw.duplicateBookmarks.total : normalizedGroups.length,
          groups: typeof raw.duplicateBookmarks.groups === 'number' ? raw.duplicateBookmarks.groups : normalizedGroups.length,
          confirmed: normalizedGroups.every((group) => group.items.filter((item) => item.selected).length === 1),
          items: normalizedGroups,
        };
      })()
    : null;

  return { brokenLinks, duplicateBookmarks };
};
