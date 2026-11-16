import type { BookmarkAdapter, BookmarkNode } from '../../core/adapters/bookmark';
import { BaseStorageAdapter } from '../../core/adapters/storage-adapter-base';

export class FirefoxStorageAdapter extends BaseStorageAdapter {
  constructor() {
    super({
      read: (keys) => browser.storage.local.get(keys) as Promise<Record<string, unknown>>,
      write: (values) => browser.storage.local.set(values),
      clear: () => browser.storage.local.clear(),
      devicePrefix: 'firefox',
    });
  }
}

export class FirefoxBookmarkAdapter implements BookmarkAdapter {
  async getTree(): Promise<BookmarkNode[]> {
    const tree = await browser.bookmarks.getTree();
    return tree || [];
  }
  
  async getBookmarks(parentId: string): Promise<BookmarkNode[]> {
    const children = await browser.bookmarks.getChildren(parentId);
    return children || [];
  }
  
  async createBookmark(bookmark: { title: string; url?: string; parentId?: string }): Promise<BookmarkNode> {
    const result = await browser.bookmarks.create(bookmark);
    return result;
  }
  
  async updateBookmark(id: string, changes: { title?: string; url?: string }): Promise<BookmarkNode> {
    const result = await browser.bookmarks.update(id, changes);
    return result;
  }
  
  async deleteBookmark(id: string): Promise<void> {
    await browser.bookmarks.remove(id);
  }
  
  async moveBookmark(id: string, newParentId: string): Promise<BookmarkNode> {
    const result = await browser.bookmarks.move(id, { parentId: newParentId });
    return result;
  }
  
  async searchBookmarks(query: string): Promise<BookmarkNode[]> {
    const results = await browser.bookmarks.search(query);
    return results || [];
  }
}

export class FirefoxNetworkAdapter {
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
