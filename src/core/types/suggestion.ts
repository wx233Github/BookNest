export type SuggestionType = 'rename' | 'move' | 'delete' | 'create_folder';

export type SuggestionStatus = 'pending' | 'applied' | 'skipped' | 'failed';

export type SuggestionOrigin = 'ai' | 'rule';

export interface BookmarkSuggestion {
  id: string;
  type: SuggestionType;
  sourceId: string;
  newName?: string;
  newParentId?: string;
  draftParentId?: string;
  draftFolderName?: string;
  draftFolderPath?: string;
  confidence: number;
  reason: string;
}

export interface ActionableSuggestion extends BookmarkSuggestion {
  sourceTitle: string;
  sourceUrl: string;
  currentParentTitle?: string;
  selected: boolean;
  status: SuggestionStatus;
  origin: SuggestionOrigin;
  manualTargetParentId?: string;
  manualTargetParentTitle?: string;
  appliedAt?: string;
  errorMessage?: string;
}
