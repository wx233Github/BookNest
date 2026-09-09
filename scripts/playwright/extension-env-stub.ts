type ExtensionEnvOptions = {
  platformInfo?: { os?: string | null };
  storage?: Record<string, unknown>;
  bookmarkTree?: Array<{ id: string; title: string }>;
  recentBookmarks?: Array<{ id: string; title: string }>;
  searchResults?: Array<{ id: string; title: string }>;
};

type InitScriptPage = {
  addInitScript: (script: (options: ExtensionEnvOptions) => void, options: ExtensionEnvOptions) => Promise<void>;
};

const createStorageLocal = (initialState: Record<string, unknown> = {}) => {
  const state = { ...initialState };

  return {
    async get(keys?: string | string[]) {
      if (typeof keys === 'string') {
        return { [keys]: state[keys] };
      }

      if (Array.isArray(keys)) {
        return Object.fromEntries(keys.map((key) => [key, state[key]]));
      }

      return { ...state };
    },
    async set(next: Record<string, unknown>) {
      Object.assign(state, next);
    },
    async remove(keys: string | string[]) {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const key of list) {
        delete state[key];
      }
    },
    async clear() {
      for (const key of Object.keys(state)) {
        delete state[key];
      }
    },
  };
};

const resolveCallback = <T>(callback: ((value: T) => void) | undefined, value: T) => {
  if (callback) {
    callback(value);
    return undefined;
  }

  return Promise.resolve(value);
};

const createBookmarksApi = ({ bookmarkTree = [], recentBookmarks = [], searchResults = [] }: ExtensionEnvOptions) => ({
  getTree(callback?: (value: typeof bookmarkTree) => void) {
    return resolveCallback(callback, bookmarkTree);
  },
  getRecent(_count?: number, callback?: (value: typeof recentBookmarks) => void) {
    return resolveCallback(callback, recentBookmarks);
  },
  search(_query?: string, callback?: (value: typeof searchResults) => void) {
    return resolveCallback(callback, searchResults);
  },
  update(id: string, changes: Record<string, unknown>, callback?: (value: Record<string, unknown>) => void) {
    return resolveCallback(callback, { id, ...changes });
  },
  move(id: string, destination: Record<string, unknown>, callback?: (value: Record<string, unknown>) => void) {
    return resolveCallback(callback, { id, ...destination });
  },
  create(payload: Record<string, unknown>, callback?: (value: Record<string, unknown>) => void) {
    return resolveCallback(callback, { id: 'created-bookmark', ...payload });
  },
  remove(_id?: string, callback?: () => void) {
    if (callback) {
      callback();
      return undefined;
    }

    return Promise.resolve();
  },
  get(id: string, callback?: (value: Array<{ id: string; title: string }>) => void) {
    return resolveCallback(callback, [{ id, title: `bookmark:${id}` }]);
  },
});

const createRuntimeApi = ({ platformInfo = { os: 'linux' } }: ExtensionEnvOptions) => ({
  async sendMessage() {
    return undefined;
  },
  async openOptionsPage() {},
  async getPlatformInfo() {
    return platformInfo;
  },
  getURL(path = '') {
    return path;
  },
  onMessage: {
    addListener() {},
    removeListener() {},
  },
  lastError: null,
});

const createTabsApi = () => ({
  async create(payload: Record<string, unknown>) {
    return { id: 1, ...payload };
  },
  async query() {
    return [];
  },
  async remove() {},
});

const createAlarmsApi = () => ({
  create() {},
  async clear() {
    return true;
  },
  onAlarm: {
    addListener() {},
    removeListener() {},
  },
});

export const applyExtensionEnvStub = (target: Record<string, any>, options: ExtensionEnvOptions = {}) => {
  const existingChrome = target.chrome ?? {};
  const chromeApi = {
    ...existingChrome,
    storage: {
      ...(existingChrome.storage ?? {}),
      local: createStorageLocal(options.storage ?? {}),
    },
    runtime: createRuntimeApi(options),
    bookmarks: createBookmarksApi(options),
    tabs: createTabsApi(),
    alarms: createAlarmsApi(),
  };

  target.chrome = chromeApi;
  target.browser = chromeApi;
};

export const installPlaywrightExtensionEnv = async (page: InitScriptPage, options: ExtensionEnvOptions = {}) => {
  await page.addInitScript((stubOptions: ExtensionEnvOptions) => {
    const target = window as unknown as Record<string, any>;
    const existingChrome = target.chrome ?? {};
    const storageLocal = (() => {
      const state = { ...(stubOptions.storage ?? {}) };
      return {
        async get(keys?: string | string[]) {
          if (typeof keys === 'string') return { [keys]: state[keys] };
          if (Array.isArray(keys)) return Object.fromEntries(keys.map((key) => [key, state[key]]));
          return { ...state };
        },
        async set(next: Record<string, unknown>) {
          Object.assign(state, next);
        },
        async remove(keys: string | string[]) {
          const list = Array.isArray(keys) ? keys : [keys];
          for (const key of list) delete state[key];
        },
        async clear() {
          for (const key of Object.keys(state)) delete state[key];
        },
      };
    })();

    const chromeApi = {
      ...existingChrome,
      storage: {
        ...(existingChrome.storage ?? {}),
        local: storageLocal,
      },
      runtime: {
        async sendMessage() {
          return undefined;
        },
        async openOptionsPage() {},
        async getPlatformInfo() {
          return stubOptions.platformInfo ?? { os: 'linux' };
        },
        getURL(path = '') {
          return path;
        },
        onMessage: {
          addListener() {},
          removeListener() {},
        },
        lastError: null,
      },
      bookmarks: {
        async getTree() {
          return stubOptions.bookmarkTree ?? [];
        },
        async getRecent() {
          return stubOptions.recentBookmarks ?? [];
        },
        async search() {
          return stubOptions.searchResults ?? [];
        },
        async update(id: string, changes: Record<string, unknown>) {
          return { id, ...changes };
        },
        async move(id: string, destination: Record<string, unknown>) {
          return { id, ...destination };
        },
        async create(payload: Record<string, unknown>) {
          return { id: 'created-bookmark', ...payload };
        },
        async remove() {},
        async get(id: string) {
          return [{ id, title: `bookmark:${id}` }];
        },
      },
      tabs: {
        async create(payload: Record<string, unknown>) {
          return { id: 1, ...payload };
        },
        async query() {
          return [];
        },
        async remove() {},
      },
      alarms: {
        create() {},
        async clear() {
          return true;
        },
        onAlarm: {
          addListener() {},
          removeListener() {},
        },
      },
    };

    target.chrome = chromeApi;
    target.browser = chromeApi;
  }, options);
};

export type { ExtensionEnvOptions };
