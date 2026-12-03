import type { LucideIcon } from 'lucide-react';
import {
  Bookmark,
  BrainCircuit,
  Cloud,
  CloudDownload,
  CloudUpload,
  Database,
  FolderTree,
  GitMerge,
  History,
  LayoutDashboard,
  Layers3,
  Plus,
  RefreshCw,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wifi,
  WandSparkles,
} from 'lucide-react';
import type { AIProvider } from '@/core/types/settings';
import type { DashboardData } from '@/lib/dashboard-types';
import { resolveRuntimeConfigSection } from '@/lib/runtime-config';

const baseBrand = {
  name: 'Shelvo',
  shortName: 'SH',
  tagline: '让书签整理与同步更简单',
  compactTagline: '让书签整理更简单',
} as const;

export const brand = resolveRuntimeConfigSection('brand', baseBrand);

const baseExtensionActionMessages = {
  savedSettings: '设置已保存',
  syncedToCloud: '已上传本地变更到云端',
  pulledFromCloud: '已从云端下载最新书签',
  createdBackup: '创建了新的备份快照',
  restoredBackup: '已恢复备份：{reason}',
  deletedBackup: '删除了一个备份快照',
  openedReview: '进入管理书签',
  startedFolderReview: '已启动按文件夹整理分析',
  startedGlobalDedupe: '已启动全局去重分析',
  generatedSuggestions: 'AI 建议生成完成，共生成 {count} 条建议',
  resetWorkflow: '已重置智能整理工作流',
  openedHistory: '打开了整理日志',
  duplicateCheck: '重复书签检查完成，发现 {count} 条重复项',
  brokenLinkCheck: '失效链接检查完成，发现 {count} 条异常链接',
  webdavTestFailed: 'WebDAV 连接测试失败：地址或用户名为空',
  webdavTestSucceeded: 'WebDAV 连接测试成功，延迟 {latency}ms',
  aiTestFailed: 'AI 连接测试失败：地址、密钥或模型缺失',
  aiTestSucceeded: 'AI 连接测试成功，模型：{model}',
  webdavResultFailed: '连接失败：请检查同步地址和用户名。',
  webdavResultSucceeded: '连接成功：WebDAV 服务可用（{latency}ms）。',
  aiResultFailed: '连接失败：请检查服务地址、访问密钥和模型名称。',
  aiResultSucceeded: '连接成功：当前模型 {model} 可用。',
} as const;

export const extensionActionMessages = resolveRuntimeConfigSection('extensionActionMessages', baseExtensionActionMessages);

// Helper function to format messages with placeholders
export const formatMessage = (template: string, params: Record<string, string | number>) => {
  return template.replace(/\{(\w+)\}/g, (match, key) => String(params[key] ?? match));
};

export const optionsNavItems = [
  { id: 'dashboard', label: '同步中心', icon: LayoutDashboard },
  { id: 'cloud', label: '云端同步设置', icon: Cloud },
  { id: 'ai', label: 'AI 设置', icon: BrainCircuit },
  { id: 'backup', label: '备份与恢复', icon: Database },
  { id: 'logs', label: '系统日志', icon: History },
] as const;

export type OptionsTabId = (typeof optionsNavItems)[number]['id'];

const baseOptionsTabMeta = {
  dashboard: {
    title: '同步中心',
    description: '查看同步总览与当前状态。',
  },
  cloud: {
    title: '云端同步设置',
    description: '配置 WebDAV 同步地址、凭据与自动策略。',
  },
  ai: {
    title: 'AI 设置',
    description: '管理模型提供商、密钥与生成上限。',
  },
  backup: {
    title: '备份与恢复',
    description: '云端快照与设置文件。',
  },
  logs: {
    title: '系统日志',
    description: '检索与筛选运行日志。',
  },
} as const;

export const optionsTabMeta = resolveRuntimeConfigSection('optionsTabMeta', baseOptionsTabMeta);

export const logLevelLabels: Record<'info' | 'warning' | 'error', string> = {
  info: '信息',
  warning: '警告',
  error: '错误',
};

export const syncStatusMeta: Record<DashboardData['compare']['status'], { label: string; color: string; dot: string; badge: string; note: string }> = {
  in_sync: {
    label: '已同步',
    color: 'text-success',
    dot: 'bg-success',
    badge: 'bg-success/12 text-success',
    note: '本地书签与云端完全同步，无需进一步操作。',
  },
  remote_ahead: {
    label: '云端较新',
    color: 'text-warning',
    dot: 'bg-warning',
    badge: 'bg-warning/16 text-warning',
    note: '云端存在更新，建议下载更新。',
  },
  local_ahead: {
    label: '待上传',
    color: 'text-primary',
    dot: 'bg-primary',
    badge: 'bg-primary/12 text-primary',
    note: '本地存在新变更，建议上传到云端。',
  },
  remote_missing: {
    label: '待初始化',
    color: 'text-muted-foreground',
    dot: 'bg-muted-foreground',
    badge: 'bg-muted text-muted-foreground',
    note: '尚未同步数据，请先上传或下载。',
  },
  not_configured: {
    label: '未配置',
    color: 'text-muted-foreground',
    dot: 'bg-muted-foreground',
    badge: 'bg-muted text-muted-foreground',
    note: '尚未配置云同步，请先填写 WebDAV 设置。',
  },
  remote_error: {
    label: '连接异常',
    color: 'text-destructive',
    dot: 'bg-destructive',
    badge: 'bg-destructive/12 text-destructive',
    note: '无法读取云端数据，请检查 WebDAV 连接、权限或远端文件状态。',
  },
  conflict: {
    label: '有冲突',
    color: 'text-warning',
    dot: 'bg-warning',
    badge: 'bg-warning/16 text-warning',
    note: '检测到差异，需要手动处理。',
  },
};

