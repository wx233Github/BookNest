import type { DashboardData } from '@/lib/dashboard-types';

type Difference = DashboardData['compare']['differences'][number];

export const getSyncCenterViewModel = (compare: Pick<DashboardData['compare'], 'status' | 'differences'>) => {
  const localCount = compare.differences.filter((item) => item.type === 'added').length;
  const remoteCount = compare.differences.filter((item) => item.type === 'deleted').length;
  const modifiedCount = compare.differences.filter((item) => item.type === 'modified').length;
  const hasDifferences = compare.differences.length > 0;

  return {
    hasDifferences,
    localCount,
    remoteCount,
    modifiedCount,
    primaryAction: hasDifferences && remoteCount >= localCount ? 'syncPull' : hasDifferences ? 'syncPush' : 'refresh',
} as const;
};

export const getSyncCenterDetailItems = (
  differences: Difference[],
  options: {
    direction: 'all' | 'local' | 'remote';
    nodeType: 'all' | 'bookmark' | 'folder';
    keyword: string;
    limit: number;
  }
) => {
  const keyword = options.keyword.trim().toLowerCase();
  return differences
    .filter((item) => options.direction === 'all' || (options.direction === 'local' ? item.type === 'added' : item.type === 'deleted'))
    .filter((item) => options.nodeType === 'all' || (item.bookmark.type ?? 'bookmark') === options.nodeType)
    .filter((item) => !keyword || item.bookmark.title.toLowerCase().includes(keyword))
    .slice(0, options.limit);
};
