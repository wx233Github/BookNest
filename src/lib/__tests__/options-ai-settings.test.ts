import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { OptionsAiSection } from '@/components/options-ai-section';
import { resolveAiFieldDisabled, getOptionsSectionActions } from '@/lib/view-models';
import { defaultSettings } from '@/lib/dashboard-defaults';
import { aiProviderMeta, optionsAiFormSchema } from '@/lib/app-config';
import { getActiveAiProfile, getActiveAiProvider } from '@/lib/ai-settings';
import type { OptionsFormFieldSchema, OptionsFormRowSchema } from '@/lib/app-config';

/** 复刻页面里的禁用计算：只有 disabled 这一处会影响渲染结果 */
const computeSchema = (settings: typeof defaultSettings): ReadonlyArray<OptionsFormRowSchema> => {
  const providerSupported = aiProviderMeta[getActiveAiProvider(settings)]?.supported ?? true;
  const withState = (field: OptionsFormFieldSchema): OptionsFormFieldSchema => ({
    ...field,
    disabled: resolveAiFieldDisabled({
      path: field.path,
      enabled: settings.ai.enabled,
      providerSupported,
    }),
  });

  return optionsAiFormSchema.map((row) => (row.kind === 'field'
    ? { ...row, field: withState(row.field) }
    : { ...row, fields: row.fields.map(withState) }));
};

const renderAiSection = ({
  enabled = true,
  provider = 'openai',
  testReady = false,
}: {
  enabled?: boolean;
  provider?: typeof defaultSettings.ai.provider;
  testReady?: boolean;
} = {}) => {
  const draft = {
    ...defaultSettings,
    ai: { ...defaultSettings.ai, enabled, provider, activeProvider: provider },
  } as typeof defaultSettings;

  return renderToStaticMarkup(createElement(OptionsAiSection, {
    settings: draft,
    schema: computeSchema(draft),
    onSettingsChange: () => undefined,
    getFieldValue: (settings: typeof defaultSettings, path: Parameters<typeof computeSchema>[0] extends never ? never : never) =>
      (settings as unknown as Record<string, unknown>)[path as string],
    onFieldChange: () => undefined,
    activeProvider: provider,
    activeProfile: getActiveAiProfile(draft),
    draft,
    selectedAiProvider: provider,
    providerMeta: aiProviderMeta[provider] ?? aiProviderMeta.openai,
    footerActions: getOptionsSectionActions('ai', { testAi: () => undefined }).footerActions,
    aiTest: { state: 'idle' as const, message: '' },
    isAiTestReady: testReady,
    testFeedback: { message: null, toneClassName: 'text-muted-foreground' },
    onTestAi: () => undefined,
  } as never));
};

/** 取出所有 input 标签，用来断言控件的实际属性（className 里含 disabled: 前缀，不能直接搜 "disabled"） */
const inputTags = (markup: string) => markup.match(/<input\b[^>]*>/g) ?? [];
const isDisabled = (tag: string) => / disabled=""/.test(tag);

/** 按占位符或 type 找到具体那个输入框 */
const findInput = (markup: string, matcher: RegExp) => {
  const tag = inputTags(markup).find((item) => matcher.test(item));
  assert.ok(tag, `渲染结果里找不到匹配 ${matcher} 的输入框`);
  return tag;
};

test('关闭 AI 总开关后，四个输入框都置灰', () => {
  const markup = renderAiSection({ enabled: false });

  // 回归：以前只有 provider 与接口模式跟着置灰，四个输入框仍可编辑
  for (const placeholder of ['留空则使用该 provider 默认地址', '输入 API Key', '填写模型名称']) {
    assert.ok(isDisabled(findInput(markup, new RegExp(`placeholder="${placeholder}"`))), `${placeholder} 应置灰`);
  }
  assert.ok(isDisabled(findInput(markup, /type="number"/)), '单次整理上限应置灰');
});

test('开启总开关后四个输入框可编辑', () => {
  const markup = renderAiSection({ enabled: true });

  for (const placeholder of ['留空则使用该 provider 默认地址', '输入 API Key', '填写模型名称']) {
    assert.equal(isDisabled(findInput(markup, new RegExp(`placeholder="${placeholder}"`))), false, `${placeholder} 应可编辑`);
  }
  assert.equal(isDisabled(findInput(markup, /type="number"/)), false, '单次整理上限应可编辑');
});

test('总开关打开时字段可编辑，总开关本身始终可点', () => {
  assert.equal(resolveAiFieldDisabled({ path: 'ai.enabled', enabled: false, providerSupported: true }), false);
  assert.equal(resolveAiFieldDisabled({ path: 'ai.baseUrl', enabled: true, providerSupported: true }), false);
  // provider 下拉只受总开关控制，否则选了不支持的 provider 就换不回来
  assert.equal(resolveAiFieldDisabled({ path: 'ai.provider', enabled: true, providerSupported: false }), false);
  assert.equal(resolveAiFieldDisabled({ path: 'ai.model', enabled: true, providerSupported: false }), true);
  assert.equal(resolveAiFieldDisabled({ path: 'ai.apiKey', enabled: false, providerSupported: true }), true);
});

test('AI 页分两个分区，接口模式紧跟地址与密钥、排在模型之前', () => {
  const markup = renderAiSection();

  const feature = markup.indexOf('功能开关');
  const access = markup.indexOf('模型接入');
  const apiMode = markup.indexOf('OpenAI 接口模式');
  const model = markup.indexOf('模型名称 (Model)');
  const limit = markup.indexOf('单次整理上限');

  assert.ok(feature >= 0 && access > feature, '先功能开关、后模型接入');
  assert.ok(apiMode > access && apiMode < model, '接口模式必须在模型之前');
  assert.ok(model < limit);

  // 长字段整行：地址与密钥各自单独占行，不再挤在同一个两列网格里
  const accessRows = optionsAiFormSchema.filter((row) => row.section === 'access');
  assert.deepEqual(
    accessRows.map((row) => (row.kind === 'field' ? row.field.path : row.fields.map((field) => field.path).join('-'))),
    ['ai.provider', 'ai.baseUrl', 'ai.apiKey']
  );
  assert.deepEqual(optionsAiFormSchema.filter((row) => row.kind === 'group').map((row) => row.section), ['tuning']);
});

test('AI 页不再有独立的撤销入口，撤销统一由底部浮条承担', () => {
  const markup = renderAiSection();
  assert.equal(/撤销/.test(markup), false);
});

test('暂不支持的 provider 在列表里直接禁选', () => {
  const providerRow = optionsAiFormSchema.find(
    (row) => row.kind === 'field' && row.field.path === 'ai.provider'
  );
  assert.ok(providerRow && providerRow.kind === 'field' && providerRow.field.kind === 'select');

  const azure = providerRow.field.options.find((option) => option.value === 'azure');
  const openai = providerRow.field.options.find((option) => option.value === 'openai');
  assert.equal(azure?.disabled, true, 'Azure 暂不支持，不能被选中保存');
  assert.equal(openai?.disabled, false);
});

test('测试按钮的说明随可测状态变化', () => {
  assert.match(renderAiSection({ testReady: true }), /测的是当前填写的值，不需要先保存。/);
  assert.match(renderAiSection({ testReady: false }), /要测连接，先填好 API Key 与模型名称。/);
});
