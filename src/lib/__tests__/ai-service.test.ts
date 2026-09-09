import test from 'node:test';
import assert from 'node:assert/strict';

import { AIService } from '../../core/ai/service';
import type { Bookmark } from '../../core/types/bookmark';
import type { BookmarkSuggestion } from '../../core/types/suggestion';

const originalFetch = globalThis.fetch;

const sampleBookmark: Bookmark = {
  id: 'bookmark-1',
  title: 'OpenAI Docs',
  url: 'https://platform.openai.com/docs',
  parentId: 'root',
  parentPath: ['开发'],
  createdAt: '2026-04-11T00:00:00.000Z',
  modifiedAt: '2026-04-11T00:00:00.000Z',
  platform: 'chrome',
};

const invokeExtractResponseText = (service: AIService, payload: unknown): string => {
  const method = Reflect.get(service, 'extractResponseText');
  assert.equal(typeof method, 'function');
  return (method as (this: AIService, data: unknown) => string).call(service, payload);
};

const invokeParseSuggestions = (service: AIService, payload: string) => {
  const method = Reflect.get(service, 'parseSuggestions');
  assert.equal(typeof method, 'function');
  return (method as (this: AIService, data: string) => BookmarkSuggestion[]).call(service, payload);
};

const createOpenAIService = (overrides: Partial<ConstructorParameters<typeof AIService>[0]> = {}) =>
  AIService.create({
    provider: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: 'k',
    model: 'gpt-4.1-mini',
    openaiApiMode: 'responses',
    maxBookmarks: 20,
    ...overrides,
  });

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('AIService 在 openai responses 模式下优先读取 output_text', () => {
  const service = AIService.create({
    provider: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: 'k',
    model: 'gpt-4.1-mini',
    openaiApiMode: 'responses',
    maxBookmarks: 20,
  });

  const content = invokeExtractResponseText(service, {
    output_text: 'hello from responses',
  });

  assert.equal(content, 'hello from responses');
});

test('AIService 在 openai responses 模式下会拼接 output_text 分片', () => {
  const service = AIService.create({
    provider: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: 'k',
    model: 'gpt-4.1-mini',
    openaiApiMode: 'responses',
    maxBookmarks: 20,
  });

  const content = invokeExtractResponseText(service, {
    output: [
      {
        content: [
          { type: 'output_text', text: 'hello ' },
          { type: 'ignored', text: 'skip' },
        ],
      },
      {
        content: [{ type: 'output_text', text: 'world' }],
      },
    ],
  });

  assert.equal(content, 'hello world');
});

test('AIService 会解析 anthropic text content', () => {
  const service = AIService.create({
    provider: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    apiKey: 'k',
    model: 'claude-3-5-sonnet',
    maxBookmarks: 20,
  });

  const content = invokeExtractResponseText(service, {
    content: [
      { type: 'tool_use', text: 'ignored' },
      { type: 'text', text: 'anthropic text' },
    ],
  });

  assert.equal(content, 'anthropic text');
});

test('AIService 会解析 gemini parts 文本', () => {
  const service = AIService.create({
    provider: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    apiKey: 'k',
    model: 'gemini-1.5-flash',
    maxBookmarks: 20,
  });

  const content = invokeExtractResponseText(service, {
    candidates: [
      {
        content: {
          parts: [{ text: 'gemini ' }, { text: 'text' }],
        },
      },
    ],
  });

  assert.equal(content, 'gemini text');
});

test('AIService 默认兼容 chat completions 结构', () => {
  const service = AIService.create({
    provider: 'deepseek',
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: 'k',
    model: 'deepseek-chat',
    maxBookmarks: 20,
  });

  const content = invokeExtractResponseText(service, {
    choices: [{ message: { content: 'chat completion text' } }],
  });

  assert.equal(content, 'chat completion text');
});

test('AIService analyzeBookmarks 遇到 HTTP 错误时会带上响应详情', async () => {
  globalThis.fetch = async () =>
    new Response(' upstream failed ', {
      status: 502,
      statusText: 'Bad Gateway',
    });

  const service = createOpenAIService();

  await assert.rejects(
    () => service.analyzeBookmarks([sampleBookmark]),
    /AI 请求失败：HTTP 502 - upstream failed/
  );
});

test('AIService analyzeBookmarks 内部超时会转成友好错误', async () => {
  globalThis.fetch = async () => {
    throw new DOMException('timeout', 'AbortError');
  };

  const service = createOpenAIService();

  await assert.rejects(
    () => service.analyzeBookmarks([sampleBookmark]),
    /AI 分析超时，请稍后重试或检查模型服务状态/
  );
});

