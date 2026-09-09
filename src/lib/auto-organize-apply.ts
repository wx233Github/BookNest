import type { AutoOrganizeSuggestion } from '@/core/types/auto-organize';

export const buildAutoOrganizeApplyPlan = (
  suggestion: AutoOrganizeSuggestion,
  suggestions: AutoOrganizeSuggestion[]
) => {
  const targetParentId = suggestion.manualParentId || suggestion.suggestedParentId;
  const targetPath = suggestion.manualParentPath || suggestion.suggestedParentPath;
  const nextTitle = suggestion.manualTitle || suggestion.suggestedTitle;

  return {
    bookmarkId: suggestion.bookmarkId,
    targetParentId,
    nextTitle,
    shouldUpdateTitle: Boolean(nextTitle && nextTitle !== suggestion.bookmarkTitle),
    recentFolder: {
      id: targetParentId,
      path: targetPath,
    },
    logMessage: `已自动整理新书签到 ${targetPath}`,
    remainingSuggestions: suggestions.filter((item) => item.id !== suggestion.id),
  };
};

export const buildAutoOrganizeDismissPlan = (
  suggestion: AutoOrganizeSuggestion,
  suggestions: AutoOrganizeSuggestion[]
) => ({
  remainingSuggestions: suggestions.filter((item) => item.id !== suggestion.id),
});