export const popupQuickActions: Array<{ label: string; icon: LucideIcon; action: 'syncPush' | 'syncPull' | 'refresh' | 'createBackup' }> = [
  { label: '上传', icon: CloudUpload, action: 'syncPush' },
  { label: '下载', icon: CloudDownload, action: 'syncPull' },
  { label: '检查同步', icon: RefreshCw, action: 'refresh' },
  { label: '备份', icon: ShieldCheck, action: 'createBackup' },
];

export const popupActivityBadges = {
  info: { label: '日志', variant: 'info' as const },
  warning: { label: '待审', variant: 'warning' as const },
  error: { label: '异常', variant: 'destructive' as const },
  secondaryInfo: { label: '已同步', variant: 'success' as const },
};

export const popupMenuItems = [
  {
    key: 'settings',
    title: '完整设置面板',
    description: '查看同步、AI、备份与日志',
  },
  {
    key: 'logs',
    title: '系统日志',
    description: '直接查看最近同步与分析记录',
  },
  {
    key: 'shortcuts',
    title: '当前快捷入口',
    description: '上传、下载、检查、备份',
  },
] as const;

export const optionsDashboardCardMeta = [
  { key: 'localBookmarks', label: '本地书签数', icon: Bookmark },
  { key: 'remoteBookmarks', label: '云端书签数', icon: Cloud },
  { key: 'syncStatus', label: '同步状态', icon: BrainCircuit },
  { key: 'lastSyncedAt', label: '上次同步', icon: RefreshCw, small: true },
] as const;

export const optionsDashboardMeta = {
  currentStatusTitle: '当前同步状态',
  refreshButtonLabel: '检查同步状态',
  syncMergeButtonLabel: '合并同步',
  syncPushButtonLabel: '上传到云端',
  syncPullButtonLabel: '下载到本地',
} as const;

export const optionsCloudFieldMeta = {
  sectionTitle: '云端同步设置',
  /** 卡片内分区小标题（页头已显示 tab 名，卡内不再重复） */
  connectionSectionTitle: '云端连接',
  automationSectionTitle: '自动同步',
  enableSync: {
    title: '启用云端同步',
    description: '关闭后仅保留本地整理与备份能力。',
  },
  webdavUrl: {
    label: '同步地址 (WebDAV)',
    description: '建议填写完整的 WebDAV 根目录地址。',
  },
  usernameLabel: '用户名',
  passwordLabel: '密码',
  tokenLabel: '访问令牌 (Token)',
  authLabel: '认证方式',
  authPlaceholder: '选择认证方式',
  autoPullLabel: '启动时同步',
  syncSafetyLabel: '同步安全保护',
  syncSafetyDescription: '自动同步时，若单次要删除或新增超过 20% 的书签，会暂停并等你手动确认，避免误删。',
  autoPullDescription: '浏览器启动后按当前同步策略执行一次同步。',
  autoPullPlaceholder: '请选择',
  scheduledSyncLabel: '基于时间的同步',
  scheduledSyncDescription: '开启后会按设定间隔定期运行同步。',
  syncStrategyLabel: '同步策略',
  syncStrategyPlaceholder: '选择同步策略',
  syncStrategyOptions: [
    { value: 'merge', label: '合并本地与云端更改（推荐）' },
    { value: 'pull_remote', label: '以云端为准，覆盖本地' },
    { value: 'push_local', label: '以本地为准，覆盖云端' },
  ],
  /** 依赖块的标题：两个子项只在「变更时同步」开启时生效 */
  dependentBlockLabel: '以下两项依赖「变更时同步」',
  autoPushOnChangeLabel: '变更时同步',
  autoPushOnChangeDescription: '本地书签变更后，自动按当前同步策略同步一次（与定时同步相互独立）',
  autoSyncDelayLabel: '变更同步延迟 (秒)',
  autoSyncDelayDescription: '书签变更后等待几秒再同步，避免连续编辑时反复触发。',
  notifyOnlyLabel: '只提示不同步',
  notifyOnlyDescription: '自动触发只检查差异并提示待同步项，不会自动改动本地或云端，需要你手动点同步。',
  syncIntervalLabel: '同步间隔 (分钟)',
  retentionLabel: '备份保留上限',
  testButtonLabel: '测试连接',
  authOptions: [
    { value: 'basic', label: '基础认证 (Basic)' },
    { value: 'bearer', label: '令牌认证 (Bearer)' },
  ],
  autoPullOptions: [
    { value: 'false', label: '关闭' },
    { value: 'true', label: '开启' },
  ],
} as const;

export const optionsAiFieldMeta = {
  sectionTitle: 'AI 设置',
  enableAiLabel: '启用 AI 智能功能',
  enableAiDescription: '开启后支持 AI 整理建议和智能分析',
  autoOrganizeNewBookmarksLabel: '自动整理新添加的书签',
  autoOrganizeNewBookmarksDescription: '新增网页书签时自动生成目录建议，并弹出确认窗口。导入书签时会自动暂停。',
  enableInboxLabel: '启用书签箱',
  enableInboxDescription: '手动显示书签箱入口，便于在非 Android 设备上测试或直接进入审批页。',
  providerLabel: '当前模型提供商',
  providerPlaceholder: '选择模型提供商',
  openaiApiModeLabel: 'OpenAI 接口模式',
  openaiApiModeDescription: '仅对 OpenAI provider 生效。兼容模式更稳，Responses 适合测试 OpenAI 新接口。',
  openaiApiModeOptions: [
    { value: 'chat_completions', label: 'Chat Completions（兼容模式）' },
    { value: 'responses', label: 'Responses（OpenAI 新接口）' },
  ],
  baseUrlLabel: '服务地址 (Base URL)',
  apiKeyLabel: '访问密钥 (API Key)',
  modelLabel: '模型名称 (Model)',
  maxBookmarksLabel: '单次整理上限',
  testButtonLabel: '测试 AI 连接',
  providerOptions: [
    { value: 'openai', label: 'OpenAI' },
    { value: 'deepseek', label: 'DeepSeek' },
    { value: 'dashscope', label: '阿里百炼 / DashScope' },
    { value: 'moonshot', label: 'Moonshot / Kimi' },
    { value: 'zhipu', label: '智谱 GLM' },
    { value: 'azure', label: 'Azure OpenAI（暂不支持）' },
    { value: 'anthropic', label: 'Anthropic Claude' },
    { value: 'gemini', label: 'Google Gemini' },
    { value: 'ollama', label: 'Ollama (本地)' },
    { value: 'siliconflow', label: 'SiliconFlow' },
    { value: 'openrouter', label: 'OpenRouter' },
  ],
} as const;

