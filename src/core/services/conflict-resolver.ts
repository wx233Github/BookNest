import type { SyncConflict, ConflictResolution, ConflictResolutionAction } from '../types/sync';
import type { Bookmark } from '../types/bookmark';

export class ConflictResolver {
  private strategy: 'merge' | 'pull_remote' | 'push_local' = 'merge';

  setStrategy(strategy: 'merge' | 'pull_remote' | 'push_local') {
    this.strategy = strategy;
  }

  async resolveAuto(conflicts: SyncConflict[]): Promise<ConflictResolution[]> {
    const resolutions: ConflictResolution[] = [];
    
    for (const conflict of conflicts) {
      const resolution = this.autoResolve(conflict);
      resolutions.push({
        bookmarkId: conflict.id,
        action: resolution.action,
        resolvedBookmark: resolution.resolvedBookmark
      });
    }
    
    return resolutions;
  }
  
  private autoResolve(conflict: SyncConflict): { action: ConflictResolutionAction; resolvedBookmark?: Bookmark } {
    if (this.strategy === 'pull_remote') {
      return { action: 'keep_remote' };
    }

    if (this.strategy === 'push_local') {
      return { action: 'keep_local' };
    }

    const localTime = new Date(conflict.localBookmark.modifiedAt).getTime();
    const remoteTime = new Date(conflict.remoteBookmark.modifiedAt).getTime();

    if (conflict.conflictType === 'moved_different_folder') {
      if (localTime === remoteTime) {
        return { action: 'keep_remote' };
      }

      return localTime > remoteTime ? { action: 'keep_local' } : { action: 'keep_remote' };
    }

    if (conflict.conflictType === 'folder_modified') {
      if (Math.abs(localTime - remoteTime) < 5000) {
        return {
          action: 'merge',
          resolvedBookmark: this.mergeBookmarks(localTime >= remoteTime ? conflict.localBookmark : conflict.remoteBookmark, localTime >= remoteTime ? conflict.remoteBookmark : conflict.localBookmark)
        };
      }

      return localTime > remoteTime ? { action: 'keep_local' } : { action: 'keep_remote' };
    }
    
    if (conflict.conflictType === 'both_modified') {
      if (Math.abs(localTime - remoteTime) < 5000) {
        return {
          action: 'merge',
          resolvedBookmark: this.mergeBookmarks(conflict.localBookmark, conflict.remoteBookmark)
        };
      }
      
      if (localTime > remoteTime) {
        return { action: 'keep_local' };
      }
      
      return { action: 'keep_remote' };
    }
    
    if (conflict.conflictType === 'deleted_remote') {
      return { action: 'keep_local' };
    }
    
    if (conflict.conflictType === 'deleted_local') {
      return { action: 'keep_remote' };
    }
    
    return { action: 'keep_local' };
  }
  
  private mergeBookmarks(local: Bookmark, remote: Bookmark): Bookmark {
    if ((local.type ?? 'bookmark') === 'folder' || (remote.type ?? 'bookmark') === 'folder') {
      const preferred = local.modifiedAt >= remote.modifiedAt ? local : remote;
      return {
        ...preferred,
        type: 'folder',
        url: '',
        title: local.title.length >= remote.title.length ? local.title : remote.title,
        modifiedAt: new Date().toISOString(),
      };
    }

    return {
      ...local,
      title: local.title.length >= remote.title.length ? local.title : remote.title,
      url: local.url || remote.url,
      modifiedAt: new Date().toISOString()
    };
  }
  
  needUserResolution(conflicts: SyncConflict[]): boolean {
    return conflicts.some(c => {
      const localTime = new Date(c.localBookmark.modifiedAt).getTime();
      const remoteTime = new Date(c.remoteBookmark.modifiedAt).getTime();
      return Math.abs(localTime - remoteTime) < 5000 && c.conflictType === 'both_modified';
    });
  }
}
