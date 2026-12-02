import type { Platform } from './platform';

/**
 * 参与同步的书签根。
 *
 * 'menu' 只有 Firefox 有（书签菜单），Chrome 系没有等价根，写入时回退到其他根；
 * 单列一桶是为了不和「其他书签」混成同一棵树——两棵真实根合并会互相覆盖、同路径条目被去重丢掉。
 */
export type BookmarkRoot = 'toolbar' | 'other' | 'mobile' | 'menu';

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
