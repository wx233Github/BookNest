import type { Bookmark } from '../types/bookmark';

/**
 * 书签集合的指纹，用于判断「两边内容有没有变」。
 *
 * 只算内容字段：createdAt / modifiedAt 在缺原始时间时会退化成 new Date()，
 * 把它们算进来会让同一份书签每次算出不同的指纹，跳过下载的优化就永远命中不了。
 */
export const computeBookmarksChecksum = (bookmarks: Bookmark[]): string => {
  const signature = bookmarks
    .map((bookmark) => [
      bookmark.id,
      bookmark.type ?? 'bookmark',
      // root 必须算进去：书签从书签栏移到移动设备书签，内容完全一样但已不是同一棵树
      bookmark.root ?? 'other',
      bookmark.title,
      bookmark.url ?? '',
      (bookmark.parentPath ?? []).join('/'),
    ].join('\u0001'))
    .sort()
    .join('\u0002');

  let hash = 0;
  for (let i = 0; i < signature.length; i += 1) {
    hash = ((hash << 5) - hash + signature.charCodeAt(i)) & 0xffffffff;
  }

  return (hash >>> 0).toString(16);
};
