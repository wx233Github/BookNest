import test from 'node:test';
import assert from 'node:assert/strict';

import { AIService } from '../../core/ai/service';
import type { Bookmark } from '../../core/types/bookmark';
import { generateAutoOrganizeSuggestion, getAutoOrganizeFolderOptions } from '../../core/services/auto-organize-service';
import type { AutoOrganizeSuggestion } from '../../core/types/auto-organize';
import type { BookmarkAdapter } from '../../core/adapters/bookmark';
import type { StorageAdapter } from '../../core/adapters/storage';
import { defaultSettings } from '../dashboard-defaults';
import type { BookmarkNode } from '../../core/types/bookmark';

type BookmarkTreeNode = BookmarkNode & { parentId?: string | null; children?: BookmarkTreeNode[] };

const createBookmarkAdapter = (tree: BookmarkTreeNode[]): BookmarkAdapter => ({
  getTree: async () => tree,
  getBookmarks: async () => [],
  createBookmark: async () => ({ id: 'created', title: 'Created' }),
  updateBookmark: async () => ({ id: 'updated', title: 'Updated' }),
  deleteBookmark: async () => {},
  moveBookmark: async () => ({ id: 'moved', title: 'Moved' }),
  searchBookmarks: async () => [],
});

const createStorageAdapter = (queue: AutoOrganizeSuggestion[]): StorageAdapter => ({
  getSettings: async () => defaultSettings,
  getDeviceId: async () => 'device-1',
  setSettings: async () => {},
  getBackupConfig: async () => ({
    retention: 10,
    fullSyncInterval: 24,
    backupOnSync: false,
  }),
  setBackupConfig: async () => {},
  getLastSyncTime: async () => null,
  setLastSyncTime: async () => {},
  getLastBackupTime: async () => null,
  setLastBackupTime: async () => {},
  getLocalBookmarks: async () => null,
  setLocalBookmarks: async () => {},
  getLogs: async () => [],
  setLogs: async () => {},
  clearLogs: async () => {},
  getSuggestions: async () => [],
  setSuggestions: async () => {},
  clearSuggestions: async () => {},
  getAutoOrganizeSuggestions: async () => queue,
  setAutoOrganizeSuggestions: async (suggestions) => {
    queue.splice(0, queue.length, ...suggestions);
  },
  getAutoOrganizeRecentFolder: async () => null,
  setAutoOrganizeRecentFolder: async () => {},
  getTaskResults: async () => ({ brokenLinks: null, duplicateBookmarks: null }),
  setTaskResults: async () => {},
  clearTaskResults: async () => {},
  clear: async () => {},
});

const createDelayedBookmarkAdapter = (trees: BookmarkTreeNode[][]): BookmarkAdapter => {
  let callCount = 0;
  return {
    getTree: async () => {
      const tree = trees[callCount] ?? trees[trees.length - 1];
      callCount++;
      return tree;
    },
    getBookmarks: async () => [],
    createBookmark: async () => ({ id: 'created', title: 'Created' }),
    updateBookmark: async () => ({ id: 'updated', title: 'Updated' }),
    deleteBookmark: async () => {},
    moveBookmark: async () => ({ id: 'moved', title: 'Moved' }),
    searchBookmarks: async () => [],
  };
};

test('getAutoOrganizeFolderOptions 会递归提取目录并规范根级标题', async () => {
  const bookmarkAdapter = createBookmarkAdapter([
    {
      id: 'toolbar-root',
      title: '',
      children: [
        {
          id: 'dev',
          title: '开发',
          children: [{ id: 'docs', title: '文档', children: [] }],
        },
      ],
    },
  ]);

  const result = await getAutoOrganizeFolderOptions(bookmarkAdapter);

  assert.deepEqual(result, [
    { id: 'toolbar-root', title: '根目录', path: '根目录' },
    { id: 'dev', title: '开发', path: '根目录/开发' },
    { id: 'docs', title: '文档', path: '根目录/开发/文档' },
  ]);
});

test('generateAutoOrganizeSuggestion 失败时会回退 fallback 并写入队列', async () => {
  const originalCreate = AIService.create;
  const queue: AutoOrganizeSuggestion[] = [];

  AIService.create = ((() => ({
    suggestFolderForBookmark: async () => {
      throw new Error('ai failed');
    },
  })) as unknown) as typeof AIService.create;

  try {
    const bookmarkAdapter = createBookmarkAdapter([
      {
        id: 'toolbar-root',
        title: '',
        children: [
          {
            id: 'folder-1',
            title: '其他书签',
            children: [],
          },
          {
            id: 'bookmark-1',
            title: 'OpenAI Docs',
            url: 'https://platform.openai.com/docs',
            parentId: 'toolbar-root',
            dateAdded: 1,
          },
        ],
      },
    ]);

    const result = await generateAutoOrganizeSuggestion({
      bookmarkId: 'bookmark-1',
      settings: { ai: { ...defaultSettings.ai, enabled: true, autoOrganizeNewBookmarks: true } },
      storageAdapter: createStorageAdapter(queue),
      bookmarkAdapter,
    });

    assert.ok(result);
    assert.equal(result?.mode, 'fallback');
    assert.equal(result?.suggestedParentId, 'folder-1');
    assert.equal(queue.length, 1);
    assert.equal(queue[0]?.bookmarkId, 'bookmark-1');
  } finally {
    AIService.create = originalCreate;
  }
});

