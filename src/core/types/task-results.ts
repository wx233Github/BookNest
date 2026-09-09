export type BrokenLinkStatus =
  | 'broken'
  | 'timeout'
  | 'unauthorized'
  | 'forbidden'
  | 'server_error'
  | 'network_error';

export type BrokenLinkResultItem = {
  id: string;
  title: string;
  url: string;
  status: BrokenLinkStatus;
  statusCode?: number;
  message: string;
  selected: boolean;
};

export type BrokenLinksTaskResult = {
  id: string;
  type: 'broken_links';
  createdAt: string;
  total: number;
  checked: number;
  flagged: number;
  confirmed: boolean;
  items: BrokenLinkResultItem[];
};

export type DuplicateBookmarkChoice = {
  id: string;
  title: string;
  url: string;
  parentTitle: string;
  dateAdded: number | null;
  selected: boolean;
};

export type DuplicateBookmarkResultItem = {
  id: string;
  url: string;
  count: number;
  items: DuplicateBookmarkChoice[];
};

export type DuplicateBookmarksTaskResult = {
  id: string;
  type: 'duplicate_bookmarks';
  createdAt: string;
  total: number;
  groups: number;
  confirmed: boolean;
  items: DuplicateBookmarkResultItem[];
};

export type TaskResultsState = {
  brokenLinks: BrokenLinksTaskResult | null;
  duplicateBookmarks: DuplicateBookmarksTaskResult | null;
};
