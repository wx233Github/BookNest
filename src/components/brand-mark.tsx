import { cn } from '@/lib/utils';
import { brand } from '@/lib/app-config';

function BookNestMark({ compact }: { compact: boolean }) {
  const size = compact ? 28 : 34;

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      {/* 瑞士平面 · Swiss Grid：L 形黑框 + 红方格 + 45° 红三角（透明底，无边框） */}
      <path d="M5 4H21V12H13V28H5V4Z" fill="#111827" />
      <path d="M16 15H27V28L16 15Z" fill="#DC2626" />
      <rect x="21" y="4" width="6" height="8" fill="#DC2626" />
    </svg>
  );
}

export function BrandMark({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div className={cn('flex items-center justify-center', compact ? 'h-7 w-7' : 'h-8 w-8')}>
        <BookNestMark compact={compact} />
      </div>
      <div className="leading-tight">
        <div className={cn('font-semibold text-foreground', compact ? 'text-sm' : 'text-sm')}>{brand.name}</div>
        <div className={cn('font-medium text-muted-foreground', compact ? 'text-xs' : 'text-xs')}>{compact ? brand.compactTagline : brand.tagline}</div>
      </div>
    </div>
  );
}