export const aiProviderMeta = {
  openai: {
    supported: true,
    baseUrlPlaceholder: 'https://api.openai.com/v1',
    baseUrlDescription: '可留空，默认使用 OpenAI 官方兼容接口地址。',
    apiKeyLabel: '访问密钥 (API Key)',
    apiKeyDescription: '必填。将通过 Bearer Token 发送。',
    modelPlaceholder: 'gpt-4.1-mini',
    modelDescription: '推荐先用 gpt-4.1-mini，兼顾速度、成本与效果。',
  },
  deepseek: {
    supported: true,
    baseUrlPlaceholder: 'https://api.deepseek.com/v1',
    baseUrlDescription: '可留空，默认使用 DeepSeek 官方 OpenAI 兼容接口。',
    apiKeyLabel: 'DeepSeek API Key',
    apiKeyDescription: '必填。将通过 Bearer Token 发送。',
    modelPlaceholder: 'deepseek-chat',
    modelDescription: '推荐先用 deepseek-chat；如需推理可改为 deepseek-reasoner。',
  },
  dashscope: {
    supported: true,
    baseUrlPlaceholder: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    baseUrlDescription: '可留空，默认使用阿里百炼中国区 OpenAI 兼容接口。',
    apiKeyLabel: 'DashScope API Key',
    apiKeyDescription: '必填。将通过 Bearer Token 发送。',
    modelPlaceholder: 'qwen-plus',
    modelDescription: '推荐先用 qwen-plus；若追求更低成本可改为 qwen-turbo。',
  },
  moonshot: {
    supported: true,
    baseUrlPlaceholder: 'https://api.moonshot.cn/v1',
    baseUrlDescription: '可留空，默认使用 Moonshot Kimi 的 OpenAI 兼容接口。',
    apiKeyLabel: 'Moonshot API Key',
    apiKeyDescription: '必填。将通过 Bearer Token 发送。',
    modelPlaceholder: 'kimi-k2.5',
    modelDescription: '推荐先用 kimi-k2.5；适合中文和通用对话场景。',
  },
  zhipu: {
    supported: true,
    baseUrlPlaceholder: 'https://open.bigmodel.cn/api/paas/v4',
    baseUrlDescription: '可留空，默认使用智谱 OpenAI 兼容迁移地址。',
    apiKeyLabel: '智谱 API Key',
    apiKeyDescription: '必填。将通过 Bearer Token 发送。',
    modelPlaceholder: 'glm-4.5',
    modelDescription: '推荐先用 glm-4.5；如需更省成本可按平台可用模型调整。',
  },
  azure: {
    supported: false,
    baseUrlPlaceholder: 'https://<resource>.openai.azure.com',
    baseUrlDescription: '当前版本暂不支持 Azure OpenAI；建议改用 OpenAI 兼容服务。',
    apiKeyLabel: 'Azure API Key',
    apiKeyDescription: '当前版本未实现 deployment 与 api-version 配置。',
    modelPlaceholder: 'deployment-name',
    modelDescription: '当前版本暂不支持 Azure OpenAI provider。',
  },
  anthropic: {
    supported: true,
    baseUrlPlaceholder: 'https://api.anthropic.com/v1',
    baseUrlDescription: '可留空，默认使用 Anthropic Messages API。',
    apiKeyLabel: 'Claude API Key',
    apiKeyDescription: '必填。将通过 x-api-key 请求头发送。',
    modelPlaceholder: 'claude-sonnet-4-6',
    modelDescription: '推荐先用 claude-sonnet-4-6，兼顾速度与质量。',
  },
  gemini: {
    supported: true,
    baseUrlPlaceholder: 'https://generativelanguage.googleapis.com/v1beta',
    baseUrlDescription: '可留空，默认使用 Gemini Developer API。',
    apiKeyLabel: 'Google AI API Key',
    apiKeyDescription: '必填。将通过 x-goog-api-key 请求头发送。',
    modelPlaceholder: 'gemini-2.5-flash',
    modelDescription: '推荐先用 gemini-2.5-flash。',
  },
  ollama: {
    supported: true,
    baseUrlPlaceholder: 'http://localhost:11434',
    baseUrlDescription: '可留空，默认连接本机 Ollama 服务。',
    apiKeyLabel: '访问密钥 (可留空)',
    apiKeyDescription: 'Ollama 默认不校验 API Key，可留空。',
    modelPlaceholder: 'qwen3:8b',
    modelDescription: '推荐先用 qwen3:8b 或你本机已安装的中文模型。',
  },
  siliconflow: {
    supported: true,
    baseUrlPlaceholder: 'https://api.siliconflow.com/v1',
    baseUrlDescription: '可留空，默认使用 SiliconFlow OpenAI 兼容接口。',
    apiKeyLabel: '访问密钥 (API Key)',
    apiKeyDescription: '必填。将通过 Bearer Token 发送。',
    modelPlaceholder: 'Qwen/Qwen3-8B',
    modelDescription: '推荐先用 Qwen/Qwen3-8B，或按平台可用模型调整。',
  },
  openrouter: {
    supported: true,
    baseUrlPlaceholder: 'https://openrouter.ai/api/v1',
    baseUrlDescription: '可留空，默认使用 OpenRouter OpenAI 兼容接口。',
    apiKeyLabel: 'OpenRouter API Key',
    apiKeyDescription: '必填。将通过 Bearer Token 发送。',
    modelPlaceholder: 'openai/gpt-4.1-mini',
    modelDescription: '推荐先用 openai/gpt-4.1-mini，或替换为你已开通的模型。',
  },
} as const;

