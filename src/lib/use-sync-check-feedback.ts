import { useCallback, useEffect, useRef, useState } from 'react';

/** 「检查同步状态」成功反馈的停留时长：够读完一句，又不至于和绿色结论块永久叠在一起。 */
export const SYNC_CHECK_SUCCESS_HOLD_MS = 2000;
/** 检查按钮转圈的最短时长：请求常比一转还快，直接切成功会让图标在半圈处瞬断。 */
export const SYNC_CHECK_MIN_SPIN_MS = 700;

export type SyncCheckState = 'idle' | 'checking' | 'success' | 'error';

/**
 * 一次检查的归属结果：
 * - ok / error 属于本次调用，调用方应据此弹成功或失败提示；
 * - busy 表示这次调用没有拿到结论（上一次还没结束、已被更晚的检查取代、或组件已卸载），
 *   调用方不得据此报「成功」，否则用户会看到一次根本没发生的成功提示。
 */
export type SyncCheckOutcome = 'ok' | 'error' | 'busy';

/**
 * 「检查同步 / 刷新」四态反馈状态机。
 *
 * 转圈至少持续 {@link SYNC_CHECK_MIN_SPIN_MS}（保证动画走完，不会闪一下就跳成功），
 * 成功后停留 {@link SYNC_CHECK_SUCCESS_HOLD_MS} 再归位，失败进入 error 态。
 *
 * popup 与 options 共用同一份实现：同一个「检查同步」在两处各写一遍时，
 * 改一处、漏一处就会一边修好一边继续闪，这个 hook 就是为消除这种漂移而存在。
 *
 * 取消安全：reset() 或组件卸载时，若正卡在「最短转圈」的等待里，会立即 resolve 那个
 * Promise（否则 runCheck 的 await 会永远悬空）；同时用 runId 作废旧一次检查，避免旧结果
 * 迟到后把新状态覆盖掉。
 *
 * @param run 真正的刷新动作（可返回 Promise；抛错视为失败）
 * @param onError 失败回调（例如打印日志），可选
 * @returns state 当前状态；runCheck 触发一次检查并 resolve 为 {@link SyncCheckOutcome}；reset 立即归位
 */
export function useSyncCheckFeedback(
  run: () => Promise<void> | void,
  onError?: (error: unknown) => void
) {
  const [state, setState] = useState<SyncCheckState>('idle');
  const holdTimerRef = useRef<number | null>(null);
  const spinTimerRef = useRef<number | null>(null);
  const pendingResolveRef = useRef<(() => void) | null>(null);
  const runIdRef = useRef(0);
  const checkingRef = useRef(false);
  // 初始为 false：挂载前（含首次渲染期间的同步调用）不得写状态，由下方 effect 置为 true
  const mountedRef = useRef(false);
  const runRef = useRef(run);
  const onErrorRef = useRef(onError);
  runRef.current = run;
  onErrorRef.current = onError;

  const clearPending = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (spinTimerRef.current !== null) {
      window.clearTimeout(spinTimerRef.current);
      spinTimerRef.current = null;
    }
    if (pendingResolveRef.current) {
      const resolve = pendingResolveRef.current;
      pendingResolveRef.current = null;
      resolve();
    }
  }, []);

  const reset = useCallback(() => {
    // 作废进行中的检查，并释放可能悬挂的最短转圈等待
    runIdRef.current += 1;
    checkingRef.current = false;
    clearPending();
    if (mountedRef.current) setState('idle');
  }, [clearPending]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearPending();
    };
  }, [clearPending]);

  /** 补足最短转圈时间；返回的 Promise 在超时或被打断时都会 resolve，不会悬挂。 */
  const waitForMinSpin = useCallback(
    (ms: number) =>
      new Promise<void>((resolve) => {
        pendingResolveRef.current = resolve;
        spinTimerRef.current = window.setTimeout(() => {
          spinTimerRef.current = null;
          if (pendingResolveRef.current) {
            pendingResolveRef.current = null;
            resolve();
          }
        }, ms);
      }),
    []
  );

  const runCheck = useCallback(async (): Promise<SyncCheckOutcome> => {
    // 防重入：上一次检查还没结束（尤其是按钮仍可点时双击）就不再触发，避免
    // 第二次 run 被调用方的 `if (loading) return` 空转后仍被当作「成功」。
    if (checkingRef.current) return 'busy';
    checkingRef.current = true;
    try {
      clearPending();
      const runId = ++runIdRef.current;
      setState('checking');
      const startedAt = Date.now();
      let ok = true;
      try {
        await runRef.current();
      } catch (error) {
        ok = false;
        onErrorRef.current?.(error);
      }
      // 已被更晚的 runCheck 或 reset 取消：放弃本次结果，不写入状态
      if (runId !== runIdRef.current) return 'busy';
      const remaining = SYNC_CHECK_MIN_SPIN_MS - (Date.now() - startedAt);
      if (remaining > 0) {
        await waitForMinSpin(remaining);
        spinTimerRef.current = null;
      }
      if (runId !== runIdRef.current) return 'busy';
      if (!mountedRef.current) return 'busy';
      if (!ok) {
        setState('error');
        return 'error';
      }
      setState('success');
      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        if (mountedRef.current && runId === runIdRef.current) setState('idle');
      }, SYNC_CHECK_SUCCESS_HOLD_MS);
      return 'ok';
    } finally {
      checkingRef.current = false;
    }
  }, [clearPending, waitForMinSpin]);

  return { state, runCheck, reset };
}
