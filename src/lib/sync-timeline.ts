import type { DashboardData } from '@/lib/dashboard-types';

export type SyncTimelineRow = {
  id: string;
  at: string;
  /** 动作：上传 / 下载 / 合并 */
  actionLabel: string;
  /** 本次改动的构成，或数据量 + 耗时 */
  detail: string;
};

const ACTION_LABELS: Record<'push' | 'pull' | 'merge', string> = {
  push: '上传',
  pull: '下载',
  merge: '合并',
};

const formatDuration = (ms: number) => (ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`);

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
      const changes = [
        meta.added ? `新增 ${meta.added}` : '',
        meta.modified ? `更新 ${meta.modified}` : '',
        meta.deleted ? `删除 ${meta.deleted}` : '',
      ].filter(Boolean);
      const detail = changes.length > 0
        ? changes.join(' · ')
        : [
            typeof meta.count === 'number' && meta.count > 0 ? `共 ${meta.count} 项` : '无改动',
            typeof meta.durationMs === 'number' ? `用时 ${formatDuration(meta.durationMs)}` : '',
          ].filter(Boolean).join(' · ');

      return {
        id: log.id,
        at: log.at,
        actionLabel: ACTION_LABELS[meta.action],
        detail,
      };
    });
