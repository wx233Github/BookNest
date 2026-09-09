export type RawAutoOrganizeRecentFolder = {
  id?: unknown;
  title?: unknown;
  path?: unknown;
  usedAt?: unknown;
};

export type RawAutoOrganizeSuggestion = {
  id?: unknown;
  bookmarkId?: unknown;
  bookmarkTitle?: unknown;
  bookmarkUrl?: unknown;
  suggestedTitle?: unknown;
  suggestedParentId?: unknown;
  suggestedParentPath?: unknown;
  confidence?: unknown;
  reasons?: unknown;
  mode?: unknown;
  status?: unknown;
  createdAt?: unknown;
  manualParentId?: unknown;
  manualParentPath?: unknown;
  manualTitle?: unknown;
};

export type RawActionableSuggestion = {
  id?: unknown;
  type?: unknown;
  sourceId?: unknown;
  newName?: unknown;
  newParentId?: unknown;
  draftParentId?: unknown;
  draftFolderName?: unknown;
  draftFolderPath?: unknown;
  confidence?: unknown;
  reason?: unknown;
  sourceTitle?: unknown;
  sourceUrl?: unknown;
  currentParentTitle?: unknown;
  selected?: unknown;
  status?: unknown;
  origin?: unknown;
  manualTargetParentId?: unknown;
  manualTargetParentTitle?: unknown;
  appliedAt?: unknown;
  errorMessage?: unknown;
};

export type RawBrokenLinkItem = {
  id?: unknown;
  title?: unknown;
  url?: unknown;
  status?: unknown;
  statusCode?: unknown;
  message?: unknown;
  selected?: unknown;
};

export type RawBrokenLinksResult = {
  id?: unknown;
  type?: unknown;
  createdAt?: unknown;
  total?: unknown;
  checked?: unknown;
  flagged?: unknown;
  confirmed?: unknown;
  items?: unknown;
};

export type RawDuplicateChoice = {
  id?: unknown;
  title?: unknown;
  url?: unknown;
  parentTitle?: unknown;
  dateAdded?: unknown;
  selected?: unknown;
};

export type RawDuplicateGroup = {
  id?: unknown;
  url?: unknown;
  count?: unknown;
  titles?: unknown;
  items?: unknown;
};

export type RawDuplicateBookmarksResult = {
  id?: unknown;
  type?: unknown;
  createdAt?: unknown;
  total?: unknown;
  groups?: unknown;
  confirmed?: unknown;
  items?: unknown;
};

export type RawTaskResults = {
  brokenLinks?: RawBrokenLinksResult | null;
  duplicateBookmarks?: RawDuplicateBookmarksResult | null;
};

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export const isUnknownArray = (value: unknown): value is unknown[] => Array.isArray(value);
