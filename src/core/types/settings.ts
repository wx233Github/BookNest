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
  /** 本地书签变更后自动同步（与定时同步相互独立） */
  autoPushOnChange: boolean;
  /** 变更后延迟多少秒触发同步，默认 10 秒 */
  autoSyncDelaySeconds: number;
  /** 只提示不同步：自动触发器只检查差异并提示，不落盘 */
  notifyOnlyMode: boolean;
  syncIntervalMinutes: number;
  backupOnSync: boolean;
  /** 自动同步的 20% 安全保护：单次删除/新增超过 20% 时暂停（对齐 floccus） */
  syncSafetyEnabled: boolean;
  /** popup 主体布局：环盘(ring) 或 同步概览(queue)，默认 ring */
  popupLayout: 'ring' | 'queue';
}
