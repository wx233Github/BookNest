export interface AutoOrganizeFolderOption {
  id: string;
  title: string;
  path: string;
}

export interface AutoOrganizeSuggestion {
  id: string;
  bookmarkId: string;
  bookmarkTitle: string;
  bookmarkUrl: string;
  suggestedTitle: string;
  suggestedParentId: string;
  suggestedParentPath: string;
  confidence: number;
  reasons: string[];
  mode?: 'ai' | 'fallback';
  status: 'pending' | 'dismissed' | 'applied';
  createdAt: string;
  manualParentId?: string;
  manualParentPath?: string;
  manualTitle?: string;
}

export interface AutoOrganizeRecentFolder {
  id: string;
  title: string;
  path: string;
  usedAt: string;
}

export interface AutoOrganizeDecision {
  suggestedParentId: string;
  suggestedParentPath: string;
  suggestedTitle: string;
  confidence: number;
  reasons: string[];
  mode?: 'ai' | 'fallback';
}
