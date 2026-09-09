type RuntimeLike = {
  getPlatformInfo?: () => Promise<{ os?: string | null }>;
};

type StorageLocalLike = {
  get?: (key: string | string[]) => Promise<Record<string, unknown>>;
  set?: (value: Record<string, unknown>) => Promise<void>;
  remove?: (key: string | string[]) => Promise<void>;
};

type BookmarkNodeLike = {
  id: string;
  title: string;
};

type BookmarksLike = {
  getTree?: () => Promise<BookmarkNodeLike[]>;
  search?: (query: string) => Promise<BookmarkNodeLike[]>;
};

type ChromeLike = {
  runtime?: RuntimeLike;
  storage?: {
    local?: StorageLocalLike;
  };
  bookmarks?: BookmarksLike;
};

const originalChrome = globalThis.chrome;
const originalBrowser = globalThis.browser;

export const installMockExtensionEnv = (value: ChromeLike = {}) => {
  globalThis.chrome = value as typeof globalThis.chrome;
  globalThis.browser = value as typeof globalThis.browser;
};

export const resetMockExtensionEnv = () => {
  globalThis.chrome = originalChrome;
  globalThis.browser = originalBrowser;
};

export const mockChromeRuntime = (runtime: RuntimeLike) => {
  installMockExtensionEnv({
    ...globalThis.chrome,
    runtime,
  });
};

export const mockChromeStorage = (local: StorageLocalLike) => {
  installMockExtensionEnv({
    ...globalThis.chrome,
    storage: {
      ...globalThis.chrome?.storage,
      local: {
        get: async () => ({}),
        set: async () => undefined,
        remove: async () => undefined,
        ...local,
      },
    },
  });
};

export const mockChromeBookmarks = (bookmarks: BookmarksLike) => {
  installMockExtensionEnv({
    ...globalThis.chrome,
    bookmarks: {
      getTree: async () => [],
      search: async () => [],
      ...bookmarks,
    },
  });
};

export const clearMockExtensionEnv = () => {
  globalThis.chrome = undefined as unknown as typeof globalThis.chrome;
  globalThis.browser = undefined as unknown as typeof globalThis.browser;
};
