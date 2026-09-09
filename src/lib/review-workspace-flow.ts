import type { TaskResultsState } from '@/core/types/task-results';
import type { ReviewTaskSelection } from '@/lib/review-workspace-types';

export type ReviewWorkspaceStep = keyof ReviewTaskSelection;

export type ReviewIssueGate = {
  needsConfirmation: boolean;
  hasBrokenLinksToConfirm: boolean;
  hasDuplicateBookmarksToConfirm: boolean;
};

export type ReviewConfirmationSelections = {
  brokenLinkIds: string[];
  duplicateBookmarkIds: string[];
};

export type ReviewWorkspaceNextAction = 'confirm' | 'organize' | 'idle';

export const getReviewWorkspaceSteps = (tasks: ReviewTaskSelection): ReviewWorkspaceStep[] => {
  const steps: ReviewWorkspaceStep[] = [];

  if (tasks.brokenLinks) steps.push('brokenLinks');
  if (tasks.duplicateBookmarks) steps.push('duplicateBookmarks');
  if (tasks.organizeBookmarks) steps.push('organizeBookmarks');

  return steps;
};

export const getReviewIssueGate = (
  taskResults: TaskResultsState,
  tasks: ReviewTaskSelection
): ReviewIssueGate => {
  const hasBrokenLinksToConfirm = Boolean(
    tasks.brokenLinks
      && taskResults.brokenLinks
      && taskResults.brokenLinks.items.length > 0
      && !taskResults.brokenLinks.confirmed
  );
  const hasDuplicateBookmarksToConfirm = Boolean(
    tasks.duplicateBookmarks
      && taskResults.duplicateBookmarks
      && taskResults.duplicateBookmarks.items.length > 0
      && !taskResults.duplicateBookmarks.confirmed
  );

  return {
    needsConfirmation: hasBrokenLinksToConfirm || hasDuplicateBookmarksToConfirm,
    hasBrokenLinksToConfirm,
    hasDuplicateBookmarksToConfirm,
  };
};

export const getReviewConfirmationSelections = (
  taskResults: TaskResultsState,
  tasks: ReviewTaskSelection
): ReviewConfirmationSelections => ({
  brokenLinkIds: tasks.brokenLinks
    ? taskResults.brokenLinks?.items.filter((item) => item.selected).map((item) => item.id) ?? []
    : [],
  duplicateBookmarkIds: tasks.duplicateBookmarks
    ? taskResults.duplicateBookmarks?.items.flatMap((group) => group.items.filter((item) => item.selected).map((item) => item.id)) ?? []
    : [],
});

export const getReviewWorkspaceNextAction = (
  taskResults: TaskResultsState,
  tasks: ReviewTaskSelection
): ReviewWorkspaceNextAction => {
  if (getReviewIssueGate(taskResults, tasks).needsConfirmation) {
    return 'confirm';
  }

  return tasks.organizeBookmarks ? 'organize' : 'idle';
};
