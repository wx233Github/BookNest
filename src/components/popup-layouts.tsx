import type { ComponentType } from 'react';
import {
  AlertCircle,
  Check,
  ChevronRight,
  CloudOff,
  CloudDownload,
  CloudUpload,
  GitMerge,
  Inbox,
  Loader2,
  PenLine,
  RefreshCw,
  Settings2,
  WifiOff,
} from 'lucide-react';
import { cn, formatRelative } from '@/lib/utils';
import { popupLayoutMeta } from '@/lib/app-config';
import type { PopupQuickActionItem, PopupSyncPresentation, PopupTone } from '@/lib/view-models';

export interface PopupLayoutProps {
  presentation: PopupSyncPresentation;
  quickActions: PopupQuickActionItem[];
  /** 主状态动作（同步/重试/去配置），带触发按钮作为二次确认锚点 */
  onPrimaryAction: (action: PopupSyncPresentation['action'], anchor?: HTMLElement) => void;
  onOpenReview: () => void;
  onOpenInbox: () => void;
  showInbox: boolean;
  inboxBadge?: string | null;
  inboxDisabled?: boolean;
  loading: string | null;
}

const RING_COLOR: Record<PopupTone, string> = {
  ok: 'hsl(var(--success))',
  warn: 'hsl(var(--warning))',
  info: 'hsl(var(--primary))',
  danger: 'hsl(var(--destructive))',
  muted: 'hsl(215 16% 47%)',
};

/** 环底轨道：用同色相的淡化环，保证「未同步/空环」时也能看清一个完整的环，而不是只剩一个圆点 */
const RING_TRACK: Record<PopupTone, string> = {
  ok: 'hsl(var(--success) / 0.16)',
  warn: 'hsl(var(--warning) / 0.2)',
  info: 'hsl(var(--primary) / 0.16)',
  danger: 'hsl(var(--destructive) / 0.16)',
  muted: 'hsl(215 16% 47% / 0.18)',
};

// 文字对比度：语义色原值（success #22c35d / warning #f59f0a / destructive #ef4444）在浅底上
// 只有 2.1–3.8:1，不够正文 AA 4.5。这里统一压深一档到 700 级色阶承载文字，背景仍是淡色底。
const PILL_CLASS: Record<PopupTone, string> = {
  ok: 'bg-success/12 text-[hsl(142_72%_29%)]',
  warn: 'bg-warning/16 text-[hsl(26_90%_37%)]',
  info: 'bg-primary/12 text-primary',
  danger: 'bg-destructive/12 text-[hsl(0_74%_42%)]',
  muted: 'bg-muted text-[hsl(215_16%_40%)]',
};

const QUEUE_CARD_CLASS: Record<PopupTone, string> = {
  ok: 'border-success/25 bg-success/[0.06]',
  warn: 'border-warning/30 bg-warning/[0.08]',
  info: 'border-primary/25 bg-primary/[0.05]',
  danger: 'border-destructive/25 bg-destructive/[0.06]',
  muted: 'border-border bg-muted/40',
};

const PRIMARY_ACTION_CLASS: Record<PopupTone, string> = {
  ok: 'border-border bg-card text-foreground',
  warn: 'border-warning/40 bg-card text-[hsl(26_90%_37%)] hover:bg-warning/10',
  info: 'border-primary/40 bg-card text-primary hover:bg-primary/10',
  danger: 'border-destructive/40 bg-card text-[hsl(0_74%_42%)] hover:bg-destructive/10',
  muted: 'border-border bg-card text-foreground hover:bg-accent',
};

const PRIMARY_ACTION_ICON: Record<PopupSyncPresentation['action'], ComponentType<{ className?: string }>> = {
  none: Check,
  push: CloudUpload,
  pull: CloudDownload,
  merge: GitMerge,
  retry: RefreshCw,
  configure: Settings2,
};

