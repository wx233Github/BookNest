import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { PopupPage } from '@/pages/popup-page';
import { createMockDashboardData } from '../dashboard-defaults';

const baseProps = () => ({
  isBootstrapping: false as const,
  loading: null,
  onOpenSettings: () => {},
  onOpenCloudSettings: () => {},
  onOpenLogs: () => {},
  onOpenReview: () => {},
  onOpenInbox: () => {},
  onSyncPush: () => {},
  onSyncPull: () => {},
  onSyncMerge: () => {},
  onRefresh: () => {},
  onCreateBackup: () => {},
  showInbox: true,
  inboxBadge: null,
});

test('PopupPage 在没有待处理书签时禁用书签箱入口', () => {
  Object.defineProperty(globalThis, 'navigator', {
    value: { language: 'zh-CN' },
    configurable: true,
  });

  const markup = renderToStaticMarkup(createElement(PopupPage, {
    data: createMockDashboardData(),
    isBootstrapping: false,
    loading: null,
    onOpenSettings: () => {},
    onOpenCloudSettings: () => {},
  onOpenLogs: () => {},
      onOpenReview: () => {},
    onOpenInbox: () => {},
    onSyncPush: () => {},
    onSyncPull: () => {},
    onSyncMerge: () => {},
    onRefresh: () => {},
    onCreateBackup: () => {},
    showInbox: true,
    inboxBadge: null,
    inboxDisabled: true,
  }));

  assert.match(markup, /书签箱/);
  assert.match(markup, /disabled=""/);
  assert.match(markup, /当前没有待处理书签/);
});

test('PopupPage 默认保持书签箱入口可点击', () => {
  Object.defineProperty(globalThis, 'navigator', {
    value: { language: 'zh-CN' },
    configurable: true,
  });

  const markup = renderToStaticMarkup(createElement(PopupPage, {
    data: createMockDashboardData(),
    isBootstrapping: false,
    loading: null,
    onOpenSettings: () => {},
    onOpenCloudSettings: () => {},
  onOpenLogs: () => {},
      onOpenReview: () => {},
    onOpenInbox: () => {},
    onSyncPush: () => {},
    onSyncPull: () => {},
    onSyncMerge: () => {},
    onRefresh: () => {},
    onCreateBackup: () => {},
    showInbox: true,
    inboxBadge: null,
  }));

  assert.match(markup, /书签箱/);
  assert.doesNotMatch(markup, /title="当前没有待处理书签"/);
});

test('PopupPage 云端书签在无同步时间时不显示 同步于 --', () => {
  Object.defineProperty(globalThis, 'navigator', {
    value: { language: 'zh-CN' },
    configurable: true,
  });

  const data = createMockDashboardData();
  data.compare = {
    ...data.compare,
    status: 'remote_ahead',
    remoteManifest: {
      bookmarkCount: 423,
      schemaVersion: 'v2',
    },
  };
  data.syncState = { lastSyncedAt: null };

  const markup = renderToStaticMarkup(createElement(PopupPage, {
    data,
    isBootstrapping: false,
    loading: null,
    onOpenSettings: () => {},
    onOpenCloudSettings: () => {},
  onOpenLogs: () => {},
      onOpenReview: () => {},
    onOpenInbox: () => {},
    onSyncPush: () => {},
    onSyncPull: () => {},
    onSyncMerge: () => {},
    onRefresh: () => {},
    onCreateBackup: () => {},
    showInbox: true,
    inboxBadge: null,
  }));

  assert.doesNotMatch(markup, /同步于 --/);
});

test('PopupPage 未配置云同步时展示未配置态与前往设置入口', () => {
  Object.defineProperty(globalThis, 'navigator', {
    value: { language: 'zh-CN' },
    configurable: true,
  });

  const data = createMockDashboardData();
  data.compare = { ...data.compare, status: 'not_configured' };
  data.syncState = { lastSyncedAt: null };

  const markup = renderToStaticMarkup(createElement(PopupPage, {
    ...baseProps(),
    data,
  }));

  assert.match(markup, /尚未配置云同步/);
  assert.match(markup, /前往云端同步设置/);
});

test('PopupPage 可在环盘与同步概览两套布局间切换', () => {
  Object.defineProperty(globalThis, 'navigator', {
    value: { language: 'zh-CN' },
    configurable: true,
  });

  const ringData = createMockDashboardData();
  ringData.compare = { ...ringData.compare, status: 'in_sync', remoteManifest: { bookmarkCount: ringData.snapshot.counts.bookmarks } };
  const ringMarkup = renderToStaticMarkup(createElement(PopupPage, { ...baseProps(), data: ringData }));
  assert.doesNotMatch(ringMarkup, /同步概览/);
  assert.match(ringMarkup, /同步正常/);

  const queueData = createMockDashboardData();
  queueData.settings = { ...queueData.settings, general: { ...queueData.settings.general, popupLayout: 'queue' } };
  queueData.compare = { ...queueData.compare, status: 'local_ahead', remoteManifest: { bookmarkCount: 826 } };
  const queueMarkup = renderToStaticMarkup(createElement(PopupPage, { ...baseProps(), data: queueData }));
  assert.match(queueMarkup, /同步概览/);
});

test('popup 首屏立刻显示加载占位，避免点开一片空白', async () => {
  const { readFileSync } = await import('node:fs');
  const { resolve } = await import('node:path');
  const html = readFileSync(resolve(process.cwd(), 'popup/index.html'), 'utf8');
  assert.match(html, /booknest-boot/);
  assert.match(html, /正在打开/);
});
