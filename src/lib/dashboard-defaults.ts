import { resolveRuntimeConfigSection } from '@/lib/runtime-config';
import type { DashboardData, SettingsData } from '@/lib/dashboard-types';

const emptyTaskResults = {
  brokenLinks: null,
  duplicateBookmarks: null,
} as const;

const baseDefaultSettings: SettingsData = {
  general: {
    scheduledSyncEnabled: false,
    syncStrategy: 'merge',
    autoPushOnChange: false,
    autoSyncDelaySeconds: 10,
    notifyOnlyMode: false,
    syncIntervalMinutes: 60,
    backupOnSync: false,
    syncSafetyEnabled: true,
    popupLayout: 'ring',
  },
  webdav: {
    enabled: false,
    baseUrl: '',
    username: '',
    password: '',
    authType: 'basic',
    snapshotRetention: 10,
    autoPull: false,
    encryptionEnabled: false,
    encryptionPassword: '',
  },
  ai: {
    enabled: false,
    autoOrganizeNewBookmarks: false,
    provider: 'openai',
    activeProvider: 'openai',
    openaiApiMode: 'chat_completions',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4.1-mini',
    apiKey: '',
    maxBookmarks: 50,
    profiles: {
      openai: {
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-4.1-mini',
        apiKey: '',
        openaiApiMode: 'chat_completions',
      },
    },
  },
};

export const defaultSettings: SettingsData = resolveRuntimeConfigSection('defaultSettings', baseDefaultSettings);

const baseMockScenario = {
  bookmarkCount: 1247,
  dailyChange: 12,
  changePeriod: '今天',
  backupCounts: [1247, 1242, 1238],
  suggestionCount: 9,
  generatedSuggestionCount: 12,
  processedSuggestionCount: 8,
  initialDuplicateCount: 5,
  duplicateCount: 3,
  staleLinkCount: 2,
  webdavLatencyMs: 124,
} as const;

export const mockScenario = resolveRuntimeConfigSection('mockScenario', baseMockScenario);

const createIsoHelpers = (baseTime: Date) => {
  const minutesAgo = (minutes: number) => new Date(baseTime.getTime() - minutes * 60_000).toISOString();
  return { minutesAgo };
};

export const createEmptyReviewWorkflow = (): DashboardData['reviewWorkflow'] => ({
  stage: 'idle',
  stages: {
    folder_review: null,
    global_dedupe: null,
    suggestions_ready: null,
  },
});

export const createMockDashboardData = (baseTime = new Date()): DashboardData => {
  const { minutesAgo } = createIsoHelpers(baseTime);

  return {
    snapshot: { counts: { bookmarks: mockScenario.bookmarkCount } },
    localChange: { change: mockScenario.dailyChange, period: mockScenario.changePeriod },
    compare: {
      status: 'in_sync',
      remoteManifest: { bookmarkCount: mockScenario.bookmarkCount },
      differences: [],
    },
    syncState: { lastSyncedAt: minutesAgo(35) },
    logs: [],
    reviewWorkflow: createEmptyReviewWorkflow(),
    suggestions: [],
    taskResults: emptyTaskResults,
    settings: defaultSettings,
  };
};
