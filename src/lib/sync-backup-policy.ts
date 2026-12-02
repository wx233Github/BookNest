/** 只要还有差异就先备份：参数只看差异条数，页面里那份 dashboard 比对也能直接复用 */
export const shouldCreateSyncBackup = (compare: { differences: unknown[] }): boolean => compare.differences.length > 0;