test('generateAutoOrganizeSuggestion 在 AIService.create 抛错时也会回退 fallback 并写入队列', async () => {
  const originalCreate = AIService.create;
  const queue: AutoOrganizeSuggestion[] = [];

  AIService.create = ((() => {
    throw new Error('create failed');
  }) as unknown) as typeof AIService.create;

  try {
    const bookmarkAdapter = createBookmarkAdapter([
      {
        id: 'toolbar-root',
        title: '',
        children: [
          {
            id: 'folder-1',
            title: '其他书签',
            children: [],
          },
          {
            id: 'bookmark-1',
            title: 'OpenAI Docs',
            url: 'https://platform.openai.com/docs',
            parentId: 'toolbar-root',
            dateAdded: 1,
          },
        ],
      },
    ]);

    const result = await generateAutoOrganizeSuggestion({
      bookmarkId: 'bookmark-1',
      settings: { ai: { ...defaultSettings.ai, enabled: true, autoOrganizeNewBookmarks: true } },
      storageAdapter: createStorageAdapter(queue),
      bookmarkAdapter,
    });

    assert.ok(result);
    assert.equal(result?.mode, 'fallback');
    assert.equal(result?.suggestedParentId, 'folder-1');
    assert.equal(queue.length, 1);
    assert.equal(queue[0]?.bookmarkId, 'bookmark-1');
  } finally {
    AIService.create = originalCreate;
  }
});

test('generateAutoOrganizeSuggestion 会重试查找书签直到成功或达到最大重试次数', async () => {
  const originalCreate = AIService.create;
  const queue: AutoOrganizeSuggestion[] = [];

  AIService.create = ((() => ({
    suggestFolderForBookmark: async () => ({
      suggestedParentId: 'folder-1',
      suggestedParentPath: '根目录/其他书签',
      suggestedTitle: 'OpenAI Docs',
      confidence: 0.9,
      reasons: ['匹配成功'],
      mode: 'ai' as const,
    }),
  })) as unknown) as typeof AIService.create;

  try {
    const bookmarkAdapter = createDelayedBookmarkAdapter([
      [
        {
          id: 'toolbar-root',
          title: '',
          children: [
            {
              id: 'folder-1',
              title: '其他书签',
              children: [],
            },
          ],
        },
      ],
      [
        {
          id: 'toolbar-root',
          title: '',
          children: [
            {
              id: 'folder-1',
              title: '其他书签',
              children: [],
            },
            {
              id: 'bookmark-1',
              title: 'OpenAI Docs',
              url: 'https://platform.openai.com/docs',
              parentId: 'toolbar-root',
              dateAdded: 1,
            },
          ],
        },
      ],
    ]);

    const result = await generateAutoOrganizeSuggestion({
      bookmarkId: 'bookmark-1',
      settings: { ai: { ...defaultSettings.ai, enabled: true, autoOrganizeNewBookmarks: true } },
      storageAdapter: createStorageAdapter(queue),
      bookmarkAdapter,
    });

    assert.ok(result);
    assert.equal(result?.mode, 'ai');
    assert.equal(result?.suggestedParentId, 'folder-1');
    assert.equal(result?.bookmarkId, 'bookmark-1');
  } finally {
    AIService.create = originalCreate;
  }
});

test('generateAutoOrganizeSuggestion 在书签树暂时缺少新节点时会使用事件快照继续生成建议', async () => {
  const originalCreate = AIService.create;
  const queue: AutoOrganizeSuggestion[] = [];

  AIService.create = ((() => ({
    suggestFolderForBookmark: async (bookmark: Bookmark) => ({
      suggestedParentId: 'folder-1',
      suggestedParentPath: '根目录/其他书签',
      suggestedTitle: `${bookmark.title}（已整理）`,
      confidence: 0.88,
      reasons: ['使用创建事件快照继续整理'],
      mode: 'ai' as const,
    }),
  })) as unknown) as typeof AIService.create;

  try {
    const bookmarkAdapter = createBookmarkAdapter([
      {
        id: 'toolbar-root',
        title: '',
        children: [
          {
            id: 'folder-1',
            title: '其他书签',
            children: [],
          },
        ],
      },
    ]);

    const result = await generateAutoOrganizeSuggestion({
      bookmarkId: 'bookmark-1',
      settings: { ai: { ...defaultSettings.ai, enabled: true, autoOrganizeNewBookmarks: true } },
      storageAdapter: createStorageAdapter(queue),
      bookmarkAdapter,
      createdBookmark: {
        id: 'bookmark-1',
        title: 'OpenAI Docs',
        url: 'https://platform.openai.com/docs',
        parentId: 'toolbar-root',
        dateAdded: 1,
      },
    });

    assert.ok(result);
    assert.equal(result?.bookmarkId, 'bookmark-1');
    assert.equal(result?.suggestedParentId, 'folder-1');
    assert.equal(result?.suggestedTitle, 'OpenAI Docs（已整理）');
    assert.equal(queue.length, 1);
  } finally {
    AIService.create = originalCreate;
  }
});
