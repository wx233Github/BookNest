import * as React from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Check, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { optionsToastText } from '@/lib/app-config';
import {
  createToastEntry,
  enqueueToast,
  resolveToastDurationMs,
  type ToastAction,
  type ToastEntry,
  type ToastInput,
  type ToastTone,
} from '@/lib/toast-queue';

/** 一次操作的结果：成功只报标题，失败统一补「见系统日志」与「重试」 */
export type ToastOutcome = {
  ok: boolean;
  title: string;
  description?: string;
  /** 失败时「重试」按钮的动作；不传则不显示按钮 */
  retry?: () => void;
  /** 失败时「查看日志」按钮的动作；页面没有日志入口时传它，别只留一句「见系统日志」 */
  openLogs?: () => void;
};

type ToastContextValue = {
  /** 弹出一条提示，返回该提示的 id */
  toast: (input: ToastInput) => string;
  /** 按「成功 / 失败」语义弹出提示：失败固定带日志说明与重试入口 */
  notify: (outcome: ToastOutcome) => string;
  dismiss: (id: string) => void;
};

const ToastContext = React.createContext<ToastContextValue | null>(null);

const toneIconMap = {
  success: Check,
  error: AlertCircle,
  info: Info,
} as const;

const toneStyleMap: Record<ToastTone, { icon: string; frame: string }> = {
  success: { icon: 'text-success', frame: 'border-success/30' },
  error: { icon: 'text-destructive', frame: 'border-destructive/30' },
  info: { icon: 'text-muted-foreground', frame: 'border-border' },
};

/**
 * 全局提示层。挂在应用根节点，任何页面都能通过 {@link useToast} 弹出提示。
 * popup 是 360×520 窄窗，顶部无论贴页头都会压住环形同步状态；options 移动端顶部有吸顶标签栏、
 * review 移动端顶部有 32px 页头，toast 压上去都会挡住操作。故移动端统一贴底部安全区之上弹出
 * （options 再抬到浮动保存条之上），桌面（≥lg）仍靠右上角。
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastEntry[]>([]);
  const queueRef = React.useRef<ToastEntry[]>([]);
  const timersRef = React.useRef(new Map<string, number>());
  const seqRef = React.useRef(0);

  const clearTimer = React.useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  const dismiss = React.useCallback(
    (id: string) => {
      clearTimer(id);
      const next = queueRef.current.filter((item) => item.id !== id);
      queueRef.current = next;
      setToasts(next);
    },
    [clearTimer]
  );

  const toast = React.useCallback(
    (input: ToastInput) => {
      seqRef.current += 1;
      const entry = createToastEntry(input, `toast-${seqRef.current}`);
      const next = enqueueToast(queueRef.current, entry);
      const merged = next.find((item) => item.dedupeKey === entry.dedupeKey) ?? entry;
      queueRef.current = next;
      setToasts(next);

      // 合并后的条目沿用原 id，需要重置倒计时
      clearTimer(merged.id);
      const duration = resolveToastDurationMs(merged);
      if (duration > 0) {
        timersRef.current.set(
          merged.id,
          window.setTimeout(() => dismiss(merged.id), duration)
        );
      }
      return merged.id;
    },
    [clearTimer, dismiss]
  );

  React.useEffect(
    () => () => {
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
      timersRef.current.clear();
    },
    []
  );

  const notify = React.useCallback(
    (outcome: ToastOutcome) =>
      outcome.ok
        ? toast({ title: outcome.title, description: outcome.description, tone: 'success' })
        : toast({
            title: outcome.title,
            description: outcome.description ?? optionsToastText.seeLogsHint,
            tone: 'error',
            action: outcome.retry ? { label: optionsToastText.retryLabel, onClick: outcome.retry } : undefined,
            secondaryAction: outcome.openLogs ? { label: optionsToastText.logsLabel, onClick: outcome.openLogs } : undefined,
          }),
    [toast]
  );

  const contextValue = React.useMemo(() => ({ toast, notify, dismiss }), [toast, notify, dismiss]);
  // 移动端统一底部弹出：popup 顶部会压环盘；options 顶部会压吸顶标签栏且底部有浮动保存条；
  // review 顶部会压 32px 页头。options 抬到保存条之上，其余贴安全区。桌面（≥lg）仍右上角。
  const page = typeof document !== 'undefined' ? document.body?.dataset.page : undefined;
  const isPopupPage = page === 'popup';
  const mobileBottom =
    page === 'options'
      ? 'bottom-[calc(76px+env(safe-area-inset-bottom))]'
      : 'bottom-[calc(12px+env(safe-area-inset-bottom))]';

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      {createPortal(
        <div
          className={cn(
            'pointer-events-none fixed inset-x-0 z-[60] flex flex-col items-center gap-2 px-3 lg:inset-x-auto lg:right-6 lg:items-end lg:px-0',
            isPopupPage ? mobileBottom : cn(mobileBottom, 'lg:bottom-auto lg:top-3')
          )}
        >
          {toasts.map((item) => (
            <ToastCard key={item.id} item={item} onDismiss={() => dismiss(item.id)} />
          ))}
        </div>,
        document.body
      )}
    </ToastContext.Provider>
  );
}

function ToastCard({ item, onDismiss }: { item: ToastEntry; onDismiss: () => void }) {
  const Icon = toneIconMap[item.tone];
  const style = toneStyleMap[item.tone];

  return (
    <div
      role={item.tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'pointer-events-auto flex w-full max-w-[420px] items-start gap-2.5 rounded-xl border bg-card px-3.5 py-3 shadow-lg',
        style.frame
      )}
    >
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', style.icon)} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground">
          <span className="min-w-0 break-words">{item.title}</span>
          {item.count > 1 ? (
            <span className="shrink-0 rounded-full bg-muted px-1.5 text-[10.5px] font-bold tabular-nums text-muted-foreground">
              ×{item.count}
            </span>
          ) : null}
        </div>
        {item.description ? (
          <p className="mt-0.5 break-words text-xs leading-5 text-muted-foreground">{item.description}</p>
        ) : null}
        {item.action || item.secondaryAction ? (
          <div className="mt-2 flex items-center gap-3">
            {[item.action, item.secondaryAction].filter((action): action is ToastAction => Boolean(action)).map((action) => (
              <button
                key={action.label}
                type="button"
                onClick={() => {
                  action.onClick();
                  onDismiss();
                }}
                className="text-xs font-semibold text-primary hover:underline"
              >
                {action.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={optionsToastText.dismissLabel}
        className="-mr-1 -mt-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/** 取用全局提示层；未挂载 Provider 时返回 null（用于可独立渲染、也可能脱离 Provider 的组件）。 */
export function useOptionalToast(): ToastContextValue | null {
  return React.useContext(ToastContext);
}

/** 取用全局提示层；未挂载 Provider 时直接报错，避免提示静默丢失。 */
export function useToast(): ToastContextValue {
  const context = React.useContext(ToastContext);
  if (!context) {
    throw new Error('useToast 必须在 ToastProvider 内使用');
  }
  return context;
}
