import { AIService } from '@/core/ai/service';
import type { BookmarkAdapter } from '@/core/adapters/bookmark';
import type { StorageAdapter } from '@/core/adapters/storage';
import type { AISettings } from '@/core/types/settings';
import type { AutoOrganizeFolderOption, AutoOrganizeSuggestion } from '@/core/types/auto-organize';
import type { Bookmark, BookmarkNode } from '@/core/types/bookmark';
import { getActiveAiProfile, getActiveAiProvider, normalizeAiSettings } from '@/lib/ai-settings';

const isOpenableUrl = (url: string) => /^(https?:)\/\//i.test(url);

const MAX_FOLDER_CANDIDATES = 40;
const AUTO_ORGANIZE_FALLBACK_FOLDER = '其他书签';
type BookmarkTreeNode = BookmarkNode & {
  parentId?: string | null;
  children?: BookmarkTreeNode[];
};
type RelatedBookmarkContext = { title: string; parentPath: string; score: number };
type MatchedBookmarkNode = {
  id: string;
  title: string;
  url: string;
  parentTitle: string;
  parentId: string | null;
  dateAdded?: number;
  dateModified?: number;
};

type CreatedBookmarkSnapshot = BookmarkNode & {
  parentId?: string | null;
};

const createMatchedBookmarkNodeFromSnapshot = (
  bookmarkId: string,
  snapshot?: CreatedBookmarkSnapshot,
): MatchedBookmarkNode | null => {
  if (!snapshot || snapshot.id !== bookmarkId || !snapshot.url) {
    return null;
  }

  return {
    id: snapshot.id,
    title: snapshot.title || '未命名书签',
    url: snapshot.url,
    parentTitle: '未分类',
    parentId: snapshot.parentId ?? null,
    dateAdded: snapshot.dateAdded,
    dateModified: snapshot.dateModified,
  };
};

const getFolderLabel = (title: unknown, isRootLevel: boolean) => {
  const normalized = typeof title === 'string' ? title.trim() : '';
  if (normalized) {
    return normalized;
  }

  return isRootLevel ? '根目录' : '未命名目录';
};

const flattenFolderOptions = (nodes: BookmarkTreeNode[], path: string[] = []): AutoOrganizeFolderOption[] => {
  const folders: AutoOrganizeFolderOption[] = [];
  for (const node of nodes) {
    if (node.children && !node.url) {
      const nextPath = [...path, getFolderLabel(node.title, path.length === 0)];
      folders.push({
        id: node.id,
        title: getFolderLabel(node.title, path.length === 0),
        path: nextPath.join('/'),
      });
      folders.push(...flattenFolderOptions(node.children, nextPath));
    }
  }
  return folders;
};

const findBookmarkNodeById = (
  nodes: BookmarkTreeNode[],
  bookmarkId: string,
  parentTitle = '未分类',
): MatchedBookmarkNode | null => {
  for (const node of nodes) {
    if (node.url && node.id === bookmarkId) {
      return {
        id: node.id,
        title: node.title || '未命名书签',
        url: node.url,
        parentTitle,
        parentId: node.parentId ?? null,
        dateAdded: node.dateAdded,
        dateModified: node.dateModified,
      };
    }

    if (node.children) {
      const found = findBookmarkNodeById(node.children, bookmarkId, node.title || parentTitle);
      if (found) {
        return found;
      }
    }
  }

  return null;
};

const scoreFolderOption = (bookmarkTitle: string, bookmarkUrl: string, folder: AutoOrganizeFolderOption) => {
  const normalizedTitle = bookmarkTitle.toLowerCase();
  const normalizedUrl = bookmarkUrl.toLowerCase();
  const normalizedPath = folder.path.toLowerCase();
  let score = 0;

  const host = (() => {
    try {
      return new URL(bookmarkUrl).hostname.toLowerCase();
    } catch {
      return '';
    }
  })();

  if (host && normalizedPath.includes(host.split('.')[0])) {
    score += 5;
  }

  const titleTokens = normalizedTitle.split(/[^a-z0-9\u4e00-\u9fa5]+/i).filter((token) => token.length >= 2).slice(0, 8);
  for (const token of titleTokens) {
    if (normalizedPath.includes(token)) {
      score += 2;
    }
    if (normalizedUrl.includes(token)) {
      score += 1;
    }
  }

  score += Math.max(0, 4 - normalizedPath.split('/').length);
  return score;
};

const pickFolderCandidates = (bookmarkTitle: string, bookmarkUrl: string, folders: AutoOrganizeFolderOption[]) =>
  [...folders]
    .map((folder) => ({ folder, score: scoreFolderOption(bookmarkTitle, bookmarkUrl, folder) }))
    .sort((left, right) => right.score - left.score)
    .slice(0, MAX_FOLDER_CANDIDATES)
    .map((item) => item.folder);

const collectRelatedBookmarks = (
  nodes: BookmarkTreeNode[],
  bookmark: { title: string; url: string },
  parentPath: string[] = [],
) => {
  const related: RelatedBookmarkContext[] = [];
  const normalizedTitle = bookmark.title.toLowerCase();
  const normalizedHost = (() => {
    try {
      return new URL(bookmark.url).hostname.toLowerCase();
    } catch {
      return '';
    }
  })();

  const visit = (items: BookmarkTreeNode[], path: string[]) => {
    for (const item of items) {
      if (item.url) {
        let score = 0;
        const itemTitle = String(item.title || '').toLowerCase();
        const itemHost = (() => {
          try {
            return new URL(item.url).hostname.toLowerCase();
          } catch {
            return '';
          }
        })();

        if (normalizedHost && itemHost === normalizedHost) {
          score += 5;
        }
        if (itemTitle && normalizedTitle && (itemTitle.includes(normalizedTitle) || normalizedTitle.includes(itemTitle))) {
          score += 3;
        }

        if (score > 0) {
          related.push({
            title: item.title || '未命名书签',
            parentPath: path.join('/') || '未分类',
            score,
          });
        }
      }

      if (item.children) {
        visit(item.children, [...path, getFolderLabel(item.title, path.length === 0)]);
      }
    }
  };

  visit(nodes, parentPath);
  return related.sort((left, right) => right.score - left.score).slice(0, 5).map(({ title, parentPath: path }) => ({ title, parentPath: path }));
};