export type OptionsFieldPath =
  | 'webdav.enabled'
  | 'webdav.baseUrl'
  | 'webdav.username'
  | 'webdav.password'
  | 'webdav.authType'
  | 'webdav.autoPull'
  | 'general.scheduledSyncEnabled'
  | 'general.syncStrategy'
  | 'general.syncIntervalMinutes'
  | 'general.autoPushOnChange'
  | 'general.autoSyncDelaySeconds'
  | 'general.notifyOnlyMode'
  | 'general.backupOnSync'
  | 'general.syncSafetyEnabled'
  | 'webdav.encryptionPassword'
  | 'webdav.snapshotRetention'
  | 'ai.enabled'
  | 'ai.autoOrganizeNewBookmarks'
  | 'ai.enableInbox'
  | 'ai.provider'
  | 'ai.openaiApiMode'
  | 'ai.baseUrl'
  | 'ai.apiKey'
  | 'ai.model'
  | 'ai.maxBookmarks';

export type OptionsFormFieldSchema =
  | {
      kind: 'switch';
      path: 'webdav.enabled' | 'webdav.autoPull' | 'ai.enabled' | 'ai.autoOrganizeNewBookmarks' | 'ai.enableInbox' | 'general.autoPushOnChange' | 'general.backupOnSync' | 'general.scheduledSyncEnabled' | 'general.syncSafetyEnabled'
      | 'general.notifyOnlyMode';
      title: string;
      description?: string;
      disabled?: boolean;
    }
  | {
      kind: 'input';
      path: Exclude<OptionsFieldPath, 'webdav.enabled' | 'webdav.authType' | 'webdav.autoPull' | 'ai.provider'>;
      label: string;
      description?: string;
      placeholder?: string;
      disabled?: boolean;
      inputType?: 'text' | 'password' | 'number';
      min?: number;
      max?: number;
    }
  | {
      kind: 'select';
      path: 'webdav.authType' | 'ai.provider' | 'ai.openaiApiMode' | 'general.syncStrategy';
      label: string;
      placeholder: string;
      options: ReadonlyArray<{ value: string; label: string; disabled?: boolean }>;
      disabled?: boolean;
    };

/**
 * 表单行所属的分区。页面按顺序把同一分区的行放进同一张卡：
 * 'dependent' 表示这一行依赖上一个开关，需要缩进并置灰呈现。
 */
export type OptionsFormSection =
  | 'connection'
  | 'automation'
  | 'dependent'
  | 'feature'
  | 'access'
  | 'tuning';

export type OptionsFormRowSchema =
  | {
      kind: 'field';
      section?: OptionsFormSection;
      field: OptionsFormFieldSchema;
    }
  | {
      kind: 'group';
      section?: OptionsFormSection;
      columns: 'grid-cols-2' | 'grid-cols-3';
      fields: ReadonlyArray<OptionsFormFieldSchema>;
    };

