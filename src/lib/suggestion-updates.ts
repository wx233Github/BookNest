import type { ActionableSuggestion } from '@/core/types/suggestion';

export const updateSuggestionSelection = (
  suggestions: ActionableSuggestion[],
  suggestionId: string,
  selected: boolean
): ActionableSuggestion[] =>
  suggestions.map((suggestion) =>
    suggestion.id === suggestionId
      ? {
          ...suggestion,
          selected,
        }
      : suggestion
  );

export const updateSuggestionSelections = (
  suggestions: ActionableSuggestion[],
  suggestionIds: string[],
  selected: boolean
): ActionableSuggestion[] => {
  const idSet = new Set(suggestionIds);
  return suggestions.map((suggestion) =>
    idSet.has(suggestion.id)
      ? {
          ...suggestion,
          selected,
        }
      : suggestion
  );
};

export const updateSuggestionTargetFolder = (
  suggestions: ActionableSuggestion[],
  suggestionId: string,
  payload: { parentId: string; parentTitle: string }
): ActionableSuggestion[] =>
  suggestions.map((suggestion) =>
    suggestion.id === suggestionId
      ? {
          ...suggestion,
          manualTargetParentId: payload.parentId,
          manualTargetParentTitle: payload.parentTitle,
        }
      : suggestion
  );
