import type { TaskResultsState } from '@/core/types/task-results';

export const createTaskResultApplyAction = (deps: {
  loadTaskResults: () => Promise<TaskResultsState>;
  createBackup?: () => Promise<void>;
  deleteBookmark: (bookmarkId: string) => Promise<void>;
  clearTaskResults: () => Promise<void>;
}) => ({
  run: async (options?: { backupBeforeApply?: boolean }) => {
    const taskResults = await deps.loadTaskResults();

    if (options?.backupBeforeApply) {
      await deps.createBackup?.();
    }

    const brokenLinkIds = taskResults.brokenLinks?.items.filter((item) => item.selected).map((item) => item.id) ?? [];
    const duplicateDeleteIds = taskResults.duplicateBookmarks?.items.flatMap((group) => group.items.filter((item) => !item.selected).map((item) => item.id)) ?? [];

    for (const bookmarkId of [...brokenLinkIds, ...duplicateDeleteIds]) {
      await deps.deleteBookmark(bookmarkId);
    }

    await deps.clearTaskResults();
  },
});
