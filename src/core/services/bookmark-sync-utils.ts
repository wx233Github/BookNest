import type { BookmarkAdapter, BookmarkNode } from '../adapters/bookmark';
import type { Bookmark, BookmarkBindingState, BookmarkRoot, Platform } from '../types/bookmark';

export interface LocalBookmarkSnapshot {
  bookmarks: Bookmark[];
  bindings: BookmarkBindingState;
}

export interface FolderIndex {
  rootIds: Partial<Record<BookmarkRoot, string>>;
  folderKeyToLocalId: Map<string, string>;
}

const ROOT_SENTINEL = '__root__';

export const createEmptyBookmarkBindingState = (): BookmarkBindingState => ({
  version: 1,
  byLocalId: {},
  byStableId: {},
});

export const normalizeBookmarkBindingState = (value: Record<string, unknown> | null): BookmarkBindingState => {
  if (!value || typeof value !== 'object') {
    return createEmptyBookmarkBindingState();
  }

  const version = typeof value.version === 'number' ? value.version : 1;
  const rawByLocalId = value.byLocalId;
  const rawByStableId = value.byStableId;

  const byLocalId = typeof rawByLocalId === 'object' && rawByLocalId
    ? Object.fromEntries(Object.entries(rawByLocalId).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
    : {};

  const byStableId = typeof rawByStableId === 'object' && rawByStableId
    ? Object.fromEntries(Object.entries(rawByStableId).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
    : {};

  return { version, byLocalId, byStableId };
};

export const buildFolderKey = (root: BookmarkRoot, parentPath: string[]): string => {
  if (parentPath.length === 0) {
    return `${root}:${ROOT_SENTINEL}`;
  }

  return `${root}:${parentPath.map((segment) => encodeURIComponent(segment)).join('/')}`;
};

export const buildBookmarkMatchSignature = (bookmark: Pick<Bookmark, 'title' | 'url'>) => {
  const normalizedTitle = bookmark.title.trim().toLowerCase();
  const normalizedUrl = bookmark.url.trim().toLowerCase();
  return `${normalizedUrl}::${normalizedTitle}`;
};

export const normalizeRemoteBookmarks = (bookmarks: Bookmark[]): Bookmark[] => {
  return bookmarks.map((bookmark) => ({
    ...bookmark,
    type: bookmark.type ?? 'bookmark',
    root: bookmark.root ?? 'other',
    parentPath: bookmark.parentPath ?? [],
  }));
};

export const isFolderBookmark = (bookmark: Bookmark) => bookmark.type === 'folder';
export const isLeafBookmark = (bookmark: Bookmark) => bookmark.type !== 'folder';

const detectRootBucket = (node: BookmarkNode, index: number): BookmarkRoot => {
  const normalizedTitle = node.title.trim().toLowerCase();

  if (
    node.id === '1'
    || node.id === 'toolbar_____' 
    || /bookmark(s)? bar|书签栏|toolbar|favorites bar/.test(normalizedTitle)
  ) {
    return 'toolbar';
  }

  if (
    node.id === '2'
    || node.id === 'menu________'
    || /other bookmarks|其他书签|bookmarks menu|menu/.test(normalizedTitle)
  ) {
    return 'other';
  }

  if (
    node.id === '3'
    || node.id === 'mobile______'
    || /mobile bookmarks|移动书签|mobile/.test(normalizedTitle)
  ) {
    return 'mobile';
  }

  if (index === 0) return 'toolbar';
  if (index === 1) return 'other';
  if (index === 2) return 'mobile';
  return 'other';
};

const getRootEntries = (nodes: BookmarkNode[]) => {
  const rootNodes = nodes.length === 1 && nodes[0].children ? nodes[0].children : nodes;
  return rootNodes.map((node, index) => ({ root: detectRootBucket(node, index), node }));
};

export const buildLocalBookmarkSnapshot = (
  nodes: BookmarkNode[],
  rawBindings: Record<string, unknown> | null,
  platform: Platform,
): LocalBookmarkSnapshot => {
  const existingBindings = normalizeBookmarkBindingState(rawBindings);
  const nextBindings = createEmptyBookmarkBindingState();
  const bookmarks: Bookmark[] = [];

  const rootEntries = getRootEntries(nodes);

  const traverse = (items: BookmarkNode[], root: BookmarkRoot, parentPath: string[], parentStableId: string | null) => {
    for (const node of items) {
      const stableId = existingBindings.byLocalId[node.id] ?? crypto.randomUUID();
      nextBindings.byLocalId[node.id] = stableId;
      nextBindings.byStableId[stableId] = node.id;

      const currentParentId = parentStableId ?? buildFolderKey(root, []);

      if (node.url) {
        bookmarks.push({
          id: stableId,
          localId: node.id,
          type: 'bookmark',
          title: node.title,
          url: node.url,
          root,
          parentPath: [...parentPath],
          parentId: currentParentId,
          createdAt: node.dateAdded ? new Date(node.dateAdded).toISOString() : new Date().toISOString(),
          modifiedAt: node.dateModified ? new Date(node.dateModified).toISOString() : new Date().toISOString(),
          platform,
        });
      } else {
        bookmarks.push({
          id: stableId,
          localId: node.id,
          type: 'folder',
          title: node.title,
          url: '',
          root,
          parentPath: [...parentPath],
          parentId: currentParentId,
          createdAt: node.dateAdded ? new Date(node.dateAdded).toISOString() : new Date().toISOString(),
          modifiedAt: node.dateModified ? new Date(node.dateModified).toISOString() : new Date().toISOString(),
          platform,
        });
      }

      if (node.children) {
        const nextPath = node.url ? parentPath : [...parentPath, node.title];
        traverse(node.children, root, nextPath, node.url ? parentStableId : stableId);
      }
    }
  };

  for (const entry of rootEntries) {
    traverse(entry.node.children ?? [], entry.root, [], null);
  }

  return { bookmarks, bindings: nextBindings };
};

export const buildFolderIndex = (nodes: BookmarkNode[]): FolderIndex => {
  const rootIds: Partial<Record<BookmarkRoot, string>> = {};
  const folderKeyToLocalId = new Map<string, string>();

  const rootEntries = getRootEntries(nodes);

  const traverse = (items: BookmarkNode[], root: BookmarkRoot, parentPath: string[]) => {
    for (const node of items) {
      if (!node.url) {
        const nextPath = [...parentPath, node.title];
        folderKeyToLocalId.set(buildFolderKey(root, nextPath), node.id);
        if (node.children) {
          traverse(node.children, root, nextPath);
        }
      }
    }
  };

  for (const entry of rootEntries) {
    rootIds[entry.root] = entry.node.id;
    folderKeyToLocalId.set(buildFolderKey(entry.root, []), entry.node.id);
    traverse(entry.node.children ?? [], entry.root, []);
  }

  return { rootIds, folderKeyToLocalId };
};

export const ensureFolderPath = async (
  bookmarkAdapter: BookmarkAdapter,
  folderIndex: FolderIndex,
  root: BookmarkRoot,
  parentPath: string[],
): Promise<string | undefined> => {
  let currentParentId = folderIndex.rootIds[root] ?? folderIndex.rootIds.other;
  if (!currentParentId) {
    return undefined;
  }

  const currentPath: string[] = [];
  for (const segment of parentPath) {
    currentPath.push(segment);
    const folderKey = buildFolderKey(root, currentPath);
    const existingFolderId = folderIndex.folderKeyToLocalId.get(folderKey);
    if (existingFolderId) {
      currentParentId = existingFolderId;
      continue;
    }

    const createdFolder = await bookmarkAdapter.createBookmark({
      title: segment,
      parentId: currentParentId,
    });
    folderIndex.folderKeyToLocalId.set(folderKey, createdFolder.id);
    currentParentId = createdFolder.id;
  }

  return currentParentId;
};
