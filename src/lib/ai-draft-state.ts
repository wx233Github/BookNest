import type { SettingsData, AIProvider } from '../core/types/settings';
import { getActiveAiProfile, getActiveAiProvider, switchAiProvider } from './ai-settings';

type AiDraftStateInput = {
  draft: SettingsData;
  persisted: SettingsData;
  selectedProvider: AIProvider;
};

export const getAiDraftState = ({ draft, persisted, selectedProvider }: AiDraftStateInput) => {
  const displayedAiSettings =
    selectedProvider === getActiveAiProvider(draft) ? draft : switchAiProvider(draft, selectedProvider);
  const persistedDisplayedAiSettings =
    selectedProvider === getActiveAiProvider(persisted)
      ? persisted
      : switchAiProvider(persisted, selectedProvider);

  const activeProfile = getActiveAiProfile(displayedAiSettings);
  const persistedActiveProfile = getActiveAiProfile(persistedDisplayedAiSettings);
  const currentAiState = {
    enabled: displayedAiSettings.ai.enabled,
    autoOrganizeNewBookmarks: displayedAiSettings.ai.autoOrganizeNewBookmarks,
    enableInbox: displayedAiSettings.ai.enableInbox,
    maxBookmarks: displayedAiSettings.ai.maxBookmarks,
    profile: activeProfile,
  };
  const persistedAiState = {
    enabled: persistedDisplayedAiSettings.ai.enabled,
    autoOrganizeNewBookmarks: persistedDisplayedAiSettings.ai.autoOrganizeNewBookmarks,
    enableInbox: persistedDisplayedAiSettings.ai.enableInbox,
    maxBookmarks: persistedDisplayedAiSettings.ai.maxBookmarks,
    profile: persistedActiveProfile,
  };
  const hasCurrentProviderDraftChanges = JSON.stringify(currentAiState) !== JSON.stringify(persistedAiState);

  return {
    hasCurrentProviderDraftChanges,
    hasPendingChanges: hasCurrentProviderDraftChanges,
    shouldShowUndo: hasCurrentProviderDraftChanges,
  };
};
