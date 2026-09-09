import type { Bookmark, BookmarkBindingState } from '../types/bookmark';
import type { CompareResult, DiffItem, SyncResult, SyncProgress } from '../types/sync';
import type { StorageAdapter } from '../adapters/storage';
import type { BookmarkAdapter } from '../adapters/bookmark';
import { ManifestManager } from '../webdav/manifest';
import { ConflictResolver } from './conflict-resolver';
import {
  buildBookmarkMatchSignature,
  buildFolderIndex,
  buildLocalBookmarkSnapshot,
  ensureFolderPath,
  isFolderBookmark,
  isLeafBookmark,
  normalizeRemoteBookmarks,
  normalizeBookmarkBindingState,
} from './bookmark-sync-utils';

export class SyncEngine {
  private storage: StorageAdapter;
  private bookmarkAdapter: BookmarkAdapter;
  private manifestManager: ManifestManager;
  private conflictResolver: ConflictResolver;
  private deviceId: string;
  
  constructor(
    storage: StorageAdapter,
    bookmarkAdapter: BookmarkAdapter,
    manifestManager: ManifestManager,
    conflictResolver: ConflictResolver
  ) {
    this.storage = storage;
    this.bookmarkAdapter = bookmarkAdapter;
    this.manifestManager = manifestManager;
    this.conflictResolver = conflictResolver;
    this.deviceId = '';
  }
  
  async initialize(): Promise<void> {
    this.deviceId = await this.storage.getDeviceId();
  }
  
  async compare(): Promise<CompareResult> {
    const localBookmarks = await this.getLocalBookmarks();
    const remoteBookmarks = await this.manifestManager.loadBookmarks();

    if (remoteBookmarks === null) {
      return {
        status: 'remote_missing',
        localCount: localBookmarks.length,
        remoteCount: 0,
        differences: localBookmarks.map((bookmark) => ({
          type: 'added' as const,
          bookmark,
          summary: this.describeDiff('added', bookmark),
        })),
      };
    }

    this.assertBookmarkArray(remoteBookmarks, 'compare');
    const normalizedRemoteBookmarks = normalizeRemoteBookmarks(remoteBookmarks);
    
    const localIds = new Set(localBookmarks.map(b => b.id));
    const remoteById = new Map(normalizedRemoteBookmarks.map(b => [b.id, b]));
    
    const differences: DiffItem[] = [];
    
    for (const local of localBookmarks) {
      const remote = remoteById.get(local.id);
      
      if (!remote) {
        differences.push({
          type: 'added',
          bookmark: local,
          summary: this.describeDiff('added', local)
        });
      } else if (this.hasChanges(local, remote)) {
        differences.push({
          type: 'modified',
          bookmark: local,
          localVersion: local,
          remoteVersion: remote,
          summary: this.describeModification(local, remote)
        });
      }
    }
    
    for (const remote of normalizedRemoteBookmarks) {
      if (!localIds.has(remote.id)) {
        differences.push({
          type: 'deleted',
          bookmark: remote,
          remoteVersion: remote,
          summary: this.describeDiff('deleted', remote)
        });
      }
    }
    
    let status: CompareResult['status'];
    
    if (differences.length === 0) {
      status = 'in_sync';
    } else if (differences.every(d => d.type === 'added')) {
      status = 'local_ahead';
    } else if (differences.every(d => d.type === 'deleted')) {
      status = 'remote_ahead';
    } else {
      status = 'conflict';
    }
    
    return {
      status,
      localCount: localBookmarks.length,
      remoteCount: normalizedRemoteBookmarks.length,
      differences
    };
  }
  
  private hasChanges(local: Bookmark, remote: Bookmark): boolean {
    if ((local.type ?? 'bookmark') !== (remote.type ?? 'bookmark')) {
      return true;
    }

    if (local.title !== remote.title || local.parentId !== remote.parentId) {
      return true;
    }

    if ((local.type ?? 'bookmark') === 'folder') {
      return false;
    }

    return (
      local.url !== remote.url
    );
  }

  private describeDiff(type: 'added' | 'deleted', bookmark: Bookmark): string {
    const noun = (bookmark.type ?? 'bookmark') === 'folder' ? '文件夹' : '书签';
    return type === 'added' ? `新增${noun}：${bookmark.title}` : `远端缺少${noun}：${bookmark.title}`;
  }