export const optionsCloudFormSchema: ReadonlyArray<OptionsFormRowSchema> = [
  // ---------- 连接 ----------
  {
    kind: 'field',
    section: 'connection',
    field: {
      kind: 'switch',
      path: 'webdav.enabled',
      title: optionsCloudFieldMeta.enableSync.title,
      description: optionsCloudFieldMeta.enableSync.description,
    },
  },
  {
    kind: 'field',
    section: 'connection',
    field: {
      kind: 'input',
      path: 'webdav.baseUrl',
      label: optionsCloudFieldMeta.webdavUrl.label,
      description: optionsCloudFieldMeta.webdavUrl.description,
      placeholder: 'https://dav.example.com/bookmarks/',
    },
  },
  // 用户名/密码各占整行：并排时只剩 130px，邮箱会被截成「424199603@q」，连不上时无法核对
  {
    kind: 'field',
    section: 'connection',
    field: {
      kind: 'input',
      path: 'webdav.username',
      label: optionsCloudFieldMeta.usernameLabel,
      placeholder: 'Bearer 认证下可留空',
    },
  },
  {
    kind: 'field',
    section: 'connection',
    field: {
      kind: 'input',
      path: 'webdav.password',
      label: optionsCloudFieldMeta.passwordLabel,
      inputType: 'password',
      placeholder: '输入密码或令牌',
    },
  },
  {
    kind: 'field',
    section: 'connection',
    field: {
      kind: 'select',
      path: 'webdav.authType',
      label: optionsCloudFieldMeta.authLabel,
      placeholder: optionsCloudFieldMeta.authPlaceholder,
      options: optionsCloudFieldMeta.authOptions,
    },
  },

  // ---------- 自动同步 ----------
  // 开关不再与输入框并排：两者垂直对齐规则不同，同一行会错开 30px
  {
    kind: 'field',
    section: 'automation',
    field: {
      kind: 'switch',
      path: 'general.scheduledSyncEnabled',
      title: optionsCloudFieldMeta.scheduledSyncLabel,
      description: optionsCloudFieldMeta.scheduledSyncDescription,
    },
  },
  {
    kind: 'field',
    section: 'automation',
    field: {
      kind: 'switch',
      path: 'webdav.autoPull',
      title: optionsCloudFieldMeta.autoPullLabel,
      description: optionsCloudFieldMeta.autoPullDescription,
    },
  },
  {
    kind: 'field',
    section: 'automation',
    field: {
      kind: 'switch',
      path: 'general.autoPushOnChange',
      title: optionsCloudFieldMeta.autoPushOnChangeLabel,
      description: optionsCloudFieldMeta.autoPushOnChangeDescription,
    },
  },

  // ---------- 依赖「变更时同步」的两项 ----------
  {
    kind: 'field',
    section: 'dependent',
    field: {
      kind: 'input',
      path: 'general.autoSyncDelaySeconds',
      label: optionsCloudFieldMeta.autoSyncDelayLabel,
      description: optionsCloudFieldMeta.autoSyncDelayDescription,
      placeholder: '10',
      inputType: 'number',
    },
  },
  {
    kind: 'field',
    section: 'dependent',
    field: {
      kind: 'switch',
      path: 'general.notifyOnlyMode',
      title: optionsCloudFieldMeta.notifyOnlyLabel,
      description: optionsCloudFieldMeta.notifyOnlyDescription,
    },
  },

  // ---------- 自动同步（续） ----------
  {
    kind: 'field',
    section: 'automation',
    field: {
      kind: 'select',
      path: 'general.syncStrategy',
      label: optionsCloudFieldMeta.syncStrategyLabel,
      placeholder: optionsCloudFieldMeta.syncStrategyPlaceholder,
      options: optionsCloudFieldMeta.syncStrategyOptions,
    },
  },
  {
    kind: 'group',
    section: 'automation',
    columns: 'grid-cols-2',
    fields: [
      {
        kind: 'input',
        path: 'general.syncIntervalMinutes',
        label: optionsCloudFieldMeta.syncIntervalLabel,
        inputType: 'number',
        min: 1,
        max: 1440,
      },
      {
        kind: 'input',
        path: 'webdav.snapshotRetention',
        label: optionsCloudFieldMeta.retentionLabel,
        inputType: 'number',
        min: 1,
        max: 100,
      },
    ],
  },
  {
    kind: 'field',
    section: 'automation',
    field: {
      kind: 'switch',
      path: 'general.syncSafetyEnabled',
      title: optionsCloudFieldMeta.syncSafetyLabel,
      description: optionsCloudFieldMeta.syncSafetyDescription,
    },
  },
];

export const optionsAiFormSchema: ReadonlyArray<OptionsFormRowSchema> = [
  {
    kind: 'field',
    section: 'feature',
    field: {
      kind: 'switch',
      path: 'ai.enabled',
      title: optionsAiFieldMeta.enableAiLabel,
      description: optionsAiFieldMeta.enableAiDescription,
    },
  },
  {
    kind: 'field',
    section: 'feature',
    field: {
      kind: 'switch',
      path: 'ai.autoOrganizeNewBookmarks',
      title: optionsAiFieldMeta.autoOrganizeNewBookmarksLabel,
      description: optionsAiFieldMeta.autoOrganizeNewBookmarksDescription,
    },
  },
  {
    kind: 'field',
    section: 'feature',
    field: {
      kind: 'switch',
      path: 'ai.enableInbox',
      title: optionsAiFieldMeta.enableInboxLabel,
      description: optionsAiFieldMeta.enableInboxDescription,
    },
  },
  {
    kind: 'field',
    section: 'access',
    field: {
      kind: 'select',
      path: 'ai.provider',
      label: optionsAiFieldMeta.providerLabel,
      placeholder: optionsAiFieldMeta.providerPlaceholder,
      // 暂不支持的 provider 直接禁选：选中后整块字段置灰、测试按钮不可点，存下去也用不了
      options: optionsAiFieldMeta.providerOptions.map((option) => ({
        ...option,
        disabled: !(aiProviderMeta[option.value as AIProvider]?.supported ?? false),
      })),
    },
  },
  // 地址与密钥单独占整行：并排两列会把 URL 截成半截（430px 下只剩 170px）
  {
    kind: 'field',
    section: 'access',
    field: { kind: 'input', path: 'ai.baseUrl', label: optionsAiFieldMeta.baseUrlLabel, placeholder: '留空则使用该 provider 默认地址' },
  },
  {
    kind: 'field',
    section: 'access',
    field: { kind: 'input', path: 'ai.apiKey', label: optionsAiFieldMeta.apiKeyLabel, inputType: 'password', placeholder: '输入 API Key' },
  },
  {
    kind: 'group',
    section: 'tuning',
    columns: 'grid-cols-2',
    fields: [
      { kind: 'input', path: 'ai.model', label: optionsAiFieldMeta.modelLabel, placeholder: '填写模型名称' },
      { kind: 'input', path: 'ai.maxBookmarks', label: optionsAiFieldMeta.maxBookmarksLabel, inputType: 'number', min: 10, max: 10000 },
    ],
  },
];

