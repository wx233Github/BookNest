import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { ClassValue } from 'clsx';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const getLocale = () => navigator.language || 'zh-CN';

export function formatTime(value: string | number | Date | null | undefined) {
  if (!value) return '--';
  const date = typeof value === 'string' || typeof value === 'number' ? new Date(value) : value;
  return date.toLocaleString(getLocale(), { hour12: false });
}

export function formatClock(value: string | number | Date | null | undefined) {
  if (!value) return '--';
  const date = typeof value === 'string' || typeof value === 'number' ? new Date(value) : value;
  return date.toLocaleTimeString(getLocale(), { hour12: false, hour: '2-digit', minute: '2-digit' });
}

/** 日志用时钟：固定「时:分:秒」，便于对齐同一分钟内的多条记录 */
export function formatClockSeconds(value: string | number | Date | null | undefined) {
  if (!value) return '--';
  const date = typeof value === 'string' || typeof value === 'number' ? new Date(value) : value;
  return date.toLocaleTimeString(getLocale(), { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

/**
 * 日期戳：今天 / 昨天 用相对日，其余写月-日（跨年写全年），都带时:分。
 * 备份列表靠它区分是哪一天——只给 HH:MM 会让跨天的备份长得一模一样。
 */
export function formatDayStamp(value: string | number | Date | null | undefined, now: number = Date.now()) {
  if (!value) return '--';
  const date = typeof value === 'string' || typeof value === 'number' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '--';

  const clock = formatClock(date);
  const nowDate = new Date(now);
  const startOfDay = (input: Date) => new Date(input.getFullYear(), input.getMonth(), input.getDate()).getTime();
  const dayDiff = Math.round((startOfDay(nowDate) - startOfDay(date)) / 86400000);

  if (dayDiff === 0) return `今天 ${clock}`;
  if (dayDiff === 1) return `昨天 ${clock}`;

  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  if (date.getFullYear() !== nowDate.getFullYear()) {
    return `${date.getFullYear()}-${month}-${day} ${clock}`;
  }

  return `${month}-${day} ${clock}`;
}

export function formatRelative(value: string | number | Date | null | undefined) {
  if (!value) return '--';
  const date = typeof value === 'string' || typeof value === 'number' ? new Date(value) : value;
  const diff = Date.now() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  return `${days} 天前`;
}