  private describeModification(local: Bookmark, remote: Bookmark): string {
    const isFolder = (local.type ?? 'bookmark') === 'folder' || (remote.type ?? 'bookmark') === 'folder';
    const changes: string[] = [];

    if ((local.type ?? 'bookmark') !== (remote.type ?? 'bookmark')) {
      changes.push('节点类型变更');
    }
    if (local.title !== remote.title) {
      changes.push('标题已修改');
    }
    if (local.parentId !== remote.parentId) {
      changes.push(isFolder ? '文件夹位置已变更' : '位置已变更');
    }
    if (!isFolder && local.url !== remote.url) {
      changes.push('链接已修改');
    }

    return changes.length > 0 ? changes.join(' · ') : (isFolder ? '文件夹有更新' : '书签有更新');
  }
  
  async push(): Promise<SyncResult> {
    const localBookmarks = await this.getLocalBookmarks();
    const remoteBookmarks = await this.manifestManager.loadBookmarks();

    if (remoteBookmarks === null) {
      await this.manifestManager.saveBookmarks(localBookmarks);
      await this.updateManifest(localBookmarks.length);

      return {
        success: true,
        pushed: localBookmarks.length,
        pulled: 0,
        conflicts: []
      };
    }

    this.assertBookmarkArray(remoteBookmarks, 'push');
    const normalizedRemoteBookmarks = normalizeRemoteBookmarks(remoteBookmarks);
    
    const conflicts = this.detectConflicts(localBookmarks, normalizedRemoteBookmarks);
    
    if (conflicts.length > 0) {
      const resolved = await this.conflictResolver.resolveAuto(conflicts);
      
      const merged = this.mergeBookmarks(localBookmarks, normalizedRemoteBookmarks, resolved);
      await this.manifestManager.saveBookmarks(merged);
      
      await this.updateManifest(merged.length);
      
      return {
        success: true,
        pushed: localBookmarks.length,
        pulled: 0,
        conflicts
      };
    }
    
    await this.manifestManager.saveBookmarks(localBookmarks);
    await this.updateManifest(localBookmarks.length);
    await this.storage.setLastSyncTime(new Date().toISOString());
    
    return {
      success: true,
      pushed: localBookmarks.length,
      pulled: 0,
      conflicts: []
    };
  }

  async merge(onProgress?: (progress: SyncProgress) => void): Promise<SyncResult> {
    const localBookmarks = await this.getLocalBookmarks();
    const remoteBookmarks = await this.manifestManager.loadBookmarks();

    if (remoteBookmarks === null) {
      await this.manifestManager.saveBookmarks(localBookmarks);
      await this.updateManifest(localBookmarks.length);
      return {
        success: true,
        pushed: localBookmarks.length,
        pulled: 0,
        conflicts: [],
      };
    }

    this.assertBookmarkArray(remoteBookmarks, 'push');
    const normalizedRemoteBookmarks = normalizeRemoteBookmarks(remoteBookmarks);
    const conflicts = this.detectConflicts(localBookmarks, normalizedRemoteBookmarks);
    const resolutions = await this.conflictResolver.resolveAuto(conflicts);
    const merged = this.mergeBookmarks(localBookmarks, normalizedRemoteBookmarks, resolutions);

    await this.manifestManager.saveBookmarks(merged);
    await this.updateManifest(merged.length);
    await this.applyToLocal(merged, onProgress);

    return {
      success: true,
      pushed: merged.length,
      pulled: merged.length,
      conflicts,
    };
  }
  
  async pull(onProgress?: (progress: SyncProgress) => void): Promise<SyncResult> {
    const localBookmarks = await this.getLocalBookmarks();
    const remoteBookmarks = await this.manifestManager.loadBookmarks();

    if (remoteBookmarks === null) {
      throw new Error('云端暂无书签快照，请先上传初始化');
    }

    this.assertBookmarkArray(remoteBookmarks, 'pull');
    const normalizedRemoteBookmarks = normalizeRemoteBookmarks(remoteBookmarks);
    
    const conflicts = this.detectConflicts(normalizedRemoteBookmarks, localBookmarks);
    
    if (conflicts.length > 0) {
      const resolved = await this.conflictResolver.resolveAuto(conflicts);
      
      const merged = this.mergeBookmarks(normalizedRemoteBookmarks, localBookmarks, resolved);
      await this.applyToLocal(merged, onProgress);
      
      return {
        success: true,
        pushed: 0,
        pulled: merged.length,
        conflicts
      };
    }
    
    await this.applyToLocal(normalizedRemoteBookmarks, onProgress);
    await this.storage.setLastSyncTime(new Date().toISOString());
    
    return {
      success: true,
      pushed: 0,
      pulled: normalizedRemoteBookmarks.length,
      conflicts: []
    };
  }
  
