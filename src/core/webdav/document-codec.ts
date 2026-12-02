import type { Bookmark, BookmarkRoot } from '../types/bookmark';
import type { BackupMetadata } from '../types/backup';
import type { SyncManifest } from '../types/sync';

export interface DecodedDocument<T> {
  value: T;
  repaired: boolean;
  repairReason?: string;
}

export interface BackupDocument {
  version: '1';
  metadata: BackupMetadata;
  bookmarks: Bookmark[];
}

const CURRENT_SCHEMA_VERSION = 'v2' as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function decodeJsonContent(content: string, label: string): DecodedDocument<unknown> {
  let parsed: unknown;

  try {
    parsed = JSON.parse(content) as unknown;
  } catch {
    throw new Error(`${label} 格式无效：不是有效的 JSON`);
  }

  let repaired = false;
  let repairReason: string | undefined;

  for (let depth = 0; depth < 2 && typeof parsed === 'string'; depth += 1) {
    try {
      parsed = JSON.parse(parsed) as unknown;
      repaired = true;
      repairReason = 'double_serialized';
    } catch {
      throw new Error(`${label} 格式无效：检测到字符串包裹内容，但无法继续解析`);
    }
  }

  if (typeof parsed === 'string') {
    throw new Error(`${label} 格式无效：存在超过兼容范围的字符串嵌套`);
  }

  return {
    value: parsed,
    repaired,
    repairReason,
  };
}

const BOOKMARK_ROOTS: readonly BookmarkRoot[] = ['toolbar', 'other', 'mobile', 'menu'];

function isBookmark(value: unknown): value is Bookmark {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.title === 'string'
    && (typeof value.type === 'undefined' || value.type === 'bookmark' || value.type === 'folder')
    && typeof value.url === 'string'
    && (typeof value.parentId === 'string' || value.parentId === null)
    && (typeof value.localId === 'string' || typeof value.localId === 'undefined')
    && (typeof value.root === 'undefined' || BOOKMARK_ROOTS.includes(value.root as BookmarkRoot))
    && (typeof value.parentPath === 'undefined' || (Array.isArray(value.parentPath) && value.parentPath.every((segment) => typeof segment === 'string')))
    && typeof value.createdAt === 'string'
    && typeof value.modifiedAt === 'string'
    && typeof value.platform === 'string';
}

function ensureBookmarkArray(value: unknown, label: string): Bookmark[] {
  if (!Array.isArray(value)) {
    throw new Error(`${label} 格式无效：期望为书签数组`);
  }

  for (const item of value) {
    if (!isBookmark(item)) {
      throw new Error(`${label} 格式无效：书签项缺少必需字段`);
    }
  }

  return value;
}

function normalizeBookmarkNodeArray(value: Bookmark[]): Bookmark[] {
  return value.map((item) => ({
    ...item,
    type: item.type ?? 'bookmark',
    root: item.root,
    parentPath: item.parentPath,
  }));
}

function isDeviceInfo(value: unknown): value is SyncManifest['devices'][number] {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.name === 'string'
    && typeof value.platform === 'string'
    && typeof value.lastSync === 'string'
    && typeof value.version === 'string';
}

function ensureManifest(value: unknown, label: string): SyncManifest {
  if (!isRecord(value)) {
    throw new Error(`${label} 格式无效：期望为 manifest 对象`);
  }

  if (
    typeof value.version !== 'string'
    || (typeof value.schemaVersion !== 'undefined' && value.schemaVersion !== 'v1' && value.schemaVersion !== 'v2')
    || typeof value.lastModified !== 'string'
    || typeof value.deviceId !== 'string'
    || !Array.isArray(value.devices)
    || typeof value.bookmarkCount !== 'number'
    || typeof value.checksum !== 'string'
  ) {
    throw new Error(`${label} 格式无效：缺少 manifest 必需字段`);
  }

  for (const device of value.devices) {
    if (!isDeviceInfo(device)) {
      throw new Error(`${label} 格式无效：devices 中包含非法项`);
    }
  }

  return value as unknown as SyncManifest;
}


function isBackupMetadata(value: unknown): value is BackupMetadata {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.timestamp === 'string'
    && typeof value.bookmarkCount === 'number'
    && typeof value.checksum === 'string'
    && typeof value.deviceId === 'string'
    && (typeof value.label === 'string' || typeof value.label === 'undefined');
}

function normalizeBackupDocument(value: unknown, label: string): BackupDocument {
  if (Array.isArray(value)) {
    const bookmarks = ensureBookmarkArray(value, `${label}（旧备份数组）`);
    return {
      version: '1',
      metadata: {
        id: 'legacy-backup',
        timestamp: new Date(0).toISOString(),
        bookmarkCount: bookmarks.length,
        checksum: '',
        deviceId: 'legacy',
        label: 'legacy-backup',
      },
      bookmarks,
    };
  }

  if (!isRecord(value) || !isBackupMetadata(value.metadata) || !Array.isArray(value.bookmarks)) {
    throw new Error(`${label} 格式无效：期望为 backup 对象或书签数组`);
  }

  const bookmarks = ensureBookmarkArray(value.bookmarks, `${label}.bookmarks`);

  return {
    version: '1',
    metadata: value.metadata,
    bookmarks,
  };
}

export function decodeManifestDocument(content: string): DecodedDocument<SyncManifest> {
  const decoded = decodeJsonContent(content, '云端 manifest');
  return {
    ...decoded,
    value: ensureManifest(decoded.value, '云端 manifest'),
  };
}

export function encodeManifestDocument(manifest: SyncManifest): string {
  return JSON.stringify(ensureManifest({ ...manifest, schemaVersion: CURRENT_SCHEMA_VERSION }, '云端 manifest'), null, 2);
}

export function decodeBookmarksDocument(content: string): DecodedDocument<Bookmark[]> {
  const decoded = decodeJsonContent(content, '云端书签快照');

  if (Array.isArray(decoded.value)) {
    return {
      ...decoded,
      value: normalizeBookmarkNodeArray(ensureBookmarkArray(decoded.value, '云端书签快照')),
    };
  }

  if (isRecord(decoded.value) && Array.isArray(decoded.value.bookmarks)) {
    return {
        ...decoded,
        repaired: true,
        repairReason: decoded.repairReason ?? 'legacy_object_wrapper',
        value: normalizeBookmarkNodeArray(ensureBookmarkArray(decoded.value.bookmarks, '云端书签快照.bookmarks')),
      };
  }

  throw new Error('云端书签快照格式无效：期望为书签数组');
}

export function encodeBookmarksDocument(bookmarks: Bookmark[]): string {
  return JSON.stringify(normalizeBookmarkNodeArray(ensureBookmarkArray(bookmarks, '云端书签快照')), null, 2);
}

export function decodeBackupDocument(content: string, label = '备份快照'): DecodedDocument<BackupDocument> {
  const decoded = decodeJsonContent(content, label);
  const backup = normalizeBackupDocument(decoded.value, label);

  return {
    ...decoded,
    repaired: decoded.repaired || !isRecord(decoded.value) || Array.isArray(decoded.value) || decoded.repairReason === 'legacy_object_wrapper',
    repairReason: decoded.repairReason ?? (Array.isArray(decoded.value) ? 'legacy_backup_array' : undefined),
    value: backup,
  };
}

export function encodeBackupDocument(document: BackupDocument): string {
  const normalized = normalizeBackupDocument(document, '备份快照');
  return JSON.stringify(normalized, null, 2);
}
