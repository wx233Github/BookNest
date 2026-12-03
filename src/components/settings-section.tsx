import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

const labelClassName = 'text-[11px] font-bold uppercase tracking-wider text-muted-foreground';

export type SettingsSectionProps = {
  /** 分区小标题，比字段标签高一级、比页头低一级 */
  label: string;
  /** 与上一个分区共用一张卡时，在顶部断开 */
  divided?: boolean;
  /** 小标题同一行右侧的操作（刷新/创建这类），与分区操作区区分 */
  aside?: ReactNode;
  /** 分区操作区：整宽按钮，形态由这里统一 */
  action?: ReactNode;
  /** 操作区下方的说明，固定 6px 间距 */
  hint?: ReactNode;
  children: ReactNode;
};

/**
 * 设置页的分区骨架：小标题 + 内容 + 操作区 + 说明。
 *
 * 云端设置、AI 设置、备份与恢复三页共用，间距和按钮形态由这里统一给，
 * 页面只负责填内容。
 */
export function SettingsSection({ label, divided = false, aside, action, hint, children }: SettingsSectionProps) {
  return (
    <section>
      {divided ? <hr className="my-5 border-t border-border" /> : null}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className={labelClassName}>{label}</p>
        {aside}
      </div>
      <div className={cn('space-y-4 text-sm')}>{children}</div>
      {action ? <div className="mt-4">{action}</div> : null}
      {hint ? <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p> : null}
    </section>
  );
}