  private detectConflicts(local: Bookmark[], remote: Bookmark[]): import('../types/sync').SyncConflict[] {
    const conflicts: import('../types/sync').SyncConflict[] = [];
    const remoteMap = new Map(remote.map(b => [b.id, b]));
    
    for (const localBookmark of local) {
      const remoteBookmark = remoteMap.get(localBookmark.id);
      
      if (!remoteBookmark) continue;

      const typeChanged = (localBookmark.type ?? 'bookmark') !== (remoteBookmark.type ?? 'bookmark');
      const titleChanged = localBookmark.title !== remoteBookmark.title;
      const parentChanged = localBookmark.parentId !== remoteBookmark.parentId;
      const urlChanged = localBookmark.url !== remoteBookmark.url;

      if (!typeChanged && !titleChanged && !parentChanged && !urlChanged) {
        continue;
      }

      const isFolderConflict = (localBookmark.type ?? 'bookmark') === 'folder' || (remoteBookmark.type ?? 'bookmark') === 'folder';
      const conflictType: import('../types/sync').ConflictType = parentChanged && !urlChanged && !titleChanged && !typeChanged
        ? 'moved_different_folder'
        : isFolderConflict
          ? 'folder_modified'
          : 'both_modified';
      
      conflicts.push({
        id: localBookmark.id,
        conflictType,
        localBookmark,
        remoteBookmark
      });
    }
    
    return conflicts;
  }

  private assertBookmarkArray(bookmarks: unknown, operation: 'compare' | 'push' | 'pull'): asserts bookmarks is Bookmark[] {
    if (!Array.isArray(bookmarks)) {
      throw new Error(`云端书签快照格式无效，无法执行${operation}`);
    }
  }
  
  private mergeBookmarks(
    primary: Bookmark[],
    secondary: Bookmark[],
    resolutions: import('../types/sync').ConflictResolution[]
  ): Bookmark[] {
    const resolutionMap = new Map(resolutions.map(r => [r.bookmarkId, r]));
    const primaryMap = new Map(primary.map(b => [b.id, b]));
    
    const merged: Bookmark[] = [];
    
    for (const bookmark of primary) {
      const resolution = resolutionMap.get(bookmark.id);
      
      if (resolution?.action === 'keep_remote') {
        const remoteBookmark = secondary.find(b => b.id === bookmark.id);
        if (remoteBookmark) merged.push(remoteBookmark);
      } else if (resolution?.action === 'merge' && resolution.resolvedBookmark) {
        merged.push(resolution.resolvedBookmark);
      } else {
        merged.push(bookmark);
      }
    }
    
    for (const bookmark of secondary) {
      if (!primaryMap.has(bookmark.id)) {
        merged.push(bookmark);
      }
    }
    
    return merged;
  }
  
  private async getLocalBookmarks(): Promise<Bookmark[]> {
    const tree = await this.bookmarkAdapter.getTree();
    const snapshot = buildLocalBookmarkSnapshot(tree, await this.storage.getLocalBookmarks(), 'chrome');
    await this.storage.setLocalBookmarks(snapshot.bindings as unknown as Record<string, unknown>);
    return snapshot.bookmarks;
  }
  