export const optionsBackupMeta = {
  sectionTitle: '备份与恢复',
  snapshotSectionTitle: '云端快照',
  createButtonLabel: '创建',
  latestTagLabel: '最新',
  itemCountTemplate: '{count}\u00a0项',
  itemCountPlaceholder: '—',
  sizeTemplate: '{size}\u00a0KB',
  /** 保留策略：条数来自设置的 snapshotRetention，时间来自上次同步成功的时刻 */
  policyTemplate: '自动保留最近 {count} 条 · 上次同步 {time}',
  policyNeverSyncedTemplate: '自动保留最近 {count} 条 · 尚未同步过',
  refreshButtonLabel: '刷新',
  refreshSuccessLabel: '已更新',
  retryLabel: '重试',
  loadFailedMessage: '云端备份列表加载失败，已保留上次结果。',
  idleHint: '点击「刷新」查看云端备份',
  cloudDisabledHint: '启用云同步后可创建快照。',
  loadingHint: '正在读取云端备份…',
  emptyHint: '暂无备份记录，点击上方「创建」按钮开始备份',
  restoreActionLabel: '恢复',
  deleteActionLabel: '删除',
  permanentActionLabel: '永久保留',
  permanentTagLabel: '永久',
  permanentReleaseLabel: '取消永久',
  restoringTemplate: '正在恢复 {processed} / {total}',
  backupOnSyncLabel: '同步时备份',
  backupOnSyncDescription: '每次同步前先创建一份。',
  backupOnSyncDisabledDescription: '需先启用云同步。',
  openCloudSettingsLabel: '前往开启',
} as const;

/** 本地配置备份（设置快照）分区的文案 */
export const optionsConfigBackupMeta = {
  sectionTitle: '本地备份（设置文件）',
  sectionHint: '含 WebDAV 密码与 AI Key，文件已加密但只为防误读。',
  scopeFieldLabel: '备份范围',
  exportButtonLabel: '导出到本地',
  importButtonLabel: '从本地导入',
  clearBookmarksButtonLabel: '清空书签',
  clearBookmarksConfirmTitle: '清空本地书签？',
  clearBookmarksConfirmDescription: '将删除本地全部书签与文件夹（保留书签栏、其他书签等根目录），此操作无法撤销，建议先导出备份。',
  clearBookmarksConfirmLabel: '确认清空',
  exportFileNamePrefix: 'shelvo-config-backup',
  importConfirmTitle: '从文件导入配置备份？',
  importConfirmDescription: '导入会用文件里的内容覆盖当前设置，包含的书签、日志与建议也会一并还原。',
  importSuccessTemplate: '已导入配置备份，含 {count} 个书签',
} as const;

export const optionsLogsMeta = {
  sectionTitle: '系统日志',
  clearButtonLabel: '清空日志',
  allLevelsLabel: '全部类型',
  levelPlaceholder: '类型',
  levelOptions: [
    { value: 'all', label: '全部类型' },
    { value: 'info', label: '信息' },
    { value: 'warning', label: '警告' },
    { value: 'error', label: '错误' },
  ] as const,
  chipLabels: { error: '错误', warning: '警告', all: '全部' } as const,
  searchPlaceholder: '搜索日志内容...',
  clearSearchLabel: '清除搜索',
  noResultsMessage: '未命中任何日志记录',
  noLogsMessage: '暂无运行日志',
  clearFilterLabel: '清除筛选',
  onlyErrorsLabel: '只看错误',
  /** 列表上方：默认显示全量概览，筛选后显示条件与命中条数 */
  totalCountTemplate: '共 {count} 条',
  filteredSummaryTemplate: '已筛选 · {count} 条',
  /** 按天分组的组头：「今天 · 12-04」「昨天 · 12-03」「12-02」，跨年写全年 */
  dayGroupTodayTemplate: '今天 · {date}',
  dayGroupYesterdayTemplate: '昨天 · {date}',
  groupErrorCountTemplate: '{count} 错误',
  groupWarningCountTemplate: '{count} 警告',
  /** 列表底部统计：保留期、上限与当前显示条数 */
  footerSummaryTemplate: '保留 {days} 天 · 上限 {count} 条 · 已显示 {shown} / {total} 条',
  /** 构建标记：用于确认页面运行的是哪一次构建 */
  buildStampTemplate: 'v{version} · {stamp}',
} as const;

export const optionsFeedbackText = {
  saveState: {
    saving: '保存中...',
    saved: '设置已保存',
    savedPartial: '设置已保存，但服务启动失败',
    error: '保存失败',
    dirty: '',
    /** 页头旁边的一行提示：有未保存的改动 */
    dirtyHint: '有未保存的修改',
    synced: '',
    aiReady: '',
  },
  testState: {
    checking: '连接检测中...',
    genericError: '连接失败：测试过程中出现异常。',
    stale: '配置已变更，请重新测试。',
  },
  syncCheck: {
    idle: '检查同步状态',
    checking: '正在检查同步状态…',
    success: '同步状态已刷新',
    errorLabel: '检查失败 · 点此重试',
    errorDetail: '检查同步状态失败，详细信息见系统日志。',
  },
} as const;

/** 全局 toast 文案：{filename} / {count} 由调用处填充 */
export const optionsToastText = {
  bookmarksCleared: '已清空本地书签',
  bookmarksClearFailed: '清空书签失败',
  syncPushFailed: '上传到云端失败',
  syncMergeFailed: '合并同步失败',
  syncPullFailed: '下载到本地失败',
  syncRefreshSuccess: '已刷新同步状态',
  syncRefreshFailed: '检查同步状态失败',
  restoreSuccess: '已恢复备份',
  deleteSuccess: '已删除备份',
  permanentFailed: '更新保留状态失败',
  createBackupSuccess: '已创建备份',
  createBackupFailed: '创建备份失败',
  configBackupFailed: '配置备份操作失败',
  configBackupExported: '已导出配置文件',
  configBackupImported: '已导入配置备份',
  configBackupImportFailed: '导入失败',
  clearLogsSuccess: '已清空日志',
  applySuggestionsSuccess: '已应用建议',
  applyTaskResultsSuccess: '已应用检查结果',
  /** 提示明细的共用模板：文件名、记录条数、建议条数 */
  filenameDetail: '{filename}',
  countDetail: '{count} 条记录',
  suggestionCountDetail: '{count} 条建议',
  retryLabel: '重试',
  dismissLabel: '关闭',
  seeLogsHint: '详细信息见系统日志。',
} as const;

