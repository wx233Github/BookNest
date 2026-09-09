# Shelvo 运行时配置

本文档说明如何在**不重新构建**的情况下，通过 JavaScript 注入自定义配置。

## 快速开始

在扩展加载之前，通过页面脚本注入配置：

```html
<script>
  window.__BOOKMARK_ASSISTANT_CONFIG__ = {
    brand: {
      name: 'My Bookmark Tool',
      tagline: '个人定制版'
    }
  };
</script>
```

## 可配置项

### 1. brand - 品牌信息

控制扩展的显示名称和标语。

```typescript
window.__BOOKMARK_ASSISTANT_CONFIG__ = {
  brand: {
    name: 'Shelvo',                  // 主名称（显示在标题栏）
    shortName: 'SH',                 // 缩写（小空间使用）
    tagline: '让书签整理与同步更简单', // 副标题
    compactTagline: '让书签整理更简单' // 紧凑副标题（小空间使用）
  }
};
```

### 2. popupViewMeta - Popup 界面文本

自定义 Popup 快捷面板的所有文本内容。

```typescript
window.__BOOKMARK_ASSISTANT_CONFIG__ = {
  popupViewMeta: {
    localBookmarksLabel: '本地书签',
    localBookmarksHelper: '+12 今天',
    remoteBookmarksLabel: '云端书签',
    remoteBookmarksHelperPrefix: '同步于 ',
    quickActionsTitle: '快捷操作',
    recommendationTitle: '推荐操作',
    reviewButtonLabel: '开始智能整理',
    duplicateButtonLabel: '检测重复书签',
    brokenLinkButtonLabel: '检查失效链接',
    recentActivityTitle: '最近活动',
    moreOptionsTitle: '更多选项',
    moreOptionsDescription: '选择下一步要进入的界面或动作。',
    stayButtonLabel: '先留在这里'
  }
};
```

### 3. optionsTabMeta - 设置页面标签

自定义设置页面各分区的标题和描述。

```typescript
window.__BOOKMARK_ASSISTANT_CONFIG__ = {
  optionsTabMeta: {
    dashboard: {
      title: '同步中心',
      description: '查看同步总览与当前状态。'
    },
    cloud: {
      title: '云端同步设置',
      description: '配置 WebDAV 同步地址、凭据与自动策略。'
    },
    ai: {
      title: 'AI 设置',
      description: '管理模型提供商、密钥与生成上限。'
    },
    backup: {
      title: '备份与恢复',
      description: '管理备份快照并执行恢复操作。'
    },
    logs: {
      title: '系统日志',
      description: '检索与筛选运行日志。'
    }
  }
};
```

### 4. defaultSettings - 默认设置

覆盖默认的设置项初始值。

```typescript
window.__BOOKMARK_ASSISTANT_CONFIG__ = {
  defaultSettings: {
    general: {
      autoPushOnChange: false,
      syncIntervalMinutes: 60
    },
    webdav: {
      enabled: false,
      baseUrl: 'https://your-server.com/webdav',
      username: '',
      password: '',
      authType: 'basic',
      snapshotRetention: 10,
      autoPull: false
    },
    ai: {
      provider: 'Azure OpenAI',
      baseUrl: 'https://your-ai-service.com/openai',
      model: 'gpt-4.1-mini',
      apiKey: '',
      maxBookmarks: 10000
    }
  }
};
```

### 5. mockScenario - Mock 数据

开发测试时覆盖模拟数据的数值。

```typescript
window.__BOOKMARK_ASSISTANT_CONFIG__ = {
  mockScenario: {
    bookmarkCount: 5000,
    backupCounts: [5000, 4990, 4980],
    suggestionCount: 15,
    generatedSuggestionCount: 20,
    processedSuggestionCount: 12,
    initialDuplicateCount: 8,
    duplicateCount: 5,
    staleLinkCount: 3,
    webdavLatencyMs: 80
  }
};
```

### 6. extensionActionMessages - 操作反馈消息

自定义所有操作反馈消息，支持动态参数替换。

