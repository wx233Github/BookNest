import type { AIProvider, AIProviderProfile, AIProviderProfiles, AISettings, SettingsData } from '@/core/types/settings';
import { aiProviderMeta } from '@/lib/app-config';

const getProviderDefaults = (provider: AIProvider): AIProviderProfile => ({
  baseUrl: aiProviderMeta[provider].baseUrlPlaceholder,
  model: aiProviderMeta[provider].modelPlaceholder,
  apiKey: '',
  ...(provider === 'openai' ? { openaiApiMode: 'chat_completions' as const } : {}),
});

const normalizeProfile = (provider: AIProvider, profile?: Partial<AIProviderProfile> | null): AIProviderProfile => {
  const defaults = getProviderDefaults(provider);

  return {
    ...defaults,
    ...profile,
    baseUrl: profile?.baseUrl ?? defaults.baseUrl,
    model: profile?.model ?? defaults.model,
    apiKey: profile?.apiKey ?? defaults.apiKey,
    ...(provider === 'openai'
      ? { openaiApiMode: profile?.openaiApiMode ?? defaults.openaiApiMode ?? 'chat_completions' }
      : {}),
  };
};

export const getActiveAiProvider = (settings: Pick<SettingsData, 'ai'>): AIProvider =>
  settings.ai.activeProvider ?? settings.ai.provider;

export const normalizeAiSettings = (ai: AISettings): AISettings => {
  const activeProvider = ai.activeProvider ?? ai.provider;
  const existingProfiles = (ai.profiles ?? {}) as AIProviderProfiles;
  const migratedCurrentProfile = normalizeProfile(activeProvider, {
    ...existingProfiles[activeProvider],
    baseUrl: existingProfiles[activeProvider]?.baseUrl ?? ai.baseUrl,
    model: existingProfiles[activeProvider]?.model ?? ai.model,
    apiKey: existingProfiles[activeProvider]?.apiKey ?? ai.apiKey,
    openaiApiMode: activeProvider === 'openai'
      ? (existingProfiles[activeProvider]?.openaiApiMode ?? ai.openaiApiMode)
      : undefined,
  });

  const profiles: AIProviderProfiles = {
    ...existingProfiles,
    [activeProvider]: migratedCurrentProfile,
  };

  return {
    ...ai,
    provider: activeProvider,
    activeProvider,
    baseUrl: migratedCurrentProfile.baseUrl,
    model: migratedCurrentProfile.model,
    apiKey: migratedCurrentProfile.apiKey,
    openaiApiMode: activeProvider === 'openai' ? migratedCurrentProfile.openaiApiMode ?? 'chat_completions' : ai.openaiApiMode,
    profiles,
  };
};

export const getActiveAiProfile = (settings: Pick<SettingsData, 'ai'>): AIProviderProfile => {
  const normalizedAi = normalizeAiSettings(settings.ai);
  return normalizeProfile(normalizedAi.activeProvider ?? normalizedAi.provider, normalizedAi.profiles?.[normalizedAi.activeProvider ?? normalizedAi.provider]);
};

export const updateAiProfile = (
  settings: SettingsData,
  provider: AIProvider,
  updater: (profile: AIProviderProfile) => AIProviderProfile
): SettingsData => {
  const normalizedAi = normalizeAiSettings(settings.ai);
  const nextProfile = normalizeProfile(provider, updater(normalizeProfile(provider, normalizedAi.profiles?.[provider])));
  const nextProfiles: AIProviderProfiles = {
    ...normalizedAi.profiles,
    [provider]: nextProfile,
  };
  const activeProvider = normalizedAi.activeProvider ?? normalizedAi.provider;
  const activeProfile = provider === activeProvider
    ? nextProfile
    : normalizeProfile(activeProvider, nextProfiles[activeProvider]);

  return {
    ...settings,
    ai: {
      ...normalizedAi,
      provider: activeProvider,
      activeProvider,
      baseUrl: activeProfile.baseUrl,
      model: activeProfile.model,
      apiKey: activeProfile.apiKey,
      openaiApiMode: activeProvider === 'openai' ? activeProfile.openaiApiMode ?? 'chat_completions' : normalizedAi.openaiApiMode,
      profiles: nextProfiles,
    },
  };
};

export const switchAiProvider = (settings: SettingsData, provider: AIProvider): SettingsData => {
  const normalizedAi = normalizeAiSettings(settings.ai);
  const nextProfile = normalizeProfile(provider, normalizedAi.profiles?.[provider]);
  const nextProfiles: AIProviderProfiles = {
    ...normalizedAi.profiles,
    [provider]: nextProfile,
  };

  return {
    ...settings,
    ai: {
      ...normalizedAi,
      provider,
      activeProvider: provider,
      baseUrl: nextProfile.baseUrl,
      model: nextProfile.model,
      apiKey: nextProfile.apiKey,
      openaiApiMode: provider === 'openai' ? nextProfile.openaiApiMode ?? 'chat_completions' : normalizedAi.openaiApiMode,
      profiles: nextProfiles,
    },
  };
};
