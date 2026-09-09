export const createPageEntryActions = (deps: {
  clearReviewWorkspace?: () => Promise<void>;
  navigateToReview: () => Promise<void>;
  navigateToLogs: () => void;
  openOptionsPage?: () => Promise<void> | void;
  navigateToSettings?: () => void;
}) => ({
  openReview: async () => {
    await deps.clearReviewWorkspace?.();
    await deps.navigateToReview();
  },
  openReviewHistory: async () => {
    deps.navigateToLogs();
  },
  openSettings: async () => {
    try {
      if (deps.openOptionsPage) {
        await deps.openOptionsPage();
        return;
      }
    } catch {
      // Fall through to local settings navigation.
    }

    deps.navigateToSettings?.();
  },
});
