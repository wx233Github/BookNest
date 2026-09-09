import type { CompareResult } from '@/core/types/sync';

export const shouldCreateSyncBackup = (compare: CompareResult): boolean => compare.differences.length > 0;
