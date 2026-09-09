export const createWorkspaceTaskEntryActions = (deps: {
  abortWorkspaceTasks: () => void;
  markCancelling: () => void;
  refreshAfterCancel: () => Promise<void>;
}) => ({
  cancelWorkspaceTasks: async () => {
    deps.abortWorkspaceTasks();
    deps.markCancelling();

    try {
      await deps.refreshAfterCancel();
    } catch {
      return;
    }
  },
});
