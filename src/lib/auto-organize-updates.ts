import type { AutoOrganizeSuggestion } from '@/core/types/auto-organize';

export const updateAutoOrganizeSuggestionTarget = (
  suggestions: AutoOrganizeSuggestion[],
  suggestionId: string,
  payload: { parentId: string; parentPath: string }
): AutoOrganizeSuggestion[] =>
  suggestions.map((item) =>
    item.id === suggestionId
      ? {
          ...item,
          manualParentId: payload.parentId,
          manualParentPath: payload.parentPath,
        }
      : item
  );

export const updateAutoOrganizeSuggestionTitle = (
  suggestions: AutoOrganizeSuggestion[],
  suggestionId: string,
  title: string
): AutoOrganizeSuggestion[] =>
  suggestions.map((item) =>
    item.id === suggestionId
      ? {
          ...item,
          manualTitle: title,
        }
      : item
  );
