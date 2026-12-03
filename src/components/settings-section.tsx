import type { ReactNode } from 'react';

const labelClassName = 'mb-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground';

export type SettingsSectionProps = {
  /** 分区小标题，比字段标签高一级、比页头低一级 */
  label: string;
  /** 与上一个分区共用一张卡时，在顶部断开 */
  divided?: boolean;
  /** 分区操作区：整宽按钮，形态由这里统一 */
  action?: ReactNode;
  /** 操作区下方的说明，固定 6px 间距 */
  hint?: ReactNode;
  children: ReactNode;
};

/**
 * 设置页的分区骨架：小标题 + 内容 + 操作区 + 说明。
 *
 * 云端设置与 AI 设置共用，间距和按钮形态由这里统一给，页面只负责填内容；
 * 备份与恢复是列表形态，套不进来，不要强行复用。
 */
export function SettingsSection({ label, divided = false, action, hint, children }: SettingsSectionProps) {
  return (
    <section>
      {divided ? <hr className="my-5 border-t border-border" /> : null}
      <p className={labelClassName}>{label}</p>
      <div className="space-y-4 text-sm">{children}</div>
      {action ? <div className="mt-4">{action}</div> : null}
      {hint ? <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p> : null}
    </section>
  );
}