/** 轻确认弹窗文案 */
export const optionsConfirmText = {
  cancel: '取消',
  pending: '处理中…',
  closeInbox: {
    title: '关闭书签箱？',
    description: '关闭后新增书签建议将无法通过书签箱审批；Android 无法使用 PC 端弹窗，请谨慎关闭。',
    confirm: '确认关闭',
  },
  restoreBackup: {
    title: '恢复备份？',
    description: '将用 {filename} 覆盖当前全部书签，无法撤销。',
    confirm: '确认恢复',
  },
  deleteBackup: {
    title: '删除备份？',
    description: '将删除 {filename}，云端文件一并移除，无法恢复。',
    confirm: '确认删除',
  },
  clearLogs: {
    title: '清空日志？',
    description: '将删除全部 {count} 条日志记录，无法恢复。',
    confirm: '确认清空',
  },
  syncPush: {
    title: '上传到云端？',
    description: '将用本地书签覆盖云端，云端现有的内容会被替换，无法撤销。',
    confirm: '确认上传',
  },
  syncPull: {
    title: '下载到本地？',
    description: '会按云端结构重建本地书签：本地现有书签（含文件夹）将被替换，本地独有的书签会丢失，无法撤销，建议先导出备份。',
    confirm: '确认下载',
  },
} as const;

export type OptionsActionSchema = {
  key:
    | 'refresh'
    | 'syncMerge'
    | 'syncPush'
    | 'syncPull'
    | 'testWebdav'
    | 'saveCloud'
    | 'testAi'
    | 'saveAi'
    | 'undoAi'
    | 'createBackup'
    | 'saveBackup'
    | 'clearTaskResults'
    | 'clearLogs';
  label: string;
  icon: LucideIcon;
  variant?: 'default' | 'secondary' | 'outline' | 'ghost' | 'destructive';
  size?: 'default' | 'sm' | 'lg' | 'icon';
  className?: string;
  title?: string;
  /** 禁用态的追加样式；不填用渲染器的默认灰底 */
  disabledClassName?: string;
  /** 禁用态提示文案；不填则沿用 title，避免替所有分区硬编码 WebDAV 文案 */
  disabledHint?: string;
};

export type OptionsSectionSchema = {
  tab: OptionsTabId;
  title: string;
  headerActions?: ReadonlyArray<OptionsActionSchema>;
  footerActions?: ReadonlyArray<OptionsActionSchema>;
};

export const optionsSectionSchemas: Record<OptionsTabId, OptionsSectionSchema> = {
  dashboard: {
    tab: 'dashboard',
    title: optionsDashboardMeta.currentStatusTitle,
    footerActions: [
      { key: 'refresh', label: optionsDashboardMeta.refreshButtonLabel, icon: RefreshCw, variant: 'outline', size: 'sm' },
      { key: 'syncPush', label: optionsDashboardMeta.syncPushButtonLabel, icon: CloudUpload, size: 'sm' },
      {
        key: 'syncPull',
        label: optionsDashboardMeta.syncPullButtonLabel,
        icon: CloudDownload,
        variant: 'secondary',
        size: 'sm',
        className: 'border-primary/30 bg-primary/10 text-primary hover:bg-primary/15',
      },
      { key: 'syncMerge', label: optionsDashboardMeta.syncMergeButtonLabel, icon: GitMerge, variant: 'secondary', size: 'sm', className: 'border-primary/30 bg-primary/10 text-primary hover:bg-primary/15' },
    ],
  },
  cloud: {
    tab: 'cloud',
    title: optionsCloudFieldMeta.sectionTitle,
    footerActions: [
      { key: 'testWebdav', label: optionsCloudFieldMeta.testButtonLabel, icon: Wifi, variant: 'outline', size: 'sm' },
    ],
  },
  ai: {
    tab: 'ai',
    title: optionsAiFieldMeta.sectionTitle,
    footerActions: [
      { key: 'testAi', label: optionsAiFieldMeta.testButtonLabel, icon: Wifi, variant: 'outline', size: 'sm' },
    ],
  },
  backup: {
    tab: 'backup',
    title: optionsBackupMeta.sectionTitle,
    headerActions: [{ key: 'createBackup', label: optionsBackupMeta.createButtonLabel, icon: Plus, size: 'sm' }],
  },
  logs: {
    tab: 'logs',
    title: optionsLogsMeta.sectionTitle,
    headerActions: [{ key: 'clearLogs', label: optionsLogsMeta.clearButtonLabel, icon: Trash2, variant: 'destructive', size: 'sm' }],
  },
};

const basePopupViewMeta = {
  localBookmarksLabel: '本地书签',
  // 本地卡：说明自上次同步以来的净变化，避免只显示「+132」让人误读成累计数
  localBookmarksHelper: '较上次同步 +{change}',
  remoteBookmarksLabel: '云端书签',
  // 云端卡：给时钟时间加上「同步于」前缀，避免裸时间无归属
  remoteBookmarksHelperPrefix: '同步于 ',
  recentActivityLimit: 3,
  quickActionsTitle: '快捷操作',
  reviewButtonLabel: '管理书签',
  recentActivityTitle: '最近活动',
  recentActivityActionLabel: '查看全部',
  recentActivityCollapseLabel: '收起',
} as const;

export const popupViewMeta = resolveRuntimeConfigSection('popupViewMeta', basePopupViewMeta);

export const reviewPreviewModeLabels: Record<DashboardData['reviewWorkflow']['stage'], string> = {
  idle: '尚未开始',
  folder_review: '范围整理',
  global_dedupe: '去重分析',
  suggestions_ready: '建议确认',
};

