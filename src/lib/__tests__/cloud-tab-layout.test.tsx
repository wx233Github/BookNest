import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { CloudTab } from '@/pages/options/cloud-tab';
import { getOptionsSectionActions, resolveCloudFieldDisabled } from '@/lib/view-models';
import { defaultSettings } from '@/lib/dashboard-defaults';
import { optionsCloudFormSchema } from '@/lib/app-config';
import type { OptionsFormFieldSchema, OptionsFormRowSchema } from '@/lib/app-config';

/** 复刻页面里的禁用计算：只有 disabled 这一处会影响渲染结果 */
const computeSchema = (settings: typeof defaultSettings): ReadonlyArray<OptionsFormRowSchema> => {
  const state = {
    webdavEnabled: settings.webdav.enabled,
    scheduledSyncEnabled: settings.general.scheduledSyncEnabled,
    autoPushOnChange: settings.general.autoPushOnChange,
  };
  const withState = (field: OptionsFormFieldSchema): OptionsFormFieldSchema => ({
    ...field,
    disabled: resolveCloudFieldDisabled(field.path, state),
  });

  return optionsCloudFormSchema.map((row) => (row.kind === 'field'
    ? { ...row, field: withState(row.field) }
    : { ...row, fields: row.fields.map(withState) }));
};

const renderCloudTab = (overrides: Partial<typeof defaultSettings> = {}) => {
  const draft = { ...defaultSettings, ...overrides } as typeof defaultSettings;
  return renderToStaticMarkup(createElement(CloudTab, {
    page: {
      cloudFeedback: { message: '', toneClassName: '' },
      cloudSection: getOptionsSectionActions('cloud', { testWebdav: () => undefined }),
      computedCloudFormSchema: computeSchema(draft),
      draft,
      isWebdavTestReady: true,
      onDraftChange: () => undefined,
      setShowEncryptionPassword: () => undefined,
      showEncryptionPassword: false,
      webdavTest: { state: 'idle', message: '' },
    } as never,
  }));
};

test('云端设置分两张卡：连接卡有测试连接与加密，自动同步卡有策略与间隔', () => {
  const markup = renderCloudTab();

  assert.match(markup, /云端连接/);
  assert.match(markup, /自动同步/);
  assert.match(markup, /测试连接/);
  assert.match(markup, /测的是当前填写的值，不需要先保存。/);
  assert.match(markup, /启用加密/);
  // 保存已上移到页头：卡内不再出现第二个保存按钮，否则「保存的到底是什么」说不清
  assert.equal(/保存设置/.test(markup), false);
  // 卡片标题不再重复 tab 名
  assert.equal(/云端同步设置/.test(markup), false);
});

test('变更时同步关闭时，依赖块写明依赖关系且两个子项置灰', () => {
  const markup = renderCloudTab({ general: { ...defaultSettings.general, autoPushOnChange: false } });

  assert.match(markup, /以下两项依赖「变更时同步」/);
  // 延迟输入框带 disabled
  const delayField = markup.slice(markup.indexOf('变更同步延迟'), markup.indexOf('变更同步延迟') + 400);
  assert.match(delayField, /disabled/);
});

test('启用加密的说明文字与开关之间留出空间，不重叠', () => {
  const markup = renderCloudTab();

  // 文字块必须可收缩，否则长说明会顶到开关下面
  assert.match(markup, /min-w-0 flex-1/);
  assert.match(markup, /mt-0\.5 shrink-0/);
});
