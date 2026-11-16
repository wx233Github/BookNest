import type { BookmarkAdapter, BookmarkNode } from '../../core/adapters/bookmark';
import { BaseStorageAdapter } from '../../core/adapters/storage-adapter-base';

const storageGet = <T = Record<string, unknown>>(keys?: string | string[] | Record<string, unknown>) =>
  new Promise<T>((resolve, reject) => {
    try {
      if (!chrome?.storage?.local?.get) {
        reject(new Error('chrome.storage.local.get unavailable'));
        return;
      }

      if (chrome.storage.local.get.length >= 2) {
        chrome.storage.local.get(keys as never, (result: T) => {
          if (chrome.runtime?.lastError) {
            reject(chrome.runtime.lastError);
            return;
          }
          resolve(result);
        });
        return;
      }

      Promise.resolve(chrome.storage.local.get(keys as never)).then(
        (result) => resolve(result as T),
        reject,
      );
    } catch (error) {
      reject(error);
    }
  });

const storageSet = (value: Record<string, unknown>) =>
  new Promise<void>((resolve, reject) => {
    try {
      if (!chrome?.storage?.local?.set) {
        reject(new Error('chrome.storage.local.set unavailable'));
        return;
      }

      if (chrome.storage.local.set.length >= 2) {
        chrome.storage.local.set(value, () => {
          if (chrome.runtime?.lastError) {
            reject(chrome.runtime.lastError);
            return;
          }
          resolve();
        });
        return;
      }

      Promise.resolve(chrome.storage.local.set(value)).then(() => resolve(), reject);
    } catch (error) {
      reject(error);
    }
  });

const storageClear = () =>
  new Promise<void>((resolve, reject) => {
    try {
      if (!chrome?.storage?.local?.clear) {
        reject(new Error('chrome.storage.local.clear unavailable'));
        return;
      }

      if (chrome.storage.local.clear.length >= 1) {
        chrome.storage.local.clear(() => {
          if (chrome.runtime?.lastError) {
            reject(chrome.runtime.lastError);
            return;
          }
          resolve();
        });
        return;
      }

      Promise.resolve(chrome.storage.local.clear()).then(() => resolve(), reject);
    } catch (error) {
      reject(error);
    }
  });

export class ChromeStorageAdapter extends BaseStorageAdapter {
  constructor() {
    super({
      read: (keys) => storageGet<Record<string, unknown>>(keys),
      write: storageSet,
      clear: storageClear,
      devicePrefix: 'chrome',
    });
  }
}

export class ChromeBookmarkAdapter implements BookmarkAdapter {
  async getTree(): Promise<BookmarkNode[]> {
    return new Promise((resolve) => {
      chrome.bookmarks.getTree((results: BookmarkNode[]) => {
        resolve(results || []);
      });
    });
  }
  
  async getBookmarks(parentId: string): Promise<BookmarkNode[]> {
    return new Promise((resolve) => {
      chrome.bookmarks.getChildren(parentId, (results: BookmarkNode[]) => {
        resolve(results || []);
      });
    });
  }
  
  async createBookmark(bookmark: { title: string; url?: string; parentId?: string }): Promise<BookmarkNode> {
    return new Promise((resolve, reject) => {
      chrome.bookmarks.create(bookmark, (result: BookmarkNode) => {
        if (chrome.runtime.lastError) {
          reject(chrome.runtime.lastError);
        } else {
          resolve(result);
        }
      });
    });
  }
  
  async updateBookmark(id: string, changes: { title?: string; url?: string }): Promise<BookmarkNode> {
    return new Promise((resolve, reject) => {
      chrome.bookmarks.update(id, changes, (result: BookmarkNode) => {
        if (chrome.runtime.lastError) {
          reject(chrome.runtime.lastError);
        } else {
          resolve(result);
        }
      });
    });
  }
  
  async deleteBookmark(id: string): Promise<void> {
    return new Promise((resolve, reject) => {
      chrome.bookmarks.remove(id, () => {
        if (chrome.runtime.lastError) {
          reject(chrome.runtime.lastError);
        } else {
          resolve();
        }
      });
    });
  }
  
  async moveBookmark(id: string, newParentId: string): Promise<BookmarkNode> {
    return new Promise((resolve, reject) => {
      chrome.bookmarks.move(id, { parentId: newParentId }, (result: BookmarkNode) => {
        if (chrome.runtime.lastError) {
          reject(chrome.runtime.lastError);
        } else {
          resolve(result);
        }
      });
    });
  }
  
  async searchBookmarks(query: string): Promise<BookmarkNode[]> {
    return new Promise((resolve) => {
      chrome.bookmarks.search(query, (results: BookmarkNode[]) => {
        resolve(results || []);
      });
    });
  }
}

export class ChromeNetworkAdapter {
  async fetch(url: string, options?: RequestInit): Promise<Response> {
    return fetch(url, options);
  }
  
  async get(url: string, headers?: Record<string, string>): Promise<Response> {
    return fetch(url, { headers });
  }
  
  async post(url: string, body: unknown, headers?: Record<string, string>): Promise<Response> {
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body)
    });
  }
  
  async put(url: string, body: unknown, headers?: Record<string, string>): Promise<Response> {
    return fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body)
    });
  }
  
  async delete(url: string, headers?: Record<string, string>): Promise<Response> {
    return fetch(url, { method: 'DELETE', headers });
  }
  
  async head(url: string, headers?: Record<string, string>): Promise<Record<string, string>> {
    const response = await fetch(url, { method: 'HEAD', headers });
    const result: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      result[key] = value;
    });
    return result;
  }
}
