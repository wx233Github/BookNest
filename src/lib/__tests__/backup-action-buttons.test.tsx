import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { BackupActionButtons } from '@/components/backup-action-buttons';

const render = (props: Partial<Parameters<typeof BackupActionButtons>[0]> = {}) =>
  renderToStaticMarkup(createElement(BackupActionButtons, {
    permanent: false,
    restored: false,
    onRestore: () => undefined,
    onTogglePermanent: () => undefined,
    onDelete: () => undefined,
    ...props,
  }));

test('三个动作永远平铺，三等分布局时用网格而不是换行 flex', () => {
  const markup = render({ layout: 'thirds' });

  assert.match(markup, /恢复/);
  assert.match(markup, /永久保留/);
  assert.match(markup, /删除/);
  assert.match(markup, /grid-cols-3/);
});

test('已永久的那条，按钮文案是「取消永久」', () => {
  assert.match(render({ permanent: true }), /取消永久/);
  assert.equal(/取消永久/.test(render({ permanent: false })), false);
  // title 仍给出完整说明，供桌面 hover 查看
  assert.match(render({ permanent: true }), /title="取消永久"/);
});

test('动作不可用时给出原因，避免三个按钮无解释地变灰', () => {
  const markup = render({ disabled: true, disabledHint: '请先完成 WebDAV 配置' });
  assert.match(markup, /title="请先完成 WebDAV 配置"/);
});

test('刚恢复过的条目把图标换成对勾，但仍然可以再恢复一次', () => {
  const markup = render({ restored: true });
  assert.match(markup, /恢复/);
  assert.equal(/disabled=""/.test(markup), false);
});