test('AIService analyzeBookmarks 外部取消时保留 AbortError', async () => {
  const controller = new AbortController();
  globalThis.fetch = async (_input, init) => {
    assert.equal(init?.signal?.aborted, false);
    controller.abort();
    throw new DOMException('stop', 'AbortError');
  };

  const service = createOpenAIService();

  await assert.rejects(
    () => service.analyzeBookmarks([sampleBookmark], '', controller.signal),
    (error: unknown) => error instanceof DOMException && error.name === 'AbortError'
  );
});

test('AIService analyzeBookmarks 会把书签当前目录写进提示词，便于生成移动建议', async () => {
  let requestBody = '';
  globalThis.fetch = async (_input, init) => {
    requestBody = String(init?.body ?? '');
    return Response.json({ output_text: '[]' });
  };

  const service = createOpenAIService();

  await service.analyzeBookmarks([sampleBookmark]);

  assert.match(requestBody, /当前目录=开发/);
});

test('AIService analyzeBookmarks 会把书签 ID 写进提示词并约束 sourceId 使用该 ID', async () => {
  let requestBody = '';
  globalThis.fetch = async (_input, init) => {
    requestBody = String(init?.body ?? '');
    return Response.json({ output_text: '[]' });
  };

  const service = createOpenAIService();

  await service.analyzeBookmarks([sampleBookmark]);

  assert.match(requestBody, /ID=bookmark-1/);
  assert.match(requestBody, /sourceId 必须原样使用上面书签列表里的 ID 字段/);
});

test('AIService analyzeBookmarks 会把只输出变化和避免无效移动写进提示词', async () => {
  let requestBody = '';
  globalThis.fetch = async (_input, init) => {
    requestBody = String(init?.body ?? '');
    return Response.json({ output_text: '[]' });
  };

  const service = createOpenAIService();

  await service.analyzeBookmarks([sampleBookmark]);

  assert.match(requestBody, /只输出需要变化的书签/);
  assert.match(requestBody, /如果当前目录已经合理，不要输出 move/);
  assert.match(requestBody, /“待整理”“待查看”“待”“临时”“归档”这类目录默认不是正常归类目标/);
  assert.match(requestBody, /同一书签如果同时需要重命名和移动，可以返回两条建议/);
  assert.match(requestBody, /标题包含站点名、冗余描述或明显过长时，优先考虑给出 rename/);
  assert.match(requestBody, /“待整理”“待查看”“待”“临时”“归档”这类目录默认不是正常归类目标/);
});

test('AIService parseSuggestions 在模型未返回 id 时会补出稳定 id', () => {
  const service = createOpenAIService();

  const suggestions = invokeParseSuggestions(
    service,
    JSON.stringify([
      {
        type: 'rename',
        sourceId: 'bookmark-1',
        newName: 'OpenAI Docs API',
        confidence: 0.91,
        reason: '标题更清晰',
      },
    ])
  );

  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0]?.id, 'rename:bookmark-1:OpenAI Docs API');
  assert.equal(suggestions[0]?.sourceId, 'bookmark-1');
});

test('AIService parseSuggestions 能解析 create_folder 草案并保留 parent/name/path', () => {
  const service = createOpenAIService();

  const suggestions = invokeParseSuggestions(
    service,
    JSON.stringify([
      {
        type: 'create_folder',
        sourceId: 'bookmark-1',
        draftParentId: 'toolbar_____',
        draftFolderName: '待整理',
        draftFolderPath: '书签栏/待整理',
        confidence: 0.82,
        reason: '现有目录都不合适，建议补一个待整理目录。',
      },
    ])
  );

  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0]?.type, 'create_folder');
  assert.equal((suggestions[0] as BookmarkSuggestion & { draftParentId?: string }).draftParentId, 'toolbar_____');
  assert.equal((suggestions[0] as BookmarkSuggestion & { draftFolderName?: string }).draftFolderName, '待整理');
  assert.equal((suggestions[0] as BookmarkSuggestion & { draftFolderPath?: string }).draftFolderPath, '书签栏/待整理');
});

test('AIService suggestFolderForBookmark 超时时返回友好错误', async () => {
  globalThis.fetch = async () => {
    throw new DOMException('timeout', 'AbortError');
  };

  const service = createOpenAIService();

  await assert.rejects(
    () =>
      service.suggestFolderForBookmark(sampleBookmark, [
        { id: 'folder-1', title: '开发文档', path: '开发/文档' },
      ]),
    /自动整理分析超时，请稍后重试/
  );
});
