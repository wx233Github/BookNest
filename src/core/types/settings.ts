export interface SettingsData {
  general: GeneralSettings;
  webdav: WebDAVSettings;
  ai: AISettings;
}

export interface AIProviderProfile {
  baseUrl: string;
  model: string;
  apiKey: string;
  openaiApiMode?: 'chat_completions' | 'responses';
}

export type AIProviderProfiles = Partial<Record<AIProvider, AIProviderProfile>>;

export interface WebDAVSettings {
  enabled: boolean;
  baseUrl: string;
  username: string;
  password: string;
  authType: 'basic' | 'bearer';
  snapshotRetention: number;
  autoPull: boolean;
  encryptionEnabled?: boolean;
  encryptionPassword?: string;
}

export interface AISettings {
  enabled: boolean;
  autoOrganizeNewBookmarks: boolean;
  enableInbox?: boolean;
  provider: AIProvider;
  activeProvider?: AIProvider;
  openaiApiMode?: 'chat_completions' | 'responses';
  baseUrl: string;
  model: string;
  apiKey: string;
  maxBookmarks: number;
  profiles?: AIProviderProfiles;
}

export type AIProvider = 
  | 'openai' 
  | 'deepseek'
  | 'dashscope'
  | 'moonshot'
  | 'zhipu'
  | 'azure' 
  | 'anthropic' 
  | 'gemini' 
  | 'ollama' 
  | 'siliconflow' 
  | 'openrouter';

export interface BackupConfig {
  retention: number;
  fullSyncInterval: number;
  backupOnSync: boolean;
}

export interface GeneralSettings {
  scheduledSyncEnabled: boolean;
  syncStrategy: 'merge' | 'pull_remote' | 'push_local';
  autoPushOnChange: boolean;
  syncIntervalMinutes: number;
  backupOnSync: boolean;
}