export const reviewPreviewStatusText = {
  pending: '等待启动工作流',
} as const;

export const reviewWorkflowSteps = [
  {
    key: 'folder_review',
    label: '按文件夹整理',
    doneText: '范围已确定',
    pendingText: '等待执行',
    summary: '圈定本轮整理范围，并识别需要优先处理的文件夹。',
    title: '第一步：锁定整理范围',
    description: '从特定文件夹开始，先建立稳定的整理边界。',
    helper: '适合先处理重点目录，避免一开始就全量扫描。',
    actionLabel: '开始文件夹整理',
    timelineIcon: FolderTree,
    cardIcon: Bookmark,
  },
  {
    key: 'global_dedupe',
    label: '全局去重分析',
    doneText: '去重分析已完成',
    pendingText: '等待执行',
    summary: '扫描重复书签、历史镜像和失效链接的潜在冲突。',
    title: '第二步：执行全局去重',
    description: '在确定范围后做全局交叉比对，排除重复与冲突。',
    helper: '建议在文件夹范围确认后执行，避免重复分析。',
    actionLabel: '开始全局去重',
    timelineIcon: ScanSearch,
    cardIcon: Layers3,
  },
  {
    key: 'suggestions_ready',
    label: '建议生成与确认',
    doneText: '建议已就绪',
    pendingText: '等待生成',
    summary: '输出命名、分组与删除建议，供你确认后批量执行。',
    title: '第三步：生成整理建议',
    description: '根据前两步结果生成命名、归类与清理建议。',
    helper: '建议完成前序步骤后生成，以获得更完整的建议集。',
    actionLabel: '生成建议',
    timelineIcon: WandSparkles,
    cardIcon: Sparkles,
  },
] as const;

export type ReviewStageKey = (typeof reviewWorkflowSteps)[number]['key'];

export const reviewStageCardMeta = {
  columnsClassName: 'grid gap-4 md:grid-cols-3',
  cardBaseClassName: 'rounded-xl border p-4 transition-colors',
  cardStateClassName: {
    done: 'border-success/30 bg-success/5',
    current: 'border-primary/30 bg-primary/5',
    upcoming: 'border-border bg-card',
  },
  iconWrapClassName: 'flex h-9 w-9 items-center justify-center rounded-lg bg-muted',
  iconStateClassName: {
    done: 'text-success',
    current: 'text-primary',
    upcoming: 'text-muted-foreground',
  },
  titleClassName: 'text-sm font-semibold text-card-foreground',
  descriptionClassName: 'mt-1 text-xs leading-relaxed text-muted-foreground',
  helperClassName: 'mt-3 rounded-lg bg-muted/70 px-3 py-2 text-xs text-muted-foreground',
  hintClassName: 'mt-3 text-[11px] font-medium text-muted-foreground',
  buttonClassName: 'mt-4 h-8 w-full rounded-md text-xs',
} as const;

export const reviewStageOrder: Record<DashboardData['reviewWorkflow']['stage'], number> = {
  idle: -1,
  folder_review: 0,
  global_dedupe: 1,
  suggestions_ready: 2,
};

export const reviewWorkflowSummaryMeta = {
  idle: {
    badge: '待开始',
    badgeVariant: 'default' as const,
    title: '尚未开始本轮整理',
    description: '从“按文件夹整理”开始，逐步推进去重分析与建议生成。',
  },
  folder_review: {
    badge: '分析中',
    badgeVariant: 'info' as const,
    title: '正在建立整理范围',
    description: '文件夹边界已锁定，下一步建议转入全局去重分析。',
  },
  global_dedupe: {
    badge: '处理中',
    badgeVariant: 'warning' as const,
    title: '全局去重分析已进入主阶段',
    description: '重复项与异常链接已开始汇总，可以准备生成建议。',
  },
  suggestions_ready: {
    badge: '已就绪',
    badgeVariant: 'success' as const,
    title: '建议已经生成，可以进入确认',
    description: '你可以查看整理日志，或重置工作流重新发起一次整理。',
  },
};

export const reviewLayoutMeta = {
  workspaceTagLabel: '工作区',
  organizerLabel: 'AI 整理器',
  workspaceTitle: '',
  workspaceDescription: '先圈定要处理的书签范围，再勾选要执行的任务。至少选择一个范围和一个任务后才能开始。',
  resetButtonLabel: '重新选择',
  generateButtonLabel: '开始整理',
  overviewTitle: '整理工作流总览',
  overviewDescription: '主区会随着当前阶段变化，逐步呈现范围、分析与建议确认状态。',
  currentStagePrefix: '当前阶段：',
  completedStagesLabel: '已完成阶段',
  actionHints: {
    done: '该阶段已完成，可直接进入下一阶段。',
    current: '当前阶段可立即执行，点击下方按钮开始。',
    upcoming: '需等待上一阶段完成后才会解锁。',
  },
  stageBadgeLabels: {
    done: '已完成',
    current: '进行中',
    upcoming: '待执行',
  },
  stageButtonTitles: {
    done: '该阶段已完成',
    upcoming: '请先完成上一阶段',
    currentPrefix: '执行',
  },
  previewTitle: 'AI 建议预览',
  previewBadge: {
    ready: '可确认',
    pending: '待生成',
    processing: '处理中',
  },
  previewFields: {
    mode: '建议模式',
    status: '产出状态',
    updatedAt: '最近更新时间',
    noUpdates: '暂无更新',
  },
  progressTitle: '当前进度',
  historyButtonLabel: '前往整理日志',
  notesTitle: '注意事项',
  notesBody: '当前工作流已接入真实阶段状态。建议按顺序推进，以保证去重分析和建议生成结果更稳定。',
  currentProgressText: '进行中...',
} as const;