  private async applyToLocal(bookmarks: Bookmark[], onProgress?: (progress: SyncProgress) => void): Promise<void> {
    const BATCH_SIZE = 50;
    const tree = await this.bookmarkAdapter.getTree();
    const existingBindings = normalizeBookmarkBindingState(await this.storage.getLocalBookmarks());
    const snapshot = buildLocalBookmarkSnapshot(tree, existingBindings as unknown as Record<string, unknown>, 'chrome');
    const folderIndex = buildFolderIndex(tree);
    const localByStableId = new Map(snapshot.bookmarks.map((bookmark) => [bookmark.id, bookmark]));
    const localBySignature = new Map<string, Bookmark[]>();

    for (const bookmark of snapshot.bookmarks) {
      if (isFolderBookmark(bookmark)) {
        continue;
      }

      const signature = buildBookmarkMatchSignature(bookmark);
      const items = localBySignature.get(signature) ?? [];
      items.push(bookmark);
      localBySignature.set(signature, items);
    }

    const nextBindings: BookmarkBindingState = {
      version: snapshot.bindings.version,
      byLocalId: { ...snapshot.bindings.byLocalId },
      byStableId: { ...snapshot.bindings.byStableId },
    };

    const sortedBookmarks = [...bookmarks].sort((a, b) => {
      if (isFolderBookmark(a) && isLeafBookmark(b)) return -1;
      if (isLeafBookmark(a) && isFolderBookmark(b)) return 1;
      const aDepth = a.parentPath?.length ?? 0;
      const bDepth = b.parentPath?.length ?? 0;
      return aDepth - bDepth;
    });

    const total = sortedBookmarks.length;
    onProgress?.({ phase: 'processing', processed: 0, total });

    for (let i = 0; i < sortedBookmarks.length; i += BATCH_SIZE) {
      const batch = sortedBookmarks.slice(i, i + BATCH_SIZE);

      for (const bookmark of batch) {
        let localBookmark = localByStableId.get(bookmark.id);

        if (!localBookmark && isLeafBookmark(bookmark)) {
          const candidates = localBySignature.get(buildBookmarkMatchSignature(bookmark)) ?? [];
          if (candidates.length === 1) {
            localBookmark = candidates[0];
            nextBindings.byStableId[bookmark.id] = localBookmark.localId || localBookmark.id;
            nextBindings.byLocalId[localBookmark.localId || localBookmark.id] = bookmark.id;
          }
        }

        const targetParentId = await ensureFolderPath(
          this.bookmarkAdapter,
          folderIndex,
          bookmark.root ?? 'other',
          bookmark.parentPath ?? [],
        );

        if (isFolderBookmark(bookmark)) {
          if (targetParentId) {
            const ensuredFolderId = await ensureFolderPath(
              this.bookmarkAdapter,
              folderIndex,
              bookmark.root ?? 'other',
              [...(bookmark.parentPath ?? []), bookmark.title],
            );

            if (ensuredFolderId) {
              nextBindings.byStableId[bookmark.id] = ensuredFolderId;
              nextBindings.byLocalId[ensuredFolderId] = bookmark.id;
            }
          }
          continue;
        }

        if (localBookmark?.localId) {
          await this.bookmarkAdapter.updateBookmark(localBookmark.localId, {
            title: bookmark.title,
            url: bookmark.url,
          });

          if (targetParentId && targetParentId !== localBookmark.parentId) {
            await this.bookmarkAdapter.moveBookmark(localBookmark.localId, targetParentId);
          }

          nextBindings.byStableId[bookmark.id] = localBookmark.localId;
          nextBindings.byLocalId[localBookmark.localId] = bookmark.id;
        } else {
          const created = await this.bookmarkAdapter.createBookmark({
            title: bookmark.title,
            url: bookmark.url,
            parentId: targetParentId,
          });
          nextBindings.byStableId[bookmark.id] = created.id;
          nextBindings.byLocalId[created.id] = bookmark.id;
        }
      }

      onProgress?.({ phase: 'processing', processed: Math.min(i + BATCH_SIZE, total), total });
      await new Promise((resolve) => setTimeout(resolve, 0));
    }

    onProgress?.({ phase: 'finalizing', processed: total, total });
    await this.storage.setLocalBookmarks(nextBindings as unknown as Record<string, unknown>);
  }
  
  private async updateManifest(bookmarkCount: number): Promise<void> {
    const manifest = (await this.manifestManager.loadManifest()) ?? {
      version: '1.0',
      schemaVersion: 'v2',
      lastModified: new Date().toISOString(),
      deviceId: this.deviceId,
      devices: [],
      bookmarkCount: 0,
      checksum: ''
    };
    
    manifest.lastModified = new Date().toISOString();
    manifest.schemaVersion = 'v2';
    manifest.bookmarkCount = bookmarkCount;
    
    const existingDeviceIndex = manifest.devices.findIndex(d => d.id === this.deviceId);
    if (existingDeviceIndex >= 0) {
      manifest.devices[existingDeviceIndex].lastSync = new Date().toISOString();
    } else {
      manifest.devices.push({
        id: this.deviceId,
        name: this.deviceId,
        platform: 'chrome',
        lastSync: new Date().toISOString(),
        version: '1.0.0'
      });
    }
    
    await this.manifestManager.saveManifest(manifest);
    await this.storage.setLastSyncTime(new Date().toISOString());
  }
}
