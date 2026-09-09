import { buildReviewScopeGroups } from '@/lib/review-scope';
import type { BookmarkNode } from '@/core/types/bookmark';
import type { ReviewScopeGroup } from '@/lib/review-workspace-types';

export const createReviewScopeAction = (deps: {
  getTree: () => Promise<BookmarkNode[]>;
  buildGroups?: typeof buildReviewScopeGroups;
}) => {
  const buildGroups = deps.buildGroups ?? buildReviewScopeGroups;

  return {
    getGroups: async (): Promise<ReviewScopeGroup[]> => {
      const tree = await deps.getTree();
      return buildGroups(tree);
    },
  };
};
