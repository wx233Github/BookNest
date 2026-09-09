import { collectDuplicateBookmarkMap, buildDuplicateCheckSummary } from '@/lib/duplicate-scan';
import { collectFolderReviewSummary } from '@/lib/review-folder-scan';
import { pickScopedNodes } from '@/lib/review-scope';
import type { BookmarkNode } from '@/core/types/bookmark';

type ReviewStartParams = {
  tree: BookmarkNode[];
  scopeIds?: string[];
  throwIfAborted?: () => void;
};

export const prepareFolderReviewStart = ({ tree, scopeIds, throwIfAborted }: ReviewStartParams) => {
  const normalizedScopeIds = scopeIds ?? [];
  const scopedTree = pickScopedNodes(tree, scopeIds);
  const summary = collectFolderReviewSummary(scopedTree, () => throwIfAborted?.());
  throwIfAborted?.();

  return {
    scopeIds: normalizedScopeIds,
    stage: 'folder_review' as const,
    summary,
  };
};

export const prepareGlobalReviewStart = ({ tree, scopeIds }: Omit<ReviewStartParams, 'throwIfAborted'>) => {
  const normalizedScopeIds = scopeIds ?? [];
  const scopedTree = pickScopedNodes(tree, normalizedScopeIds);
  const summary = buildDuplicateCheckSummary(collectDuplicateBookmarkMap(scopedTree));

  return {
    scopeIds: normalizedScopeIds,
    stage: 'global_dedupe' as const,
    summary,
  };
};
