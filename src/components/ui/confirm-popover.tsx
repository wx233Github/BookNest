import * as React from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { optionsConfirmText } from '@/lib/app-config';

/** 触发按钮本身作为锚点，弹窗贴着它出现，不再整页遮罩 */
type AnchorRect = { getBoundingClientRect: () => DOMRect };

export type ConfirmPopoverProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 锚点元素；为空时不渲染（避免弹窗飘到左上角） */
  anchor: HTMLElement | null;
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  /** danger 时确认按钮用实心红 */
  tone?: 'default' | 'danger';
  /** 请求进行中：禁用两个按钮并显示进行中文案 */
  pending?: boolean;
  pendingText?: string;
  /** 失败原因，就地显示在弹窗内，不用另开提示 */
  errorMessage?: string;
  onConfirm: () => void;
  className?: string;
};

/**
 * 轻量二次确认：锚定在触发按钮旁的小面板，无遮罩、不打断页面，
 * 点击外部或按 Esc 关闭，关闭后焦点回到触发按钮（由 Radix 负责）。
 */
export function ConfirmPopover({
  open,
  onOpenChange,
  anchor,
  title,
  description,
  confirmText = '确认',
  cancelText = optionsConfirmText.cancel,
  tone = 'default',
  pending = false,
  pendingText = optionsConfirmText.pending,
  errorMessage,
  onConfirm,
  className,
}: ConfirmPopoverProps) {
  const cancelRef = React.useRef<HTMLButtonElement>(null);
  const anchorRef = React.useMemo(
    () => ({ current: anchor }) as unknown as React.RefObject<AnchorRect>,
    [anchor]
  );

  if (!anchor) return null;

  return (
    <PopoverPrimitive.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && pending) return;
        onOpenChange(nextOpen);
      }}
    >
      <PopoverPrimitive.Anchor virtualRef={anchorRef} />
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          side="top"
          align="end"
          sideOffset={8}
          collisionPadding={12}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            cancelRef.current?.focus();
          }}
          className={cn(
            'z-[60] w-[min(calc(100vw-24px),280px)] rounded-xl border border-border bg-card p-3.5 shadow-lg outline-none',
            className
          )}
        >
          <PopoverPrimitive.Arrow className="fill-card" width={12} height={6} />
          <div className="text-[13px] font-semibold text-foreground">{title}</div>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
          {errorMessage ? (
            <p className="mt-2 text-xs font-medium leading-5 text-destructive">{errorMessage}</p>
          ) : null}
          <div className="mt-3 flex items-center justify-end gap-2">
            <Button
              ref={cancelRef}
              variant="ghost"
              className="h-8 px-3 text-xs"
              onClick={() => onOpenChange(false)}
              disabled={pending}
            >
              {cancelText}
            </Button>
            <Button
              variant={tone === 'danger' ? 'destructive' : 'default'}
              className="h-8 px-3 text-xs"
              onClick={onConfirm}
              disabled={pending}
            >
              {pending ? pendingText : confirmText}
            </Button>
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
