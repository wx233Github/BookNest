import test from 'node:test';
import assert from 'node:assert/strict';

import { optionsCloudFormSchema } from '@/lib/app-config';
import { getPageSaveAction, groupOptionsFormRows, resolveCloudFieldDisabled } from '@/lib/view-models';
import type { OptionsFormRowSchema } from '@/lib/app-config';

const rowPaths = (row: OptionsFormRowSchema): string[] =>
  row.kind === 'field' ? [row.field.path] : row.fields.map((field) => field.path);

test('云端设置：开关不与输入框并排，用户名与密码各占整行', () => {
  const groups = optionsCloudFormSchema.filter((row) => row.kind === 'group');
  const switchInGroup = groups.flatMap((row) => (row.kind === 'group' ? row.fields : [])).filter((field) => field.kind === 'switch');
  assert.deepEqual(switchInGroup, [], '开关行必须整行：与输入框同排会按不同规则垂直对齐，错开一截');

  const inlineFields = optionsCloudFormSchema.flatMap(rowPaths);
  // 并排会让邮箱在 130px 里截断成「424199603@q」
  assert.equal(optionsCloudFormSchema.some((row) => row.kind === 'group' && rowPaths(row).includes('webdav.username')), false);
  assert.ok(inlineFields.includes('webdav.username') && inlineFields.includes('webdav.password'));
});

test('分组：连续同分区的行归一组，依赖块留在它依赖的开关后面', () => {
  const groups = groupOptionsFormRows(optionsCloudFormSchema);

  assert.deepEqual(
    groups.map((group) => group.section),
    ['connection', 'automation', 'dependent', 'automation'],
    '依赖块不能按集合归并到卡片末尾，否则和「变更时同步」隔开',
  );
  const dependent = groups.find((group) => group.section === 'dependent')!;
  assert.deepEqual(dependent.rows.flatMap(rowPaths), ['general.autoSyncDelaySeconds', 'general.notifyOnlyMode']);
});

test('禁用规则：关闭云同步全部禁用，间隔只跟定时同步，延迟与只提示只跟变更时同步', () => {
  const allOn = { webdavEnabled: true, scheduledSyncEnabled: true, autoPushOnChange: true };
  assert.equal(resolveCloudFieldDisabled('webdav.enabled', allOn), false, '总开关永远可点，否则关掉就再也开不回来');
  assert.equal(resolveCloudFieldDisabled('webdav.baseUrl', allOn), false);
  assert.equal(resolveCloudFieldDisabled('general.syncIntervalMinutes', allOn), false);
  assert.equal(resolveCloudFieldDisabled('general.autoSyncDelaySeconds', allOn), false);

  const timedOff = { ...allOn, scheduledSyncEnabled: false };
  assert.equal(resolveCloudFieldDisabled('general.syncIntervalMinutes', timedOff), true);
  // 策略作用于手动/启动时/变更时同步，不跟定时同步
  assert.equal(resolveCloudFieldDisabled('general.syncStrategy', timedOff), false);
  assert.equal(resolveCloudFieldDisabled('general.autoSyncDelaySeconds', timedOff), false);

  const changeOff = { ...allOn, autoPushOnChange: false };
  assert.equal(resolveCloudFieldDisabled('general.autoSyncDelaySeconds', changeOff), true);
  assert.equal(resolveCloudFieldDisabled('general.notifyOnlyMode', changeOff), true);
  assert.equal(resolveCloudFieldDisabled('general.syncStrategy', changeOff), false);

  const disabled = { webdavEnabled: false, scheduledSyncEnabled: true, autoPushOnChange: true };
  assert.equal(resolveCloudFieldDisabled('webdav.baseUrl', disabled), true);
  assert.equal(resolveCloudFieldDisabled('general.syncStrategy', disabled), true);
});

test('底部浮动条：没改动不出现，保存中不消失，失败留在原地', () => {
  const clean = getPageSaveAction({ saveState: 'idle', isDirty: false });
  assert.equal(clean.visible, false, '没有改动就没有按钮可点，不该常驻一个灰按钮');

  const dirty = getPageSaveAction({ saveState: 'idle', isDirty: true });
  assert.equal(dirty.visible, true);
  assert.equal(dirty.label, '保存设置');
  assert.equal(dirty.hint, '有未保存的修改');

  // 保存过程中条不能消失，否则看不到进度也点不了重试
  const saving = getPageSaveAction({ saveState: 'saving', isDirty: true });
  assert.equal(saving.visible, true);
  assert.equal(saving.loading, true);
  assert.equal(saving.label, '保存中...');

  const failed = getPageSaveAction({ saveState: 'error', isDirty: true });
  assert.equal(failed.visible, true);
  assert.equal(failed.hint, '保存失败');
  assert.equal(failed.hintToneClassName, 'text-destructive');

  const partial = getPageSaveAction({ saveState: 'saved_partial', isDirty: true });
  assert.match(partial.hint, /服务启动失败/);

  // 保存成功：isDirty 归零，整条收起，不需要额外的计时器
  assert.equal(getPageSaveAction({ saveState: 'saved', isDirty: false }).visible, false);
});
