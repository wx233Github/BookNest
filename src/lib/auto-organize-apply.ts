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
    // 光说「整理到某处」看不出动的是哪一条：自动整理一次只处理一个书签，把标题写进去
    logMessage: `已自动把「${suggestion.bookmarkTitle}」整理到 ${targetPath}`,
    remainingSuggestions: suggestions.filter((item) => item.id !== suggestion.id),
  };
};

export const buildAutoOrganizeDismissPlan = (
  suggestion: AutoOrganizeSuggestion,
  suggestions: AutoOrganizeSuggestion[]
) => ({
  remainingSuggestions: suggestions.filter((item) => item.id !== suggestion.id),
});
