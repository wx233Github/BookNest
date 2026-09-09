import type { StorageAdapter } from '@/core/adapters/storage';
import type { AutoOrganizeSuggestion } from '@/core/types/auto-organize';

export const getCurrentAutoOrganizeSuggestion = async (
  storageAdapter: Pick<StorageAdapter, 'getAutoOrganizeSuggestions'>,
  suggestionId?: string | null
) => {
  const suggestions = await storageAdapter.getAutoOrganizeSuggestions();
  if (suggestionId) {
    const matched = suggestions.find((item) => item.id === suggestionId && item.status === 'pending');
    if (matched) {
      return matched;
    }
  }

  return suggestions.find((item) => item.status === 'pending') ?? null;
};

export const saveAutoOrganizeSuggestionQueue = async (
  storageAdapter: Pick<StorageAdapter, 'getAutoOrganizeSuggestions' | 'setAutoOrganizeSuggestions'>,
  updater: (suggestions: AutoOrganizeSuggestion[]) => AutoOrganizeSuggestion[]
) => {
  const current = await storageAdapter.getAutoOrganizeSuggestions();
  await storageAdapter.setAutoOrganizeSuggestions(updater(current));
};

export const updateRecentAutoOrganizeFolder = async (
  storageAdapter: Pick<StorageAdapter, 'setAutoOrganizeRecentFolder'>,
  payload: { id: string; path: string }
) => {
  const normalizedPath = payload.path.trim();
  const segments = normalizedPath.split('/').filter(Boolean);

  await storageAdapter.setAutoOrganizeRecentFolder({
    id: payload.id,
    path: normalizedPath,
    title: segments[segments.length - 1] || normalizedPath,
    usedAt: new Date().toISOString(),
  });
};
