import type { AISettings, AIProvider } from '../types/settings';
import type { Bookmark } from '../types/bookmark';
import type { AutoOrganizeDecision, AutoOrganizeFolderOption } from '../types/auto-organize';
import type { BookmarkSuggestion } from '../types/suggestion';

export interface AIConnectionTestResult {
  ok: boolean;
  model: string;
  message: string;
}

type AIServiceConfig = Pick<
  AISettings,
  'provider' | 'baseUrl' | 'apiKey' | 'model' | 'openaiApiMode' | 'maxBookmarks'
> &
  Partial<Pick<AISettings, 'enabled' | 'activeProvider' | 'enableInbox' | 'profiles' | 'autoOrganizeNewBookmarks'>>;

const SUPPORTED_PROVIDERS: AIProvider[] = ['openai', 'deepseek', 'dashscope', 'moonshot', 'zhipu', 'anthropic', 'gemini', 'ollama', 'siliconflow', 'openrouter'];

type OpenAIChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
};

type OpenAIResponsesResponse = {
  output_text?: string;
  output?: Array<{
    content?: Array<{
      type?: string;
      text?: string;
    }>;
  }>;
};

type AnthropicMessageResponse = {
  content?: Array<{
    type?: string;
    text?: string;
  }>;
};

type GeminiGenerateContentResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
};

export class AIService {
  private config: AIServiceConfig;
  
  constructor(config: AIServiceConfig) {
    this.config = config;
  }
  
  private getBaseUrl(): string {
    const baseUrls: Record<AIProvider, string> = {
      openai: 'https://api.openai.com/v1',
      deepseek: 'https://api.deepseek.com/v1',
      dashscope: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      moonshot: 'https://api.moonshot.cn/v1',
      zhipu: 'https://open.bigmodel.cn/api/paas/v4',
      azure: this.config.baseUrl || 'https://{your-resource}.openai.azure.com',
      anthropic: 'https://api.anthropic.com/v1',
      gemini: 'https://generativelanguage.googleapis.com/v1beta',
      ollama: this.config.baseUrl || 'http://localhost:11434',
      siliconflow: 'https://api.siliconflow.com/v1',
      openrouter: 'https://openrouter.ai/api/v1'
    };
    
    return this.config.baseUrl || baseUrls[this.config.provider];
  }
  
  private getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    
    switch (this.config.provider) {
      case 'openai':
      case 'deepseek':
      case 'dashscope':
      case 'moonshot':
      case 'zhipu':
      case 'siliconflow':
      case 'openrouter':
        headers['Authorization'] = `Bearer ${this.config.apiKey}`;
        break;
      case 'azure':
        headers['Authorization'] = `Bearer ${this.config.apiKey}`;
        headers['api-key'] = this.config.apiKey;
        break;
      case 'anthropic':
        headers['x-api-key'] = this.config.apiKey;
        headers['anthropic-version'] = '2023-06-01';
        break;
      case 'gemini':
        headers['x-goog-api-key'] = this.config.apiKey;
        break;
      case 'ollama':
        break;
    }
    
