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