/** 圆形进度环（status ring），S1「左环右文」紧凑尺寸 92 */
function SyncRing({ presentation }: { presentation: PopupSyncPresentation }) {
  const size = 92;
  const stroke = 10;
  const c = size / 2;
  const radius = (size - stroke) / 2 - 1;
  const circumference = 2 * Math.PI * radius;
  const dash = (presentation.percent / 100) * circumference;

  const center = presentation.mode === 'in_sync' ? (
    <Check className="h-7 w-7" style={{ color: RING_COLOR.ok }} />
  ) : presentation.mode === 'remote_error' ? (
    <WifiOff className="h-6 w-6 text-[hsl(var(--destructive))]" />
  ) : presentation.mode === 'not_configured' ? (
    <CloudOff className="h-6 w-6 text-muted-foreground" />
  ) : (
    <div className="flex flex-col items-center leading-none">
      <span className="text-[24px] font-extrabold text-foreground">{presentation.pending}</span>
      <span className="mt-0.5 text-[9px] font-semibold text-muted-foreground">{presentation.pendingUnit}</span>
    </div>
  );

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className="-rotate-90">
        <circle cx={c} cy={c} r={radius} fill="none" stroke={RING_TRACK[presentation.tone]} strokeWidth={stroke} />
        {presentation.dashed ? (
          // 错误/未配置没有进度可言：整圈画成同色虚线，明确表达「这条环量不出来」，而不是空环
          <circle
            cx={c}
            cy={c}
            r={radius}
            fill="none"
            stroke={RING_COLOR[presentation.tone]}
            strokeWidth={stroke}
            strokeDasharray="3 9"
            opacity={0.55}
          />
        ) : presentation.percent > 0 ? (
          <circle
            cx={c}
            cy={c}
            r={radius}
            fill="none"
            stroke={RING_COLOR[presentation.tone]}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${dash} ${circumference}`}
            style={{ transition: 'stroke-dasharray 500ms ease-out' }}
          />
        ) : null}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{center}</div>
    </div>
  );
}

/** 四宫格快捷操作（1×4，同权重，保留 anchor） */
function ActionTiles({ quickActions }: { quickActions: PopupQuickActionItem[] }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {quickActions.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.label}
            type="button"
            onClick={(event) => item.onClick(event.currentTarget)}
            disabled={item.disabled || item.loading}
            title={item.title}
            className={cn(
              'flex h-[54px] flex-col items-center justify-center gap-1 rounded-xl border bg-card text-[11.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none',
              item.disabled && !item.loading
                ? 'border-muted-foreground/25 bg-muted/45 text-muted-foreground'
                : 'border-border text-foreground hover:bg-accent'
            )}
          >
            {item.loading ? (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            ) : item.status === 'success' ? (
              <Check className="h-4 w-4" style={{ color: RING_COLOR.ok }} />
            ) : item.status === 'error' ? (
              <AlertCircle className="h-4 w-4 text-destructive" />
            ) : (
              <Icon className={cn('h-4 w-4', item.disabled ? 'text-muted-foreground/70' : 'text-primary')} />
            )}
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

/** 管理书签 / 书签箱 入口行 */
function EntryRows({
  onOpenReview,
  onOpenInbox,
  showInbox,
  inboxBadge,
  inboxDisabled,
  loading,
}: {
  onOpenReview: () => void;
  onOpenInbox: () => void;
  showInbox: boolean;
  inboxBadge?: string | null;
  inboxDisabled?: boolean;
  loading: string | null;
}) {
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={onOpenReview}
        disabled={Boolean(loading)}
        className="flex h-11 w-full items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-semibold text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
      >
        {loading === 'openReview' ? <Loader2 className="h-4 w-4 animate-spin text-primary" /> : <PenLine className="h-4 w-4 text-primary" />}
        <span className="flex-1 text-left">{popupLayoutMeta.reviewButtonLabel}</span>
        <ChevronRight className="h-4 w-4 text-muted-foreground" />
      </button>
      {showInbox ? (
        <button
          type="button"
          onClick={onOpenInbox}
          disabled={inboxDisabled || Boolean(loading && loading !== 'openInbox')}
          title={inboxDisabled ? popupLayoutMeta.inboxEmptyHint : undefined}
          className="flex h-11 w-full items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-semibold text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          {loading === 'openInbox' ? <Loader2 className="h-4 w-4 animate-spin text-primary" /> : <Inbox className="h-4 w-4 text-primary" />}
          <span className="flex-1 text-left">{popupLayoutMeta.inboxButtonLabel}</span>
          {inboxBadge ? (
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[11px] font-bold leading-5 text-destructive-foreground">
              {inboxBadge}
            </span>
          ) : null}
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </button>
      ) : null}
    </div>
  );
}

/** 主状态动作按钮（同步/重试/去配置），带 anchor 供二次确认。compact 用于「左环右文」内联小按钮 */
function PrimaryAction({
  presentation,
  onPrimaryAction,
  disabled,
  compact = false,
}: {
  presentation: PopupSyncPresentation;
  onPrimaryAction: PopupLayoutProps['onPrimaryAction'];
  disabled: boolean;
  compact?: boolean;
}) {
  if (presentation.action === 'none') return null;
  const Icon = PRIMARY_ACTION_ICON[presentation.action];
  return (
    <button
      type="button"
      onClick={(event) => onPrimaryAction(presentation.action, event.currentTarget)}
      disabled={disabled}
      className={cn(
        'flex items-center justify-center gap-1.5 rounded-lg border font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',
        compact ? 'h-8 px-3 text-[12px]' : 'h-9 w-full text-[13px]',
        PRIMARY_ACTION_CLASS[presentation.tone]
      )}
    >
      <Icon className="h-4 w-4" />
      {presentation.actionLabel}
    </button>
  );
}

function MetaLine({ presentation }: { presentation: PopupSyncPresentation }) {
  return (
    <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
      <b className="text-[12px] font-bold text-foreground">{presentation.metaLocal}</b>本地
      <span className="text-border">·</span>
      <b className="text-[12px] font-bold text-foreground">{presentation.metaRemote ?? '—'}</b>云端
    </p>
  );
}

/** C2：环 + 动作坞（S1 左环右文：环 92 居左，标题/数据/小按钮右排，纵向更省） */
export function PopupRingBody(props: PopupLayoutProps) {
  const { presentation, quickActions, onPrimaryAction, loading, ...entries } = props;
  // 「检查同步」是只读刷新，进行中不把其余控件置灰/半透明（否则界面闪一下）；仅写操作阻塞
  const blockingLoading = loading && loading !== 'refresh' ? loading : null;
  return (
    <div className="flex flex-col gap-3 px-3 py-3">
      <div className="flex items-center gap-3.5">
        <SyncRing presentation={presentation} />
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-extrabold leading-tight text-foreground">{presentation.title}</div>
          <div className="mt-1">
            <MetaLine presentation={presentation} />
          </div>
          {presentation.action !== 'none' ? (
            <div className="mt-2">
              <PrimaryAction presentation={presentation} onPrimaryAction={onPrimaryAction} disabled={Boolean(blockingLoading)} compact />
            </div>
          ) : null}
        </div>
      </div>
      <ActionTiles quickActions={quickActions} />
      <EntryRows {...entries} loading={blockingLoading} />
    </div>
  );
}

/** C6：同步概览（同步卡 + 动作坞） */
export function PopupQueueBody(props: PopupLayoutProps) {
  const { presentation, quickActions, onPrimaryAction, loading, ...entries } = props;
  // 「检查同步」是只读刷新，进行中不把其余控件置灰/半透明（否则界面闪一下）；仅写操作阻塞
  const blockingLoading = loading && loading !== 'refresh' ? loading : null;
  const isSync = presentation.mode === 'in_sync';
  const showIconCenter = presentation.mode === 'remote_error' || presentation.mode === 'not_configured';
  const bigValue = presentation.pending;
  const bigUnit = presentation.pendingUnit;

  return (
    <div className="flex flex-col gap-3 px-3 py-3">
      <div className={cn('rounded-2xl border px-3.5 py-3', QUEUE_CARD_CLASS[presentation.tone])}>
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-bold text-foreground/80">{popupLayoutMeta.syncOverviewTitle}</span>
          <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold', PILL_CLASS[presentation.tone])}>
            {presentation.pill}
          </span>
        </div>
        <div className="mt-2 flex items-center gap-1.5">
          {isSync ? (
            <>
              <Check className="h-7 w-7" style={{ color: RING_COLOR.ok }} />
              <span className="text-[13px] font-bold text-foreground">{presentation.title}</span>
            </>
          ) : showIconCenter ? (
            <>
              {presentation.mode === 'remote_error' ? (
                <WifiOff className="h-7 w-7 text-[hsl(var(--destructive))]" />
              ) : (
                <CloudOff className="h-7 w-7 text-muted-foreground" />
              )}
              <span className="text-[12px] font-semibold text-muted-foreground">{presentation.title}</span>
            </>
          ) : (
            <>
              <span className="text-[34px] font-extrabold leading-none text-foreground">{bigValue}</span>
              <span className="text-[12px] font-semibold text-muted-foreground">{bigUnit}</span>
            </>
          )}
        </div>
        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full" style={{ backgroundColor: RING_TRACK[presentation.tone] }}>
          <div
            className="h-full rounded-full transition-[width] duration-500 ease-out"
            style={{ width: `${presentation.percent}%`, backgroundColor: RING_COLOR[presentation.tone] }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>
            <b className="text-[12px] font-bold text-foreground">{presentation.metaLocal}</b> 本地 · <b className="text-[12px] font-bold text-foreground">{presentation.metaRemote ?? '—'}</b> 云端
          </span>
          <span>{presentation.lastSyncedAt ? formatRelative(presentation.lastSyncedAt) : popupLayoutMeta.neverSyncedLabel}</span>
        </div>
      </div>
      {presentation.action !== 'none' ? (
        <PrimaryAction presentation={presentation} onPrimaryAction={onPrimaryAction} disabled={Boolean(blockingLoading)} />
      ) : null}
      <ActionTiles quickActions={quickActions} />
      <EntryRows {...entries} loading={blockingLoading} />
    </div>
  );
}