    return headers;
  }

  private ensureProviderSupported() {
    if (!SUPPORTED_PROVIDERS.includes(this.config.provider)) {
      throw new Error(`${this.config.provider} provider 暂不支持，请改用其他 provider`);
    }
  }

  private isOpenAIResponsesMode() {
    return this.config.provider === 'openai' && this.config.openaiApiMode === 'responses';
  }

  private async createHttpError(response: Response): Promise<Error> {
    let detail = '';

    try {
      detail = (await response.text()).trim();
    } catch {
      detail = '';
    }

    const compactDetail = detail.replace(/\s+/g, ' ').slice(0, 240);
    return new Error(
      compactDetail
        ? `AI 请求失败：HTTP ${response.status} - ${compactDetail}`
        : `AI 请求失败：HTTP ${response.status}`
    );
  }

  private getGenerationEndpoint(): string {
    switch (this.config.provider) {
      case 'openai':
        return this.isOpenAIResponsesMode() ? `${this.getBaseUrl()}/responses` : `${this.getBaseUrl()}/chat/completions`;
      case 'anthropic':
        return `${this.getBaseUrl()}/messages`;
      case 'gemini':
        return `${this.getBaseUrl()}/models/${this.config.model}:generateContent`;
      case 'ollama':
        return `${this.getBaseUrl()}/v1/chat/completions`;
      case 'deepseek':
      case 'dashscope':
      case 'moonshot':
      case 'zhipu':
      case 'siliconflow':
      case 'openrouter':
        return `${this.getBaseUrl()}/chat/completions`;
      default:
        return `${this.getBaseUrl()}/chat/completions`;
    }
  }

  private buildAnalysisRequest(prompt: string): RequestInit {
    switch (this.config.provider) {
      case 'openai':
        if (this.isOpenAIResponsesMode()) {
          return {
            method: 'POST',
            headers: this.getHeaders(),
            body: JSON.stringify({
              model: this.config.model,
              instructions: '你是一个书签管理助手，分析用户书签并给出整理建议。',
              input: prompt,
              max_output_tokens: 4000,
              store: false,
            }),
          };
        }

        return {
          method: 'POST',
          headers: this.getHeaders(),
          body: JSON.stringify({
            model: this.config.model,
            messages: [
              { role: 'system', content: '你是一个书签管理助手，分析用户书签并给出整理建议。' },
              { role: 'user', content: prompt },
            ],
            temperature: 0.3,
            max_tokens: 4000,
          }),
        };
      case 'anthropic':
        return {
          method: 'POST',
          headers: this.getHeaders(),
          body: JSON.stringify({
            model: this.config.model,
            max_tokens: 4000,
            messages: [{ role: 'user', content: prompt }],
          }),
        };
      case 'gemini':
        return {
          method: 'POST',
          headers: this.getHeaders(),
          body: JSON.stringify({
            contents: [
              {
                parts: [{ text: prompt }],
              },
            ],
          }),
        };
      default:
        return {
          method: 'POST',
          headers: this.getHeaders(),
          body: JSON.stringify({
            model: this.config.model,
            messages: [
              { role: 'system', content: '你是一个书签管理助手，分析用户书签并给出整理建议。' },
              { role: 'user', content: prompt },
            ],
            temperature: 0.3,
            max_tokens: 4000,
          }),
        };
    }
  }

  private extractResponseText(data: unknown): string {
    switch (this.config.provider) {
      case 'openai':
        if (this.isOpenAIResponsesMode()) {
          const response = data as OpenAIResponsesResponse;
          if (typeof response.output_text === 'string' && response.output_text) {
            return response.output_text;
          }

          return response.output
            ?.flatMap((item) => item.content ?? [])
            ?.filter((part) => part.type === 'output_text')
            ?.map((part) => part.text ?? '')
            ?.join('') ?? '';
        }

        return (data as OpenAIChatCompletionResponse).choices?.[0]?.message?.content ?? '';
      case 'anthropic':
        return (data as AnthropicMessageResponse).content?.find((item) => item.type === 'text')?.text ?? '';
      case 'gemini':
        return (data as GeminiGenerateContentResponse).candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('') ?? '';
      default:
        return (data as OpenAIChatCompletionResponse).choices?.[0]?.message?.content ?? '';
    }
  }
  
  async testConnection(): Promise<AIConnectionTestResult> {
    try {
      this.ensureProviderSupported();

      const probeBookmark: Bookmark = {
        id: 'probe-bookmark',
        title: 'OpenAI API 文档',
        url: 'https://platform.openai.com/docs/api-reference',
        parentId: 'probe-root',
        parentPath: ['未分类'],
        createdAt: new Date().toISOString(),
        modifiedAt: new Date().toISOString(),
        platform: 'chrome',
      };

      const probeFolders: AutoOrganizeFolderOption[] = [
        { id: 'probe-docs', title: '开发文档', path: '开发/文档' },
        { id: 'probe-tools', title: 'AI 工具', path: '工具/AI' },
      ];

      const probeDecision = await this.suggestFolderForBookmark(
        probeBookmark,
        probeFolders,
        [{ title: 'OpenAI 平台文档', parentPath: '开发/文档' }]
      );

      if (probeDecision) {
        return {
          ok: true,
          model: this.config.model,
          message: `连接成功，当前模型：${this.config.model}`
        };
      }

      return {
        ok: false,
        model: this.config.model,
        message: '连接失败：模型已响应，但返回结果无法解析为书签整理建议'
      };
    } catch (error) {
      return {
        ok: false,
        model: this.config.model,
        message: `连接失败：${error instanceof Error ? error.message : '未知错误'}`
      };
    }
  }
  
  async analyzeBookmarks(bookmarks: Bookmark[], context = '', signal?: AbortSignal): Promise<BookmarkSuggestion[]> {
    const prompt = this.buildAnalysisPrompt(bookmarks, context);
    
    try {
      this.ensureProviderSupported();
      const timeoutController = new AbortController();
      const timeoutId = globalThis.setTimeout(() => timeoutController.abort(), 60000);
      const combinedController = new AbortController();
      const abort = () => combinedController.abort();
      signal?.addEventListener('abort', abort, { once: true });
      timeoutController.signal.addEventListener('abort', abort, { once: true });
      try {
        const response = await fetch(this.getGenerationEndpoint(), {
          ...this.buildAnalysisRequest(prompt),
          signal: combinedController.signal,
        });
        globalThis.clearTimeout(timeoutId);
        signal?.removeEventListener('abort', abort);
        timeoutController.signal.removeEventListener('abort', abort);
      
        if (!response.ok) {
          throw await this.createHttpError(response);
        }
        
        const data = await response.json();
        const content = this.extractResponseText(data);
        
        if (content) {
          return this.parseSuggestions(content);
        }
        
        return [];
      } finally {
        globalThis.clearTimeout(timeoutId);
        signal?.removeEventListener('abort', abort);
        timeoutController.signal.removeEventListener('abort', abort);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError' && !signal?.aborted) {
        throw new Error('AI 分析超时，请稍后重试或检查模型服务状态');
      }
      throw error;
    }
  }

  async suggestFolderForBookmark(
    bookmark: Bookmark,
    folders: AutoOrganizeFolderOption[],
    relatedBookmarks: Array<{ title: string; parentPath: string }> = [],
    signal?: AbortSignal
  ): Promise<AutoOrganizeDecision | null> {
    const prompt = `请根据以下新添加书签，推荐最合适的目标目录，并给出更清晰的建议标题。只返回 JSON 对象。

书签：
- 标题：${bookmark.title}
- 链接：${bookmark.url}

可选目录：
${folders.map((folder) => `- ${folder.id} | ${folder.path}`).join('\n')}

${relatedBookmarks.length > 0 ? `相似书签样本：\n${relatedBookmarks.map((item) => `- ${item.title} | ${item.parentPath}`).join('\n')}\n\n` : ''}

返回格式：
{
  "suggestedParentId": "目录ID",
  "suggestedParentPath": "目录路径",
  "suggestedTitle": "建议标题",
  "confidence": 0.92,
  "reasons": ["原因1", "原因2"]
}

要求：
- reasons 最多 2 条
- 每条原因用简短中文表达
- 不要使用模板化句式
- 不要重复书签标题或目录路径
- 只说明为什么这个目录合适，以及标题为何需要调整

只返回 JSON 对象，不要其他内容。`;

    const timeoutController = new AbortController();
    const timeoutId = globalThis.setTimeout(() => timeoutController.abort(), 30000);
    const combinedController = new AbortController();
    const abort = () => combinedController.abort();
    signal?.addEventListener('abort', abort, { once: true });
    timeoutController.signal.addEventListener('abort', abort, { once: true });

    try {
      this.ensureProviderSupported();
      const response = await fetch(this.getGenerationEndpoint(), {
        ...this.buildAnalysisRequest(prompt),
        signal: combinedController.signal,
      });

      if (!response.ok) {
        throw await this.createHttpError(response);
      }

      const data = await response.json();
      const content = this.extractResponseText(data);
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        return null;
      }

      const parsed = JSON.parse(jsonMatch[0]);
      if (!parsed?.suggestedParentId || !parsed?.suggestedParentPath) {
        return null;
      }

      return {
        suggestedParentId: String(parsed.suggestedParentId),
        suggestedParentPath: String(parsed.suggestedParentPath),
        suggestedTitle: String(parsed.suggestedTitle || bookmark.title),
        confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.5,
        reasons: Array.isArray(parsed.reasons) ? parsed.reasons.map((reason: unknown) => String(reason)).slice(0, 2) : [],
      };
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError' && !signal?.aborted) {
        throw new Error('自动整理分析超时，请稍后重试');
      }
      throw error;
    } finally {
      globalThis.clearTimeout(timeoutId);
      signal?.removeEventListener('abort', abort);
      timeoutController.signal.removeEventListener('abort', abort);
    }
  }
  
  private buildAnalysisPrompt(bookmarks: Bookmark[], context = ''): string {
    const extraContext = context.trim();
    
    return `请分析以下书签，给出整理建议。返回 JSON 数组格式的建议。

${extraContext ? `额外上下文：
${extraContext}

` : ''}书签列表：
${bookmarks.map(b => `- ID=${b.id} | 标题=${b.title} | 链接=${b.url}${b.parentPath?.length ? ` | 当前目录=${b.parentPath.join('/')}` : ''}`).join('\n')}

请返回以下格式的 JSON：
[
  {
    "type": "rename|move|delete|create_folder",
    "sourceId": "书签ID",
    "newName": "新名称(仅rename需要)",
    "newParentId": "新文件夹ID(仅move需要)",
    "draftParentId": "父文件夹ID(仅create_folder需要)",
    "draftFolderName": "拟创建文件夹名称(仅create_folder需要)",
    "draftFolderPath": "拟创建文件夹完整路径(仅create_folder需要)",
    "confidence": 0.95,
    "reason": "建议原因"
  }
]

要求：
- 只输出需要变化的书签；如果当前目录已经合理，不要输出 move
- 同一书签如果同时需要重命名和移动，可以返回两条建议：一条 rename，一条 move
- sourceId 必须原样使用上面书签列表里的 ID 字段，不要填写标题、链接或其他文本
- newParentId 必须从额外上下文里的可用目录中选择，填写对应的文件夹 ID，不要自己编造 ID
- rename 仅填写 newName，move 仅填写 newParentId
- 标题包含站点名、冗余描述或明显过长时，优先考虑给出 rename，保留作品编号、演员名和必要主题词，去掉站点尾巴等噪音
- “待整理”“待查看”“待”“临时”“归档”这类目录默认不是正常归类目标，不要把普通书签移动进去，除非书签本身当前就在这类待处理目录中等待后续归类
- create_folder 仅用于现有目录都不合适时
- create_folder 的 draftParentId 必须从可用目录里选
- create_folder 的 draftFolderPath 必须基于 draftParentId 对应路径继续向下补一层，不要虚构根路径

只返回 JSON 数组，不要其他内容。`;
  }
  
  private parseSuggestions(content: string): BookmarkSuggestion[] {
    try {
      const jsonMatch = content.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (!Array.isArray(parsed)) {
          return [];
        }

        return parsed
          .filter((item) => item && typeof item === 'object')
          .map((item, index): BookmarkSuggestion => {
            const type = item.type;
            const sourceId = String(item.sourceId ?? '').replace(/^ID\s*=\s*/i, '').trim();
            const newName = typeof item.newName === 'string' ? item.newName.trim() : undefined;
            const newParentId = typeof item.newParentId === 'string' ? item.newParentId.trim() : undefined;
            const draftParentId = typeof item.draftParentId === 'string' ? item.draftParentId.trim() : undefined;
            const draftFolderName = typeof item.draftFolderName === 'string' ? item.draftFolderName.trim() : undefined;
            const draftFolderPath = typeof item.draftFolderPath === 'string' ? item.draftFolderPath.trim() : undefined;
            const fallbackIdParts = [type, sourceId, newName, newParentId, draftFolderPath]
              .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
              .map((part) => part.trim());

            return {
              id: String(item.id ?? '').trim() || fallbackIdParts.join(':') || `ai-suggestion-${index}`,
              type,
              sourceId,
              newName,
              newParentId,
              draftParentId,
              draftFolderName,
              draftFolderPath,
              confidence: typeof item.confidence === 'number' ? item.confidence : 0,
              reason: typeof item.reason === 'string' ? item.reason.trim() : '',
            };
          })
          .filter((item) => {
            if (!item.sourceId || !item.reason) return false;
            if (item.type !== 'rename' && item.type !== 'move' && item.type !== 'delete' && item.type !== 'create_folder') return false;
            if (item.type === 'rename' && !item.newName) return false;
            if (item.type === 'move' && !item.newParentId) return false;
            if (item.type === 'create_folder' && (!item.draftParentId || !item.draftFolderName || !item.draftFolderPath)) return false;
            return true;
          });
      }
      return [];
    } catch (error) {
      console.warn('[AIService] 解析建议失败:', error);
      return [];
    }
  }
  
  static create(config: AIServiceConfig): AIService {
    return new AIService(config);
  }
}
