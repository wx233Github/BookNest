import type { Bookmark } from '../types/bookmark';
import type { CompareResult, DiffItem, SyncManifest, SyncResult, SyncChangeSummary, SyncProgress } from '../types/sync';
import type { StorageAdapter } from '../adapters/storage';
import type { BookmarkAdapter } from '../adapters/bookmark';
import { ManifestManager } from '../webdav/manifest';
import { ConflictResolver } from './conflict-resolver';
import {
  buildLocalBookmarkSnapshot,
  canonicalizeBookmarks,
  isLeafBookmark,
  normalizeRemoteBookmarks,
} from './bookmark-sync-utils';
import { applySnapshotToLocal, type SnapshotApplyOptions } from './bookmark-snapshot-apply';
import { mergeWithBaseline, resolveBaselineForRemote, sameBookmark, type SyncBaseline } from './sync-baseline';
import { checkSyncSafety, SyncSafetyError } from './sync-safety';
import { computeBookmarksChecksum } from './bookmark-checksum';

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
  
  /**
   * 比对本地与云端。
   *
   * manifest 可由调用方传入：判断「云端快照是否变过」本来就先读了它，
   * 再读一次只是白白多一个往返。local 同理，用于复用调用方已算好的本地快照。
   */
  async compare(options?: { manifest?: SyncManifest | null; local?: Bookmark[]; remote?: Bookmark[] | null }): Promise<CompareResult> {
    const [localBookmarks, remoteBookmarks, manifest] = await Promise.all([
      options?.local ? Promise.resolve(options.local) : this.getLocalBookmarks(),
      // 复用调用方已拿到的云端快照（云端未变时省掉整份下载）；显式传 null 表示云端确实没有
      options?.remote !== undefined ? Promise.resolve(options.remote) : this.manifestManager.loadBookmarks(),
      options?.manifest !== undefined ? Promise.resolve(options.manifest) : this.loadRemoteManifest(),
    ]);
    const baseline = await this.loadBaseline().catch(() => null);

    if (remoteBookmarks === null) {
      return {
        status: 'remote_missing',
        localCount: localBookmarks.length,
        remoteCount: 0,
        localBookmarkCount: localBookmarks.filter(isLeafBookmark).length,
        remoteBookmarkCount: 0,
        differences: localBookmarks.map((bookmark) => ({
          type: 'added' as const,
          bookmark,
          summary: this.describeDiff(bookmark),
        })),
        remoteManifest: manifest,
      };
    }

    this.assertBookmarkArray(remoteBookmarks, 'compare');
    const normalizedRemoteBookmarks = normalizeRemoteBookmarks(remoteBookmarks);

    const differences = this.diffSnapshots(localBookmarks, normalizedRemoteBookmarks, baseline?.bookmarks ?? []);

    // 状态由「哪一侧改动」汇总，而不是只看类型：全是本地改动→待上传，全是云端改动→待下载，
    // 有任何一侧都动（或两侧混合）→才需要合并。
    const sideOf = (item: DiffItem): 'local' | 'remote' | 'both' =>
      item.side ?? (item.type === 'deleted' ? (item.deletedLocally ? 'local' : 'remote') : 'local');
    const sides = differences.map(sideOf);
    let status: CompareResult['status'];
    if (differences.length === 0) {
      status = 'in_sync';
    } else if (sides.every((side) => side === 'local')) {
      status = 'local_ahead';
    } else if (sides.every((side) => side === 'remote')) {
      status = 'remote_ahead';
    } else {
      status = 'conflict';
    }

    return {
      status,
      remoteManifest: manifest,
      localCount: localBookmarks.length,
      remoteCount: normalizedRemoteBookmarks.length,
      localBookmarkCount: localBookmarks.filter(isLeafBookmark).length,
      remoteBookmarkCount: normalizedRemoteBookmarks.filter(isLeafBookmark).length,
      differences
    };
  }

  /**
   * 两侧快照的差异明细（不含状态汇总）。
   *
   * baselineBookmarks 传空数组表示没有共同祖先：所有 side 按「无基线」规则判。
   * push/pull 只需按 type 统计摘要、不读基线，复用这一份匹配口径，避免把
   * id/localId + 内容指纹 + 跨类型拆解这一套逻辑抄成第二份。
   */
  private diffSnapshots(localBookmarks: Bookmark[], remoteBookmarks: Bookmark[], baselineBookmarks: Bookmark[]): DiffItem[] {
    // 同一条书签在不同来源标识不稳定：本地快照存稳定 uuid（id），云端条目可能是另一个 uuid + 本地 id（localId）。
    // 用「id + localId」双键匹配，避免把同一书签误判成「云端独有」。
    const keysOf = (bookmark: Bookmark): string[] => [bookmark.id, bookmark.localId].filter((value): value is string => Boolean(value));
    const baselineKeys = new Set(baselineBookmarks.flatMap(keysOf));
    const localKeys = new Set(localBookmarks.flatMap(keysOf));
    // 基线内容按双键索引：判断「哪一侧改过」要看内容，而不能只看键是否存在
    const baselineByKey = new Map<string, Bookmark>();
    for (const bookmark of baselineBookmarks) {
      for (const key of keysOf(bookmark)) baselineByKey.set(key, bookmark);
    }
    const findBaseline = (bookmark: Bookmark): Bookmark | undefined => {
      for (const key of keysOf(bookmark)) {
        const hit = baselineByKey.get(key);
        if (hit) return hit;
      }
      return undefined;
    };
    const remoteByKey = new Map<string, Bookmark>();
    // 同一位置、同名（书签再带上链接）的内容指纹：id 对不上时用它兜底匹配，
    // 避免「本地确实有这个文件夹/书签、只是 id 换了」被误报成「本地已删除 + 本地新增」。
    const contentKeyOf = (bookmark: Bookmark): string => [
      bookmark.type ?? 'bookmark',
      bookmark.root ?? 'other',
      (bookmark.parentPath ?? []).join('\u0001'),
      bookmark.title,
      bookmark.type === 'folder' ? '' : bookmark.url ?? '',
    ].join('\u0002');
    const remoteByContent = new Map<string, Bookmark>();
    for (const bookmark of remoteBookmarks) {
      for (const key of keysOf(bookmark)) remoteByKey.set(key, bookmark);
      remoteByContent.set(contentKeyOf(bookmark), bookmark);
    }
    const localContentKeys = new Set(localBookmarks.map(contentKeyOf));
    const findRemote = (bookmark: Bookmark): Bookmark | undefined => {
      const type = bookmark.type ?? 'bookmark';
      const sameType = (hit: Bookmark | undefined) => (hit && (hit.type ?? 'bookmark') === type ? hit : undefined);
      // 1) 同类型 + id/localId 命中
      for (const key of keysOf(bookmark)) {
        const hit = sameType(remoteByKey.get(key));
        if (hit) return hit;
      }
      // 2) 同类型 + 内容指纹命中（id 变了但位置/名称没变）
      const byContent = sameType(remoteByContent.get(contentKeyOf(bookmark)));
      if (byContent) return byContent;
      // 3) 只剩「同键不同类」这一种：交给上层按跨类型拆解处理
      for (const key of keysOf(bookmark)) {
        const hit = remoteByKey.get(key);
        if (hit) return hit;
      }
      return undefined;
    };
    const remoteMatchesBaseline = (bookmark: Bookmark): boolean => keysOf(bookmark).some((key) => baselineKeys.has(key));
    const remoteExistsLocal = (bookmark: Bookmark): boolean =>
      keysOf(bookmark).some((key) => localKeys.has(key)) || localContentKeys.has(contentKeyOf(bookmark));

    const differences: DiffItem[] = [];
    // 被「跨类型同键」拆解消费掉的远端条目，避免远端循环再把它们算一次
    const consumedRemoteKeys = new Set<string>();

    for (const local of localBookmarks) {
      const remote = findRemote(local);

      if (!remote) {
        // 本地有、云端没有：基线里也没有→本地新增；基线有且本地没变→云端删除；基线有但本地改了→两边都动
        const base = findBaseline(local);
        const side: 'local' | 'remote' | 'both' = !base ? 'local' : sameBookmark(base, local) ? 'remote' : 'both';
        const summary =
          side === 'remote'
            ? '云端已删除，本地仍保留'
            : side === 'both'
              ? '本地已修改、云端已删除'
              : this.describeDiff(local);
        differences.push({ type: 'added', bookmark: local, side, summary });
      } else if ((local.type ?? 'bookmark') !== (remote.type ?? 'bookmark')) {
        // 同一 id/localId 却一个是文件夹一个是书签：它们并不是同一个节点。
        // 若按「已修改」处理会变成假的冲突（用户在浏览器里新增/移动书签却提示「合并」）。
        // 拆成「本地新增该书签 + 云端这个文件夹已删除」，方向即本地改动（上传）。
        differences.push({ type: 'added', bookmark: local, summary: this.describeDiff(local) });
        const deletedLocally = remoteMatchesBaseline(remote);
        differences.push({
          type: 'deleted',
          bookmark: remote,
          remoteVersion: remote,
          deletedLocally,
          summary: deletedLocally
            ? `本地已删除，云端仍保留；${this.describePath(remote)}`
            : this.describeDiff(remote)
        });
        for (const key of keysOf(remote)) consumedRemoteKeys.add(key);
      } else if (this.hasChanges(local, remote)) {
        // 三向判断：以基线为祖先，看本地/云端各自改没改。只有本地改→上传，只有云端改→下载，
        // 两侧都改→才合并。以前不区分、一律当冲突，才会把「本地改名/移动」误报成「合并」。
        const base = findBaseline(local);
        const localChanged = base ? !sameBookmark(base, local) : true;
        const remoteChanged = base ? !sameBookmark(base, remote) : true;
        const side: 'local' | 'remote' | 'both' = !base
          ? 'both'
          : localChanged && remoteChanged
            ? 'both'
            : localChanged
              ? 'local'
              : remoteChanged
                ? 'remote'
                : 'both';
        differences.push({
          type: 'modified',
          bookmark: local,
          localVersion: local,
          remoteVersion: remote,
          side,
          summary: this.describeModification(local, remote)
        });
      }
    }

    for (const remote of remoteBookmarks) {
      if (keysOf(remote).some((key) => consumedRemoteKeys.has(key))) continue;
      if (!remoteExistsLocal(remote)) {
        // 云端有、本地没有：基线里也没有→云端新增；基线有且云端没变→本地删除；基线有但云端改了→两边都动
        const base = findBaseline(remote);
        const side: 'local' | 'remote' | 'both' = !base ? 'remote' : sameBookmark(base, remote) ? 'local' : 'both';
        // 只有「云端没变、本地删了」才算纯本地删除；云端也改过的属于「两边都动」，不再标成本地删除
        const deletedLocally = side === 'local';
        const summary =
          side === 'both'
            ? `本地已删除、云端已修改；${this.describePath(remote)}`
            : side === 'local'
              ? `本地已删除，云端仍保留；${this.describePath(remote)}`
              : this.describeDiff(remote);
        differences.push({
          type: 'deleted',
          bookmark: remote,
          remoteVersion: remote,
          deletedLocally,
          side,
          summary
        });
      }
    }

    return differences;
  }
  
  /** 云端 manifest（很小）：用来判断云端快照是否变过，避免每次都下载整份快照 */
  async loadRemoteManifest(): Promise<SyncManifest | null> {
    return this.manifestManager.loadManifest().catch(() => null);
  }

  /**
   * 读取并归一化云端书签快照（供缓存复用：云端未变时下次比对不必再下载整份）。
   * 云端还没有快照时返回 null。
   */
  async loadRemoteBookmarks(): Promise<Bookmark[] | null> {
    const raw = await this.manifestManager.loadBookmarks();
    return raw ? normalizeRemoteBookmarks(raw) : null;
  }

  /**
   * 本地快照与内容指纹一次取回。
   *
   * 首屏既要指纹（判断能否复用上次比对）又要书签本身（万一要真比对），
   * 分两次拿会把整棵树走两遍，在手机上这一遍就是上百毫秒。
   */
  async getLocalState(): Promise<{ bookmarks: Bookmark[]; checksum: string }> {
    const bookmarks = await this.getLocalBookmarks();
    return { bookmarks, checksum: computeBookmarksChecksum(bookmarks) };
  }

  /** 比较所在位置用父路径而不是父 id：不同设备的父文件夹 id 本来就不一样，用 id 比会误报「位置变更」 */
  private sameParentPath(local: Bookmark, remote: Bookmark): boolean {
    const localPath = (local.parentPath ?? []).join('\u0001');
    const remotePath = (remote.parentPath ?? []).join('\u0001');
    return localPath === remotePath;
  }

  private hasChanges(local: Bookmark, remote: Bookmark): boolean {
    if ((local.type ?? 'bookmark') !== (remote.type ?? 'bookmark')) {
      return true;
    }

    if (local.title !== remote.title || !this.sameParentPath(local, remote)) {
      return true;
    }

    if ((local.type ?? 'bookmark') === 'folder') {
      return false;
    }

    return (
      local.url !== remote.url
    );
  }

  /** 位置短语：根目录 / 「EVE / 游戏」 */
  private describePath(bookmark: Bookmark): string {
    const path = bookmark.parentPath ?? [];
    return path.length > 0 ? `「${path.join(' / ')}」` : '根目录';
  }

  private describeDiff(bookmark: Bookmark): string {
    return `位置：${this.describePath(bookmark)}`;
  }

  /**
   * 把「改了什么」说成人话：带上改动前后的内容，而不是只给一个「已修改」。
   * local 是当前本地版本，remote 是云端版本，统一表述为「云端 → 本地」的变化。
   */
  private describeModification(local: Bookmark, remote: Bookmark): string {
    const isFolder = (local.type ?? 'bookmark') === 'folder' || (remote.type ?? 'bookmark') === 'folder';
    const changes: string[] = [];

    if ((local.type ?? 'bookmark') !== (remote.type ?? 'bookmark')) {
      const toFolder = (local.type ?? 'bookmark') === 'folder';
      changes.push(toFolder ? '云端是书签，本地已改为文件夹' : '云端是文件夹，本地已改为书签');
    }
    if (local.title !== remote.title) {
      const remoteTitle = remote.title || '（无名称）';
      const localTitle = local.title || '（无名称）';
      changes.push(`${isFolder ? '文件夹名' : '名称'}由「${remoteTitle}」改为「${localTitle}」`);
    }
    let moved = false;
    if (!this.sameParentPath(local, remote)) {
      changes.push(`移动至${this.describePath(local)}`);
      moved = true;
    }
    if (!isFolder && local.url !== remote.url) {
      changes.push('链接地址已修改');
    }

    // 移动文案里已写出目的地，不再重复追加位置
    if (moved) return changes.join('；');
    return changes.length > 0
      ? `${changes.join('；')}；位置：${this.describePath(local)}`
      : `位置：${this.describePath(local)}`;
  }
  
  async push(onProgress?: (progress: SyncProgress) => void): Promise<SyncResult> {
    const localBookmarks = await this.getLocalBookmarks();
    const total = localBookmarks.length;
    onProgress?.({ phase: 'preparing', processed: 0, total });
    const remoteBookmarks = await this.manifestManager.loadBookmarks();

    if (remoteBookmarks === null) {
      await this.manifestManager.saveBookmarks(localBookmarks);
      await this.updateManifest(localBookmarks);
      await this.storage.setLastSyncTime(new Date().toISOString());
      await this.saveBaseline(localBookmarks);

      return {
        success: true,
        pushed: localBookmarks.length,
        pulled: 0,
        conflicts: [],
        summary: {
          uploaded: { added: localBookmarks.length, modified: 0, deleted: 0 },
          downloaded: { added: 0, modified: 0, deleted: 0 },
        },
      };
    }

    this.assertBookmarkArray(remoteBookmarks, 'push');
    const normalizedRemoteBookmarks = normalizeRemoteBookmarks(remoteBookmarks);

    // 方案 B（云端唯一规范树）：上传永远「以本地为准整体覆盖云端」，
    // 云端旧数据里的重复文件夹/两套根不会通过合并再次进入规范树。
    const conflicts = this.detectConflicts(localBookmarks, normalizedRemoteBookmarks);
    // 上传就是拿本地覆盖云端：按 id/localId + 内容指纹统计相对云端新增/更新/删除了多少。
    // 这里不调 compare()：compare 还要读基线做三向判断，而上传摘要只需要两侧快照，
    // 多读两次 storage（基线 + 设置）对每次同步都是白开销。
    const compared = this.diffSnapshots(localBookmarks, normalizedRemoteBookmarks, []);
    const countOf = (type: 'added' | 'modified' | 'deleted') => compared.filter((item) => item.type === type).length;
    const summary: SyncChangeSummary = {
      uploaded: { added: countOf('added'), modified: countOf('modified'), deleted: countOf('deleted') },
      downloaded: { added: 0, modified: 0, deleted: 0 },
    };
    // 上传是一次网络往返，没有可计数的推进：这里只报「开始上传」，
    // 进度条由界面走不确定态动画（以前这里用空转循环假装推进，进度会先蹦到 100% 再停在半路）。
    onProgress?.({ phase: 'processing', processed: 0, total });
    await this.manifestManager.saveBookmarks(localBookmarks);
    await this.updateManifest(localBookmarks);
    await this.storage.setLastSyncTime(new Date().toISOString());
    await this.saveBaseline(localBookmarks);

    return {
      success: true,
      pushed: localBookmarks.length,
      pulled: 0,
      conflicts,
      summary,
      bookmarkCount: localBookmarks.filter((bookmark) => bookmark.url).length,
    };
  }

  async merge(onProgress?: (progress: SyncProgress) => void, options?: { enforceSafety?: boolean }): Promise<SyncResult> {
    // 阶段口径就是真实动作：preparing=读云端快照，processing=上传/写本地，finalizing=收尾。
    // 以前下载整份快照的那几秒里一个进度事件都没有，界面只能卡在第一个阶段上。
    onProgress?.({ phase: 'preparing', processed: 0, total: 0 });
    const localBookmarks = await this.getLocalBookmarks();
    const remoteBookmarks = await this.manifestManager.loadBookmarks();

    if (remoteBookmarks === null) {
      onProgress?.({ phase: 'processing', processed: 0, total: localBookmarks.filter((bookmark) => bookmark.url).length });
      await this.manifestManager.saveBookmarks(localBookmarks);
      await this.updateManifest(localBookmarks);
      await this.saveBaseline(localBookmarks);
      return {
        success: true,
        pushed: localBookmarks.length,
        pulled: 0,
        conflicts: [],
        summary: {
          uploaded: { added: localBookmarks.length, modified: 0, deleted: 0 },
          downloaded: { added: 0, modified: 0, deleted: 0 },
        },
        bookmarkCount: localBookmarks.filter((bookmark) => bookmark.url).length,
      };
    }

    this.assertBookmarkArray(remoteBookmarks, 'push');
    const normalizedRemoteBookmarks = normalizeRemoteBookmarks(remoteBookmarks);

    // 三向合并：以「上次成功同步的基线」为共同祖先，才能识别并传播删除。
    // 没有基线（首次合并）时退回旧的两方并集，避免误删。
    const baseline = await this.loadBaseline();
    let merged: Bookmark[];
    let conflicts: import('../types/sync').SyncConflict[];
    let summary: SyncChangeSummary;

    if (baseline) {
      const outcome = mergeWithBaseline({
        local: localBookmarks,
        remote: normalizedRemoteBookmarks,
        baseline: baseline.bookmarks,
      });
      // 安全保护必须按「云端/本地的删除与新增」总量判断：基线法会先把删除写到云端，
      // 本地净变化可能是 0，若只看本地前后数量，误删云端就绕过了保护。
      if (options?.enforceSafety) {
        const check = checkSyncSafety({
          beforeCount: baseline.bookmarks.length,
          deletions: outcome.deletedRemotely + outcome.deletedLocally,
          additions: outcome.addedLocally + outcome.addedRemotely,
        });
        if (check.blocked) throw new SyncSafetyError(check);
      }
      merged = canonicalizeBookmarks(outcome.bookmarks);
      conflicts = outcome.conflicts;
      summary = {
        uploaded: {
          added: outcome.addedLocally,
          modified: outcome.modifiedLocally,
          deleted: outcome.deletedRemotely,
        },
        downloaded: {
          added: outcome.addedRemotely,
          modified: outcome.modifiedRemotely,
          deleted: outcome.deletedLocally,
        },
      };
    } else {
      conflicts = this.detectConflicts(localBookmarks, normalizedRemoteBookmarks);
      const resolutions = await this.conflictResolver.resolveAuto(conflicts);
      merged = this.mergeBookmarks(localBookmarks, normalizedRemoteBookmarks, resolutions);
      const localIds = new Set(localBookmarks.map((bookmark) => bookmark.id));
      const remoteIds = new Set(normalizedRemoteBookmarks.map((bookmark) => bookmark.id));
      // 没有基线时只能按「哪边独有」判新增；冲突按实际胜出方归方向：
      // keep_remote 是云端版本落到本地，其余（keep_local / merge）都是把本地版本写到云端。
      const remoteWon = resolutions.filter((resolution) => resolution.action === 'keep_remote').length;
      summary = {
        uploaded: {
          added: localBookmarks.filter((bookmark) => !remoteIds.has(bookmark.id)).length,
          modified: conflicts.length - remoteWon,
          deleted: 0,
        },
        downloaded: {
          added: normalizedRemoteBookmarks.filter((bookmark) => !localIds.has(bookmark.id)).length,
          modified: remoteWon,
          deleted: 0,
        },
      };
    }

    // 合并结果算出来了：先把总数告诉界面（此时还在上传，进度条仍是不确定态）
    onProgress?.({ phase: 'preparing', processed: 0, total: merged.length });
    // 上传合并结果也是「写入」阶段；总数用纯书签口径，和卡片上的本地/云端数字一致
    const mergedBookmarkCount = merged.filter((bookmark) => bookmark.url).length;
    onProgress?.({ phase: 'processing', processed: 0, total: mergedBookmarkCount });
    await this.manifestManager.saveBookmarks(merged);
    await this.updateManifest(merged);
    await this.applyToLocal(merged, onProgress, 'merge', {
      deleteMissing: Boolean(baseline),
      // 有基线时安全阈值已在上面按基线口径校验过，避免二次按本地净变化误判。
      enforceSafety: Boolean(options?.enforceSafety) && !baseline,
    });
    await this.saveBaseline(merged);

    return {
      success: true,
      pushed: merged.length,
      pulled: merged.length,
      conflicts,
      summary,
      bookmarkCount: mergedBookmarkCount,
    };
  }
  
  async pull(onProgress?: (progress: SyncProgress) => void, options?: { enforceSafety?: boolean }): Promise<SyncResult> {
    const localBookmarks = await this.getLocalBookmarks();
    const remoteBookmarks = await this.manifestManager.loadBookmarks();

    if (remoteBookmarks === null) {
      throw new Error('云端暂无书签快照，请先上传初始化');
    }

    this.assertBookmarkArray(remoteBookmarks, 'pull');
    const normalizedRemoteBookmarks = normalizeRemoteBookmarks(remoteBookmarks);

    // 方案 B（云端唯一规范树）：下载到本地永远是「以云端为准整体重建」，
    // 不再把本地独有条目合并回本地结果，否则上一次错误同步留下的两套根会再次混进来。
    const conflicts = this.detectConflicts(normalizedRemoteBookmarks, localBookmarks);
    // 下载是拿云端重建本地：本地有云端没有=新增到本地、云端有本地没有=从本地删除。
    // 同样不调 compare()，避免为了日志多读一次基线。
    const compared = this.diffSnapshots(localBookmarks, normalizedRemoteBookmarks, []);
    const countOf = (type: 'added' | 'modified' | 'deleted') => compared.filter((item) => item.type === type).length;
    const summary: SyncChangeSummary = {
      uploaded: { added: 0, modified: 0, deleted: 0 },
      downloaded: { added: countOf('deleted'), modified: countOf('modified'), deleted: countOf('added') },
    };
    await this.applyToLocal(normalizedRemoteBookmarks, onProgress, 'mirror', { enforceSafety: options?.enforceSafety });
    await this.storage.setLastSyncTime(new Date().toISOString());
    // 镜像重建后本地条目会被重新创建（id 可能变化），因此以「重建后的真实本地书签」作为基线，
    // 否则下次比对会拿旧 id 对比，误判成云端独有 / 本地新增。
    const rebuiltLocal = await this.getLocalBookmarks();
    await this.updateManifest(rebuiltLocal);
    await this.saveBaseline(rebuiltLocal);
    
    return {
      success: true,
      pushed: 0,
      pulled: normalizedRemoteBookmarks.length,
      conflicts,
      summary,
      bookmarkCount: rebuiltLocal.filter((bookmark) => bookmark.url).length,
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
    const storedBindings = await this.storage.getLocalBookmarks();
    const snapshot = buildLocalBookmarkSnapshot(tree, storedBindings, 'chrome');
    // 只读比较不写 storage：写入会触发页面的 storage 监听，进而再跑一轮远端比对（多两次 WebDAV 往返）
    if (JSON.stringify(storedBindings) !== JSON.stringify(snapshot.bindings)) {
      await this.storage.setLocalBookmarks(snapshot.bindings as unknown as Record<string, unknown>);
    }
    return canonicalizeBookmarks(snapshot.bookmarks);
  }
  
  private async applyToLocal(
    bookmarks: Bookmark[],
    onProgress?: (progress: SyncProgress) => void,
    mode: 'merge' | 'mirror' = 'merge',
    options?: Pick<SnapshotApplyOptions, 'deleteMissing' | 'enforceSafety'>,
  ): Promise<void> {
    await applySnapshotToLocal({
      bookmarkAdapter: this.bookmarkAdapter,
      storage: this.storage,
      bookmarks,
      mode,
      deleteMissing: options?.deleteMissing,
      enforceSafety: options?.enforceSafety,
      onProgress,
    });
  }

  /** 读取上次成功同步的基线；缺失、格式不对或不属于当前云端时返回 null */
  private async loadBaseline(): Promise<SyncBaseline | null> {
    const raw = await this.storage.getSyncBaseline?.();
    if (!raw) return null;
    const value = raw as unknown as SyncBaseline;
    if (value.version !== 1 || !Array.isArray(value.bookmarks)) return null;
    const settings = await this.storage.getSettings?.().catch(() => null);
    return resolveBaselineForRemote(value, settings?.webdav?.baseUrl);
  }

  /** 每次成功同步后写回基线，供下次三向合并识别删除 */
  private async saveBaseline(bookmarks: Bookmark[]): Promise<void> {
    if (!this.storage.setSyncBaseline) return;
    const settings = await this.storage.getSettings?.().catch(() => null);
    const baseline: SyncBaseline = {
      version: 1,
      syncedAt: new Date().toISOString(),
      baseUrl: settings?.webdav?.baseUrl?.trim() || undefined,
      bookmarks: canonicalizeBookmarks(bookmarks),
    };
    await this.storage.setSyncBaseline(baseline as unknown as Record<string, unknown>);
  }

  private async updateManifest(bookmarks: Bookmark[]): Promise<void> {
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
    manifest.bookmarkCount = bookmarks.length;
    // 内容指纹：下一次比对只要发现它没变，就可以跳过整份快照的下载
    manifest.checksum = computeBookmarksChecksum(bookmarks);
    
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
