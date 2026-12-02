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

const normalizeBookmarkShape = (bookmark: Bookmark): Bookmark => ({
  ...bookmark,
  type: bookmark.type ?? 'bookmark',
  root: bookmark.root ?? 'other',
  parentPath: bookmark.parentPath ?? [],
});

const buildSnapshotEntryKey = (bookmark: Bookmark): string => {
  const path = (bookmark.parentPath ?? []).map((segment) => encodeURIComponent(segment)).join('/');
  const title = encodeURIComponent(bookmark.title);
  // 文件夹只需「根 + 父路径 + 名称」定位；书签再加上链接，避免同名不同链接被误删
  return bookmark.type === 'folder'
    ? `f:${bookmark.root}:${path}:${title}`
    : `b:${bookmark.root}:${path}:${title}:${encodeURIComponent(bookmark.url ?? '')}`;
};

/**
 * 把一份快照收敛成「每个位置只有一个条目」的规范树。
 *
 * 旧版本同步会因根目录识别错误反复建树，云端因此堆出同名同路径的重复文件夹与重复书签；
 * 这些冗余条目在重建本地时会让同一路径被创建多次，先建的那份变成空文件夹。
 *
 * 注意：去重键必须带 root。同一书签同时存在于书签栏和移动设备书签是合法的用户状态，
 * 曾经按跨根去重会让它被当成冗余而静默删掉一份，这里不再做跨根合并。
 * 顺序按父路径深度升序稳定输出，保证父文件夹先于子项。
 */// 浏览器内置/固定文件夹的跨浏览器别名。Quetta 把「设为主页」的书签放在
// 书签栏下一个不可删除的「启始页」文件夹里，Chrome 系同一位置叫「Quick Access」。
// 统一成规范名后，一边是「启始页」、另一边是「Quick Access」也能对上同一个文件夹。
const BUILTIN_FOLDER_ALIAS_GROUPS: readonly string[][] = [
  ['启始页', '起始页', 'quick access', '快速访问', '快速存取'],
];
export const BUILTIN_FOLDER_CANONICAL_TITLE = 'Quick Access';

export const isBuiltinFolderTitle = (title: string): boolean => {
  const key = title.trim().toLowerCase();
  return BUILTIN_FOLDER_ALIAS_GROUPS.some((group) => group.includes(key));
};

/** 把内置文件夹别名统一成规范名，其它标题原样返回 */
export const canonicalBuiltinFolderTitle = (title: string): string =>
  isBuiltinFolderTitle(title) ? BUILTIN_FOLDER_CANONICAL_TITLE : title;

/** 该条目是否就是内置文件夹，或位于内置文件夹内部（用于关闭开关时整体排除） */
export const isInsideBuiltinFolder = (bookmark: Bookmark): boolean =>
  (isFolderBookmark(bookmark) && isBuiltinFolderTitle(bookmark.title))
  || (bookmark.parentPath ?? []).some((segment) => isBuiltinFolderTitle(segment));

export const canonicalizeBookmarks = (bookmarks: Bookmark[]): Bookmark[] => {
  const seen = new Set<string>();
  const unique: Bookmark[] = [];

  const aliased = bookmarks.map(normalizeBookmarkShape).map((bookmark) => ({
    ...bookmark,
    title: isFolderBookmark(bookmark) ? canonicalBuiltinFolderTitle(bookmark.title) : bookmark.title,
    parentPath: (bookmark.parentPath ?? []).map(canonicalBuiltinFolderTitle),
  }));

  for (const bookmark of aliased) {
    const normalized = normalizeBookmarkShape(bookmark);
    const key = buildSnapshotEntryKey(normalized);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    unique.push(normalized);
  }

  return unique
    .map((bookmark, index) => ({ bookmark, index }))
    .sort((a, b) => {
      const aDepth = a.bookmark.parentPath?.length ?? 0;
      const bDepth = b.bookmark.parentPath?.length ?? 0;
      if (aDepth !== bDepth) {
        return aDepth - bDepth;
      }
      const aFolder = isFolderBookmark(a.bookmark) ? 0 : 1;
      const bFolder = isFolderBookmark(b.bookmark) ? 0 : 1;
      if (aFolder !== bFolder) {
        return aFolder - bFolder;
      }
      return a.index - b.index;
    })
    .map((entry) => entry.bookmark);
};

