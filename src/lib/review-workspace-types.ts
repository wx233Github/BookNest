export type ReviewTaskSelection = {
  brokenLinks: boolean;
  duplicateBookmarks: boolean;
  organizeBookmarks: boolean;
};

export type ReviewScopeOption = {
  id: string;
  title: string;
  path?: string;
  count: number;
  type: 'root' | 'folder';
  parentId: string | null;
};

export type ReviewScopeGroup = {
  id: 'toolbar' | 'other' | 'mobile';
  title: string;
  description: string;
  options: ReviewScopeOption[];
};

export type ReviewScopeSelectionState = {
  selectedIds: string[];
};

export type ReviewScopeLoadState = 'loading' | 'ready' | 'empty' | 'error';
