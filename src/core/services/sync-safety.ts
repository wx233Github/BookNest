/**
 * 同步安全保护（对齐 floccus 的 20% 保护）。
 *
 * 目的：自动同步（无人值守）时，如果这次要删除或新增的书签数量超过基线的 20%，
 * 就暂停执行并让用户手动确认，避免一次配置错误或云端快照异常把本地书签大量删除/灌入。
 *
 * 只拦自动同步：手动点击「上传 / 下载 / 合并同步」属于用户明确操作，不拦。
 */

/** 单次自动同步允许的最大变更比例（百分比） */
export const SYNC_SAFETY_THRESHOLD_PERCENT = 20;

export interface SyncSafetyCheck {
  /** 是否应当拦截本次同步 */
  blocked: boolean;
  /** 本次将删除的数量 */
  deletions: number;
  /** 本次将新增的数量 */
  additions: number;
  /** 变更占基线的比例（取删除、新增中的较大值） */
  ratio: number;
}

/**
 * 计算本次同步的变更是否超过安全阈值。
 * 基线为 0（首次同步）时不做拦截。
 */
export const checkSyncSafety = (params: {
  beforeCount: number;
  deletions: number;
  additions: number;
}): SyncSafetyCheck => {
  const { beforeCount, deletions, additions } = params;
  if (beforeCount <= 0) {
    return { blocked: false, deletions, additions, ratio: 0 };
  }

  const ratio = Math.max(deletions, additions) / beforeCount;
  const blocked = ratio > SYNC_SAFETY_THRESHOLD_PERCENT / 100;
  return { blocked, deletions, additions, ratio };
};

/** 安全保护拦截时抛出的错误，供调用方区分普通同步失败 */
export class SyncSafetyError extends Error {
  readonly check: SyncSafetyCheck;

  constructor(check: SyncSafetyCheck) {
    super(
      `本次同步将删除 ${check.deletions} 项、新增 ${check.additions} 项，超过 ${SYNC_SAFETY_THRESHOLD_PERCENT}% 安全阈值，已暂停。请手动确认后重试。`,
    );
    this.name = 'SyncSafetyError';
    this.check = check;
  }
}
