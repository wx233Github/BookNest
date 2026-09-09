import type { Platform } from './platform';

export type BookmarkRoot = 'toolbar' | 'other' | 'mobile';

export interface BookmarkBindingState {
  version: number;
  byLocalId: Record<string, string>;
  byStableId: Record<string, string>;
}

export interface Bookmark {
  id: string;
  localId?: string;
  type?: 'bookmark' | 'folder';
  title: string;
  url: string;
  parentId: string | null;
  root?: BookmarkRoot;
  parentPath?: string[];
  children?: Bookmark[];
  createdAt: string;
  modifiedAt: string;
  platform: Platform;
  tags?: string[];
  favicon?: string;
}

export interface BookmarkFolder extends Bookmark {
  children: Bookmark[];
}

export interface BookmarkNode {
  id: string;
  title: string;
  url?: string;
  children?: BookmarkNode[];
  dateAdded?: number;
  dateModified?: number;
}

export type { Platform } from './platform';