```typescript
window.__BOOKMARK_ASSISTANT_CONFIG__ = {
  extensionActionMessages: {
    savedSettings: '设置已保存',
    syncedToCloud: '已上传本地变更到云端',
    pulledFromCloud: '已从云端下载最新书签',
    createdBackup: '创建了新的备份快照',
    restoredBackup: '已恢复备份：{reason}',  // 支持 {reason} 占位符
    deletedBackup: '删除了一个备份快照',
    openedReview: '进入智能整理工作台',
    startedFolderReview: '已启动按文件夹整理分析',
    startedGlobalDedupe: '已启动全局去重分析',
    generatedSuggestions: 'AI 建议生成完成，共生成 {count} 条建议',  // 支持 {count} 占位符
    resetWorkflow: '已重置智能整理工作流',
    openedHistory: '打开了历史报告列表',
    duplicateCheck: '重复书签检查完成，发现 {count} 条重复项',
    brokenLinkCheck: '失效链接检查完成，发现 {count} 条异常链接',
    webdavTestFailed: 'WebDAV 连接测试失败：地址或用户名为空',
    webdavTestSucceeded: 'WebDAV 连接测试成功，延迟 {latency}ms',
    aiTestFailed: 'AI 连接测试失败：地址、密钥或模型缺失',
    aiTestSucceeded: 'AI 连接测试成功，模型：{model}',
    webdavResultFailed: '连接失败：请检查同步地址和用户名。',
    webdavResultSucceeded: '连接成功：WebDAV 服务可用（{latency}ms）。',
    aiResultFailed: '连接失败：请检查服务地址、访问密钥和模型名称。',
    aiResultSucceeded: '连接成功：当前模型 {model} 可用。'
  }
};
```

**占位符说明：**
- `{reason}` - 恢复备份的原因
- `{count}` - 数量（建议数、重复项数等）
- `{latency}` - 延迟毫秒数
- `{model}` - AI 模型名称

## 配置合并规则

配置采用**深度合并**策略：

```typescript
// 基础配置
const base = { a: 1, b: { c: 2, d: 3 } };

// 运行时注入
const override = { b: { c: 99 } };

// 最终结果
{ a: 1, b: { c: 99, d: 3 } }  // d 保留，c 被覆盖
```

- 对象类型：**递归合并**，未覆盖的字段保留默认值
- 数组类型：**完全替换**，不合并数组元素
- 基本类型：**直接覆盖**

## 完整示例

创建一个 HTML 文件注入完整配置：

```html
<!DOCTYPE html>
<html>
<head>
  <title>Shelvo Custom</title>
  <script>
    window.__BOOKMARK_ASSISTANT_CONFIG__ = {
      brand: {
        name: '我的书签助手',
        tagline: '个人知识管理工具'
      },
      popupViewMeta: {
        localBookmarksLabel: '我的书签',
        remoteBookmarksLabel: '云端备份',
        reviewButtonLabel: '开始整理',
        recentActivityTitle: '最近操作'
      },
      optionsTabMeta: {
        dashboard: {
          title: '数据总览',
          description: '查看本地与云端数据状态。'
        },
        ai: {
          title: '智能分析',
          description: '配置 AI 服务参数。'
        }
      },
      defaultSettings: {
        webdav: {
          baseUrl: 'https://nas.home.local/webdav'
        }
      },
      extensionActionMessages: {
        savedSettings: '配置已保存',
        syncedToCloud: '数据已同步到云端'
      }
    };
  </script>
</head>
<body>
  <!-- 扩展内容将在此处加载 -->
</body>
</html>
```

## 注意事项

1. **注入时机**：必须在扩展脚本执行之前注入配置，建议放在 `<head>` 最顶部
2. **类型安全**：配置值类型必须与默认值一致，错误的类型可能导致运行时错误
3. **权限要求**：修改后的配置不会影响扩展权限，某些功能仍需要 manifest 中声明的权限
4. **持久化**：运行时配置只在当前页面会话有效，刷新后需要重新注入

## 调试技巧

在浏览器控制台检查当前配置：

```javascript
// 查看已应用的配置
console.log(window.__BOOKMARK_ASSISTANT_CONFIG__);

// 查看合并后的品牌配置
console.log(brand);
```

## 扩展开发

如需在代码中使用运行时配置：

```typescript
import { brand, popupViewMeta, optionsTabMeta } from '@/lib/app-config';

// 使用配置值
const appName = brand.name;
const popupTitle = popupViewMeta.reviewButtonLabel;
```

所有通过 `resolveRuntimeConfigSection()` 导出的配置都自动支持运行时覆盖。
