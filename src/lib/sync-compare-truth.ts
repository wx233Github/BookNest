import type { DashboardData } from '@/lib/dashboard-types';

/**
 * 同步成功后的比对结果：两端内容已被写成同一份，这是确定性事实。
 *
 * 只把 status 改成 in_sync 而保留同步前的云端数字，界面就会出现
 * 「142/142 → 142/143 → 142/142」的抖动——一次同步渲染出三种数字。
 */
export const applyPostSyncCompareTruth = (
  compare: DashboardData['compare'],
  localBookmarkCount?: number,
): DashboardData['compare'] => ({
  ...compare,
  status: 'in_sync',
  differences: [],
  ...(typeof localBookmarkCount === 'number' ? { remoteBookmarkCount: localBookmarkCount } : {}),
  ...(compare.remoteManifest && typeof localBookmarkCount === 'number'
    ? { remoteManifest: { ...compare.remoteManifest, bookmarkCount: localBookmarkCount } }
    : {}),
});
