import type { DashboardData } from '@/lib/dashboard-types';
import type { ExtensionLogMeta } from '@/lib/logs';
import type { SyncDirectionChanges } from '@/core/types/sync';

export type SyncTimelineRow = {
  id: string;
  at: string;
  /** 动作：上传 / 下载 / 合并 */
  actionLabel: string;
  /** 本次改动的构成，或数据量 */
  detail: string;
};

const ACTION_LABELS: Record<'push' | 'pull' | 'merge', string> = {
  push: '上传',
  pull: '下载',
  merge: '合并',
};

const totalOf = (changes: SyncDirectionChanges) => changes.added + changes.modified + changes.deleted;

/**
 * 从系统日志里挑出同步类记录，供同步中心的「最近同步」时间线使用。
 *
 * 只认带结构化 meta 的记录：普通文案日志（备份、整理、错误）不该出现在同步时间线里，
 * 也不该靠解析中文文案去猜动作。
 */
export const buildSyncTimeline = (logs: DashboardData['logs'], limit = 4): SyncTimelineRow[] =>
  logs
    .filter((log) => log.meta && typeof log.meta.action === 'string' && log.meta.action in ACTION_LABELS)
    .slice(0, Math.max(0, limit))
    .map((log) => {
      const meta = log.meta!;
      // 行内只放方向的量，明细留给系统日志页；行太窄，塞进「新增 10、更新 2」会直接截断
      // 保留期内还有旧结构的日志（只有 added/modified/deleted），按上传方向兜底，不能退化成「无改动」
      const legacy = meta as ExtensionLogMeta & { added?: number; modified?: number; deleted?: number };
      const legacyTotal = (legacy.added ?? 0) + (legacy.modified ?? 0) + (legacy.deleted ?? 0);
      const uploadedTotal = meta.uploaded ? totalOf(meta.uploaded) : legacyTotal;
      const directions = [
        uploadedTotal > 0 ? `上传 ${uploadedTotal}` : '',
        meta.downloaded && totalOf(meta.downloaded) > 0 ? `下载 ${totalOf(meta.downloaded)}` : '',
      ].filter(Boolean);
      const detail = directions.length > 0
        ? directions.join(' · ')
        : typeof meta.count === 'number' && meta.count > 0
          ? `共 ${meta.count} 项`
          : '无改动';

      return {
        id: log.id,
        at: log.at,
        actionLabel: ACTION_LABELS[meta.action],
        detail,
      };
    });
