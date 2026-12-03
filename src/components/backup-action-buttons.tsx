import { Check, History, Pin, Trash2 } from 'lucide-react';
import { optionsBackupMeta } from '@/lib/app-config';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * 备份操作按钮外形：填充胶囊（对齐 mockups/backup-page-v2.html 方案二）。
 * 只含尺寸与字形，配色由下方三个配色常量拼装，避免依赖 cn 的覆盖顺序。
 */
const ACTION_BUTTON_BASE = 'h-8 gap-[5px] rounded-[11px] px-3 text-[13px] font-semibold shadow-none';
const ACTION_BUTTON_NEUTRAL = 'bg-muted text-foreground/80 hover:bg-muted/70 hover:text-foreground';
const ACTION_BUTTON_ACTIVE = 'bg-primary/10 font-bold text-primary hover:bg-primary/15 hover:text-primary';
const ACTION_BUTTON_DANGER = 'bg-destructive/[0.12] text-destructive hover:bg-destructive/[0.18] hover:text-destructive';

type BackupActionButtonsProps = {
  /** inline：三按钮靠右横排；thirds：三等分撑满（快照卡） */
  layout?: 'inline' | 'thirds';
  /** 是否为永久保留状态 */
  permanent: boolean;
  /** 是否刚完成恢复（图标切换为对勾） */
  restored: boolean;
  disabled?: boolean;
  /** 禁用原因，作为按钮 title 提示 */
  disabledHint?: string;
  /** 回调带上触发按钮元素，供轻确认弹窗定位 */
  onRestore(anchor: HTMLButtonElement): void;
  onTogglePermanent(anchor: HTMLButtonElement): void;
  onDelete(anchor: HTMLButtonElement): void;
  className?: string;
};

/**
 * 备份条目的三个操作按钮（图标 + 名称）。
 * 手机端卡片与桌面表格共用同一实现，保证两种布局的操作与观感一致。
 */
export function BackupActionButtons({
  layout = 'inline',
  permanent,
  restored,
  disabled,
  disabledHint,
  onRestore,
  onTogglePermanent,
  onDelete,
  className,
}: BackupActionButtonsProps) {
  return (
    <div
      className={cn(
        layout === 'thirds'
          ? 'grid grid-cols-3 gap-1.5'
          : 'flex flex-wrap items-center justify-end gap-2',
        className
      )}
    >
      <Button
        variant="ghost"
        className={cn(ACTION_BUTTON_BASE, ACTION_BUTTON_NEUTRAL)}
        onClick={(event) => onRestore(event.currentTarget)}
        disabled={disabled}
        title={disabled ? disabledHint : optionsBackupMeta.restoreActionLabel}
      >
        {restored ? <Check className="h-3.5 w-3.5" /> : <History className="h-3.5 w-3.5" />}
        {optionsBackupMeta.restoreActionLabel}
      </Button>
      <Button
        variant="ghost"
        className={cn(ACTION_BUTTON_BASE, permanent ? ACTION_BUTTON_ACTIVE : ACTION_BUTTON_NEUTRAL)}
        onClick={(event) => onTogglePermanent(event.currentTarget)}
        disabled={disabled}
        aria-pressed={permanent}
        title={permanent ? optionsBackupMeta.permanentReleaseLabel : optionsBackupMeta.permanentActionLabel}
      >
        <Pin className={cn('h-3.5 w-3.5', permanent && 'fill-current')} />
        {permanent ? optionsBackupMeta.permanentReleaseLabel : optionsBackupMeta.permanentActionLabel}
      </Button>
      <Button
        variant="ghost"
        className={cn(ACTION_BUTTON_BASE, ACTION_BUTTON_DANGER)}
        onClick={(event) => onDelete(event.currentTarget)}
        disabled={disabled}
        title={disabled ? disabledHint : optionsBackupMeta.deleteActionLabel}
      >
        <Trash2 className="h-3.5 w-3.5" />
        {optionsBackupMeta.deleteActionLabel}
      </Button>
    </div>
  );
}
