import { updateAutoOrganizeSuggestionTarget, updateAutoOrganizeSuggestionTitle } from '@/lib/auto-organize-updates';
import { buildAutoOrganizeApplyPlan, buildAutoOrganizeDismissPlan } from '@/lib/auto-organize-apply';
import type { AutoOrganizeSuggestion } from '@/core/types/auto-organize';

export const syncAutoOrganizeSuggestionsAfterTargetChange = ({
  suggestions,
  payload,
}: {
  suggestions: AutoOrganizeSuggestion[];
  payload: { suggestionId: string; parentId: string; parentPath: string };
}) => updateAutoOrganizeSuggestionTarget(suggestions, payload.suggestionId, payload);

export const syncAutoOrganizeSuggestionsAfterTitleChange = ({
  suggestions,
  payload,
}: {
  suggestions: AutoOrganizeSuggestion[];
  payload: { suggestionId: string; title: string };
}) => updateAutoOrganizeSuggestionTitle(suggestions, payload.suggestionId, payload.title);

export const syncAutoOrganizeSuggestionsAfterApply = ({
  suggestions,
  suggestionId,
}: {
  suggestions: AutoOrganizeSuggestion[];
  suggestionId?: string | null;
}) => {
  const suggestion = suggestionId
    ? suggestions.find((item) => item.id === suggestionId && item.status === 'pending') ?? null
    : suggestions.find((item) => item.status === 'pending') ?? null;

  if (!suggestion) {
    return suggestions;
  }

  return buildAutoOrganizeApplyPlan(suggestion, suggestions).remainingSuggestions;
};

export const syncAutoOrganizeSuggestionsAfterDismiss = ({
  suggestions,
  suggestionId,
}: {
  suggestions: AutoOrganizeSuggestion[];
  suggestionId?: string | null;
}) => {
  const suggestion = suggestionId
    ? suggestions.find((item) => item.id === suggestionId && item.status === 'pending') ?? null
    : suggestions.find((item) => item.status === 'pending') ?? null;

  const fallbackSuggestion = suggestion ?? suggestions.find((item) => item.status === 'pending') ?? null;
  if (!fallbackSuggestion) {
    return suggestions;
  }

  return buildAutoOrganizeDismissPlan(fallbackSuggestion, suggestions).remainingSuggestions;
};
