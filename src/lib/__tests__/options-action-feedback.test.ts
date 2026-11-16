import test from 'node:test';
import assert from 'node:assert/strict';

import { getOptionsActionFeedback, getSyncCheckFeedback } from '../view-models';
import { optionsFeedbackText } from '../app-config';

test('getOptionsActionFeedback 无操作时返回空文案，调用方不渲染反馈行', () => {
  assert.equal(getOptionsActionFeedback({}).message, '');
  assert.equal(getOptionsActionFeedback({ saveState: 'idle', isDirty: false }).message, '');
});

test('getOptionsActionFeedback 保存中与保存成功使用保存状态文案', () => {
  const saving = getOptionsActionFeedback({ saveState: 'saving', isDirty: true });
  assert.equal(saving.message, optionsFeedbackText.saveState.saving);
  assert.equal(saving.toneClassName, 'text-muted-foreground');

  const saved = getOptionsActionFeedback({ saveState: 'saved', isDirty: false });
  assert.equal(saved.message, optionsFeedbackText.saveState.saved);
  assert.equal(saved.toneClassName, 'text-success');

  const failed = getOptionsActionFeedback({ saveState: 'error', isDirty: true });
  assert.equal(failed.message, optionsFeedbackText.saveState.error);
  assert.equal(failed.toneClassName, 'text-destructive');
});

test('getOptionsActionFeedback 连接测试结果优先于保存状态', () => {
  const success = getOptionsActionFeedback({ testState: 'success', testMessage: '连接成功', saveState: 'saved', isDirty: false });
  assert.equal(success.message, '连接成功');
  assert.equal(success.toneClassName, 'text-success');

  const failed = getOptionsActionFeedback({ testState: 'error', testMessage: '连接失败：401', saveState: 'saved', isDirty: false });
  assert.equal(failed.message, '连接失败：401');
  assert.equal(failed.toneClassName, 'text-destructive');
});

test('getOptionsActionFeedback 临时提示优先于连接测试结果', () => {
  const info = getOptionsActionFeedback({
    testState: 'success',
    testMessage: '连接成功',
    override: { message: '已撤销 AI 配置修改', tone: 'info' },
  });
  assert.equal(info.message, '已撤销 AI 配置修改');
  assert.equal(info.toneClassName, 'text-muted-foreground');

  const failed = getOptionsActionFeedback({ override: { message: '保存失败', tone: 'error' } });
  assert.equal(failed.message, '保存失败');
  assert.equal(failed.toneClassName, 'text-destructive');
});

test('getOptionsActionFeedback 支持 AI 变体文案', () => {
  const ai = getOptionsActionFeedback({ saveState: 'saved', isDirty: false, saveVariant: 'ai' });
  assert.equal(ai.message, optionsFeedbackText.saveState.saved);
  assert.equal(ai.toneClassName, 'text-success');
});

test('getSyncCheckFeedback 把结果写进按钮：四态的文案、配色与补充说明', () => {
  const idle = getSyncCheckFeedback('idle');
  assert.equal(idle.label, optionsFeedbackText.syncCheck.idle);
  assert.equal(idle.buttonClassName, '');
  assert.equal(idle.detail, '');

  const checking = getSyncCheckFeedback('checking');
  assert.equal(checking.label, optionsFeedbackText.syncCheck.checking);
  assert.equal(checking.buttonClassName, '');
  assert.equal(checking.detail, '');

  const success = getSyncCheckFeedback('success');
  assert.equal(success.label, optionsFeedbackText.syncCheck.success);
  assert.match(success.buttonClassName, /text-success/);
  assert.equal(success.detail, '');

  const error = getSyncCheckFeedback('error');
  assert.equal(error.label, optionsFeedbackText.syncCheck.errorLabel);
  assert.match(error.buttonClassName, /text-destructive/);
  assert.equal(error.detail, optionsFeedbackText.syncCheck.errorDetail);
});
