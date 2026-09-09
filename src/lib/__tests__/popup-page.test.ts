import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { PopupPage } from '@/pages/popup-page';
import { createMockDashboardData } from '../dashboard-defaults';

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
    onRefresh: () => {},
    onCreateBackup: () => {},
    showInbox: true,
    inboxBadge: null,
  }));

  assert.doesNotMatch(markup, /同步于 --/);
});

test('PopupPage 未配置 WebDAV 时不重复显示未配置类 helper 文案', () => {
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
    onRefresh: () => {},
    onCreateBackup: () => {},
    showInbox: true,
    inboxBadge: null,
  }));

  assert.match(markup, /配置云同步/);
  assert.match(markup, /点击设置 WebDAV/);
  assert.doesNotMatch(markup, /未配置云同步/);
  assert.doesNotMatch(markup, /尚未配置云同步/);
});
