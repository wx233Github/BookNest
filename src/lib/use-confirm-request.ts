import * as React from 'react';

export type ConfirmRequest<T> = { payload: T | undefined; anchor: HTMLElement };

/**
 * 轻确认弹窗的请求状态。
 *
 * 原先每个确认点都要在页面里各自维护「是否打开 + 锚点元素」两份 state，并在 onOpenChange 里
 * 手动清空；这里把三者收成一个值：调用方只调 open(anchor, payload) 与 close()，
 * 弹窗直接读 anchor / payload / isOpen。
 */
export const useConfirmRequest = <T = void>() => {
  const [request, setRequest] = React.useState<ConfirmRequest<T> | null>(null);

  return React.useMemo(
    () => ({
      request,
      payload: request?.payload,
      anchor: request?.anchor ?? null,
      isOpen: request !== null,
      open: (anchor: HTMLElement, payload?: T) => setRequest({ anchor, payload }),
      close: () => setRequest(null),
    }),
    [request]
  );
};
