import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Save, Wifi } from 'lucide-react';

import { bindSectionActions } from '../view-models';

const actions = [
  { key: 'testWebdav' as const, label: '测试连接', icon: Wifi, variant: 'outline' as const, size: 'sm' as const },
  { key: 'saveCloud' as const, label: '保存设置', icon: Save, size: 'sm' as const },
];

describe('bindSectionActions', () => {
  it('测试按钮在测试中显示加载并禁用', () => {
    const bound = bindSectionActions(actions, {
      saveKey: 'saveCloud',
      saveState: 'idle',
      isDirty: true,
      test: { key: 'testWebdav', state: 'testing', ready: true },
    });

    assert.equal(bound[0].loading, true);
    assert.equal(bound[0].disabled, true);
  });

  it('未就绪时测试按钮禁用，即使不在测试中', () => {
    const bound = bindSectionActions(actions, {
      saveKey: 'saveCloud',
      saveState: 'idle',
      isDirty: true,
      test: { key: 'testWebdav', state: 'idle', ready: false },
    });

    assert.equal(bound[0].loading, false);
    assert.equal(bound[0].disabled, true);
  });

  it('保存中：保存按钮加载并禁用，测试按钮不受影响', () => {
    const bound = bindSectionActions(actions, {
      saveKey: 'saveCloud',
      saveState: 'saving',
      isDirty: true,
      test: { key: 'testWebdav', state: 'idle', ready: true },
    });

    assert.equal(bound[1].loading, true);
    assert.equal(bound[1].disabled, true);
    assert.equal(bound[0].disabled, false);
  });

  it('已保存给保存按钮成功标记，出错给错误标记', () => {
    const saved = bindSectionActions(actions, { saveKey: 'saveCloud', saveState: 'saved', isDirty: true });
    const failed = bindSectionActions(actions, { saveKey: 'saveCloud', saveState: 'error', isDirty: true });

    assert.equal(saved[1].status, 'success');
    assert.equal(failed[1].status, 'error');
    assert.equal(saved[0].status, undefined);
  });

  it('没有改动时保存按钮禁用，有改动时可点', () => {
    const clean = bindSectionActions(actions, { saveKey: 'saveCloud', saveState: 'idle', isDirty: false });
    const dirty = bindSectionActions(actions, { saveKey: 'saveCloud', saveState: 'idle', isDirty: true });

    assert.equal(clean[1].disabled, true);
    assert.equal(dirty[1].disabled, false);
  });

  it('处理器映射覆盖原 onClick，未映射的保留原值', () => {
    const original = () => {};
    const bound = bindSectionActions([{ ...actions[1], onClick: original }], {
      saveKey: 'saveCloud',
      saveState: 'idle',
      isDirty: true,
      handlers: { saveCloud: undefined },
    });

    assert.equal(bound[0].onClick, original);
  });
});