export async function generateAutoOrganizeSuggestion({
  bookmarkId,
  settings,
  storageAdapter,
  bookmarkAdapter,
  createdBookmark,
}: {
  bookmarkId: string;
  settings: { ai: AISettings } | null;
  storageAdapter: StorageAdapter;
  bookmarkAdapter: BookmarkAdapter;
  createdBookmark?: CreatedBookmarkSnapshot;
}): Promise<AutoOrganizeSuggestion | null> {
  if (!settings?.ai.enabled || !settings.ai.autoOrganizeNewBookmarks) {
    return null;
  }

  const normalizedAi = normalizeAiSettings(settings.ai);
  const resolvedSettings = { ai: normalizedAi };
  const activeProvider = getActiveAiProvider(resolvedSettings);
  const activeProfile = getActiveAiProfile(resolvedSettings);

  let tree = await bookmarkAdapter.getTree();
  let bookmarkNode = findBookmarkNodeById(tree, bookmarkId);
  let retries = 0;
  const MAX_RETRIES = 3;
  const RETRY_DELAY_MS = 100;

  while (!bookmarkNode && retries < MAX_RETRIES) {
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    tree = await bookmarkAdapter.getTree();
    bookmarkNode = findBookmarkNodeById(tree, bookmarkId);
    retries++;
  }

  bookmarkNode ??= createMatchedBookmarkNodeFromSnapshot(bookmarkId, createdBookmark);

  if (!bookmarkNode || !bookmarkNode.url || !isOpenableUrl(bookmarkNode.url)) {
    return null;
  }

  const folderOptions = pickFolderCandidates(
    bookmarkNode.title || '未命名书签',
    bookmarkNode.url,
    flattenFolderOptions(tree).filter((folder) => folder.id !== bookmarkNode.parentId)
  );
  if (folderOptions.length === 0) {
    return null;
  }

  const relatedBookmarks = collectRelatedBookmarks(tree, {
    title: bookmarkNode.title || '未命名书签',
    url: bookmarkNode.url,
  });

  let suggestion: Awaited<ReturnType<AIService['suggestFolderForBookmark']>> = null;
  try {
    const aiService = AIService.create({
      provider: activeProvider,
      baseUrl: activeProfile.baseUrl,
      apiKey: activeProfile.apiKey,
      model: activeProfile.model,
      openaiApiMode: activeProvider === 'openai' ? activeProfile.openaiApiMode : undefined,
      maxBookmarks: normalizedAi.maxBookmarks,
      autoOrganizeNewBookmarks: normalizedAi.autoOrganizeNewBookmarks,
    });
    suggestion = await aiService.suggestFolderForBookmark(
      {
        id: bookmarkNode.id,
        title: bookmarkNode.title || '未命名书签',
        url: bookmarkNode.url,
        parentId: bookmarkNode.parentId ?? null,
        parentPath: [],
        createdAt: new Date(bookmarkNode.dateAdded ?? Date.now()).toISOString(),
        modifiedAt: new Date(bookmarkNode.dateModified ?? bookmarkNode.dateAdded ?? Date.now()).toISOString(),
        platform: 'chrome',
      } satisfies Bookmark,
      folderOptions,
      relatedBookmarks
    );
  } catch (error) {
    const fallbackFolder = folderOptions.find((folder) => folder.path.includes(AUTO_ORGANIZE_FALLBACK_FOLDER)) ?? folderOptions[0];
      suggestion = {
        suggestedParentId: fallbackFolder.id,
        suggestedParentPath: fallbackFolder.path,
        suggestedTitle: bookmarkNode.title || '未命名书签',
        confidence: 0.2,
        reasons: [
          error instanceof Error ? error.message : '这次书签整理失败，请手动选目录。',
        ],
        mode: 'fallback' as const,
      };
  }

  if (!suggestion) {
    return null;
  }

  const pendingSuggestion: AutoOrganizeSuggestion = {
    id: `auto-organize-${bookmarkNode.id}-${Date.now()}`,
    bookmarkId: bookmarkNode.id,
    bookmarkTitle: bookmarkNode.title || '未命名书签',
    bookmarkUrl: bookmarkNode.url,
    suggestedTitle: suggestion.suggestedTitle,
    suggestedParentId: suggestion.suggestedParentId,
    suggestedParentPath: suggestion.suggestedParentPath,
    confidence: suggestion.confidence,
    reasons: suggestion.reasons,
    mode: suggestion.mode === 'fallback' ? 'fallback' : 'ai',
    status: 'pending',
    createdAt: new Date().toISOString(),
  };

  const existing = await storageAdapter.getAutoOrganizeSuggestions();
  await storageAdapter.setAutoOrganizeSuggestions([...existing, pendingSuggestion]);
  return pendingSuggestion;
}

export async function getAutoOrganizeFolderOptions(bookmarkAdapter: BookmarkAdapter) {
  const tree = await bookmarkAdapter.getTree();
  return flattenFolderOptions(tree);
}
