import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Wifi } from 'lucide-react';

import { bindSectionActions } from '../view-models';

const actions = [
  { key: 'testWebdav' as const, label: '测试连接', icon: Wifi, variant: 'outline' as const, size: 'sm' as const },
  { key: 'createBackup' as const, label: '创建备份', icon: Wifi, size: 'sm' as const },
];

describe('bindSectionActions', () => {
  it('测试中显示加载并禁用', () => {
    const bound = bindSectionActions(actions, { test: { key: 'testWebdav', state: 'testing', ready: true } });

    assert.equal(bound[0].loading, true);
    assert.equal(bound[0].disabled, true);
  });

  it('未就绪时禁用，即使不在测试中', () => {
    const bound = bindSectionActions(actions, { test: { key: 'testWebdav', state: 'idle', ready: false } });

    assert.equal(bound[0].loading, false);
    assert.equal(bound[0].disabled, true);
  });

  it('测试按钮的状态不影响同区的其他按钮', () => {
    const bound = bindSectionActions(actions, { test: { key: 'testWebdav', state: 'testing', ready: true } });

    assert.equal(bound[1].loading, false);
    assert.equal(bound[1].disabled, false);
  });

  it('处理器映射覆盖原 onClick，未映射的保留原值', () => {
    const original = () => {};
    const bound = bindSectionActions([{ ...actions[1], onClick: original }], { handlers: { createBackup: undefined } });

    assert.equal(bound[0].onClick, original);
  });

  it('提供处理器时优先用处理器', () => {
    const handled = () => {};
    const bound = bindSectionActions([actions[1]], { handlers: { createBackup: handled } });

    assert.equal(bound[0].onClick, handled);
  });
});
