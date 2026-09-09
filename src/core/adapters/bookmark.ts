import type { Bookmark, BookmarkNode } from '../types';
export type { BookmarkNode } from '../types';

export interface BookmarkAdapter {
  getTree(): Promise<BookmarkNode[]>;
  getBookmarks(id: string): Promise<BookmarkNode[]>;
  createBookmark(bookmark: { title: string; url?: string; parentId?: string }): Promise<BookmarkNode>;
  updateBookmark(id: string, changes: { title?: string; url?: string }): Promise<BookmarkNode>;
  deleteBookmark(id: string): Promise<void>;
  moveBookmark(id: string, newParentId: string): Promise<BookmarkNode>;
  searchBookmarks(query: string): Promise<BookmarkNode[]>;
}

export interface BookmarkConverter {
  toCanonical(node: BookmarkNode): Bookmark;
  toPlatform(bookmark: Bookmark): { title: string; url: string; parentId?: string };
}