export const normalizeRemoteBookmarks = (bookmarks: Bookmark[]): Bookmark[] => {
  return canonicalizeBookmarks(bookmarks);
};

export const isFolderBookmark = (bookmark: Bookmark) => bookmark.type === 'folder';
export const isLeafBookmark = (bookmark: Bookmark) => bookmark.type !== 'folder';

/**
 * 判断一个根节点属于哪个同步桶。
 * 只按 id 与标题识别（Chrome 桌面 / Android / 狐猴等浏览器根目录命名各不相同），
 * 识别不出的根（如「阅读清单」）返回 null，表示不参与书签同步，避免污染其他根。
 */
const detectRootBucket = (node: BookmarkNode): BookmarkRoot | null => {
  const normalizedTitle = node.title.trim().toLowerCase();

  if (
    node.id === '1'
    || node.id === 'toolbar_____'
    || /bookmark(s)? bar|书签栏|工具栏|toolbar|favorites bar/.test(normalizedTitle)
  ) {
    return 'toolbar';
  }

  // Firefox 的「书签菜单」是独立于「其他书签」的一棵真实根，必须单独成桶
  if (
    node.id === 'menu________'
    || /书签菜单|bookmarks menu/.test(normalizedTitle)
  ) {
    return 'menu';
  }

  if (
    node.id === '2'
    || node.id === 'unfiled_____'
    || /other bookmarks|其他书签|未分类书签|unfiled/.test(normalizedTitle)
  ) {
    return 'other';
  }

  if (
    node.id === '3'
    || node.id === 'mobile______'
    || /mobile bookmarks|移动设备书签|移动书签|设备书签|mobile/.test(normalizedTitle)
  ) {
    return 'mobile';
  }

  // 未识别的根（如阅读清单）不参与同步
  return null;
};

/** 供外部判断某节点是否为参与同步的书签根（书签栏/其他书签/移动设备书签），非书签根返回 null */
export const getBookmarkRootKind = (node: BookmarkNode): BookmarkRoot | null => detectRootBucket(node);

const getRootEntries = (nodes: BookmarkNode[]) => {
  const rootNodes = nodes.length === 1 && nodes[0].children ? nodes[0].children : nodes;
  return rootNodes
    .map((node) => ({ root: detectRootBucket(node), node }))
    .filter((entry): entry is { root: BookmarkRoot; node: BookmarkNode } => entry.root !== null);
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
        const nextPath = [...parentPath, canonicalBuiltinFolderTitle(node.title)];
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

/** 目标设备缺少对应根（如 Android 分身没有「书签栏」）时，按优先级落到已有根，避免写进错误的根 */
export const resolveRootId = (folderIndex: FolderIndex, root: BookmarkRoot): string | undefined => {
  const preference: Record<BookmarkRoot, BookmarkRoot[]> = {
    toolbar: ['toolbar', 'mobile', 'other'],
    mobile: ['mobile', 'toolbar', 'other'],
    other: ['other', 'mobile', 'toolbar'],
    // Chrome 系没有「书签菜单」，内容落到其他书签，不新建同名容器文件夹
    menu: ['menu', 'other', 'mobile', 'toolbar'],
  };
  for (const candidate of preference[root]) {
    const id = folderIndex.rootIds[candidate];
    if (id) return id;
  }
  return undefined;
};

export const ensureFolderPath = async (
  bookmarkAdapter: BookmarkAdapter,
  folderIndex: FolderIndex,
  root: BookmarkRoot,
  parentPath: string[],
): Promise<string | undefined> => {
  let currentParentId = resolveRootId(folderIndex, root);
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
