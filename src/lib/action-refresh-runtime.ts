export const runActionWithRefresh = async <T>({
  action,
  refresh,
  onActionError,
  onRefreshError,
}: {
  action: () => Promise<T>;
  refresh: () => Promise<unknown>;
  onActionError?: (error: unknown) => void;
  onRefreshError?: (error: unknown, context: { actionError: unknown | null }) => void;
}): Promise<T> => {
  let result: T | undefined;
  let actionError: unknown = null;

  try {
    result = await action();
  } catch (error) {
    actionError = error;
    onActionError?.(error);
  }

  try {
    await refresh();
  } catch (error) {
    onRefreshError?.(error, { actionError });
  }

  if (actionError) {
    throw actionError;
  }

  return result as T;
};
