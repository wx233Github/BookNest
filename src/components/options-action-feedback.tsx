import { cn } from '@/lib/utils';

type OptionsActionFeedbackProps = {
  /** 反馈文案；为空时不渲染 */
  message: string;
  /** 色调类名，取自 view-models 的反馈色调函数 */
  toneClassName?: string;
  className?: string;
};

/**
 * 设置页按钮下方的操作反馈行。
 * 用 role="status" 承载读屏播报：插入时即被朗读，无需常驻空节点。
 */
export function OptionsActionFeedback({ message, toneClassName, className }: OptionsActionFeedbackProps) {
  if (!message) {
    return null;
  }

  return (
    <p role="status" className={cn('text-xs font-medium leading-5', toneClassName ?? 'text-muted-foreground', className)}>
      {message}
    </p>
  );
}
