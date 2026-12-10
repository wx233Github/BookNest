import test from 'node:test';
import assert from 'node:assert/strict';

import {
  TOAST_MAX_VISIBLE,
  TOAST_DEFAULT_DURATION_MS,
  createToastEntry,
  enqueueToast,
  formatToastText,
  resolveToastDurationMs,
  type ToastEntry,
} from '../toast-queue';

const entry = (title: string, id: string, extra: Partial<ToastEntry> = {}) => createToastEntry({ title, ...extra }, id);

test('resolveToastDurationMs 成功/信息 3 秒收起，失败提示常驻', () => {
  assert.equal(resolveToastDurationMs(entry('已保存', 'a', { tone: 'success' })), TOAST_DEFAULT_DURATION_MS);
  // 失败要留到用户看完原因或主动关掉：3 秒自动消失会让人错过失败原因
  assert.equal(resolveToastDurationMs(entry('失败', 'b', { tone: 'error' })), 0);
  assert.equal(resolveToastDurationMs(entry('提示', 'c', { tone: 'info' })), TOAST_DEFAULT_DURATION_MS);
});

test('resolveToastDurationMs 显式时长优先于默认值', () => {
  assert.equal(resolveToastDurationMs(entry('已保存', 'a', { tone: 'success', durationMs: 1200 })), 1200);
  assert.equal(resolveToastDurationMs(entry('失败', 'b', { tone: 'error', durationMs: 0 })), 0);
});

test('enqueueToast 新的提示置顶，超出上限时丢弃最旧的一条', () => {
  let queue: ToastEntry[] = [];
  for (let index = 0; index < TOAST_MAX_VISIBLE + 1; index += 1) {
    queue = enqueueToast(queue, entry(`提示${index}`, `id-${index}`));
  }

  assert.equal(queue.length, TOAST_MAX_VISIBLE);
  assert.equal(queue[0].title, `提示${TOAST_MAX_VISIBLE}`);
  assert.equal(queue.some((item) => item.title === '提示0'), false);
});

test('enqueueToast 同 dedupeKey 合并为一条并累加计数', () => {
  const first = entry('上传到云端失败', 'id-1', { tone: 'error', dedupeKey: 'sync-push-failed' });
  let queue = enqueueToast([], first);
  queue = enqueueToast(queue, entry('上传到云端失败', 'id-2', { tone: 'error', dedupeKey: 'sync-push-failed' }));
  queue = enqueueToast(queue, entry('上传到云端失败', 'id-3', { tone: 'error', dedupeKey: 'sync-push-failed' }));

  assert.equal(queue.length, 1);
  assert.equal(queue[0].id, 'id-1');
  assert.equal(queue[0].count, 3);
});

test('enqueueToast 合并时保留先前的重试动作，不被后续空动作覆盖', () => {
  const retry = { label: '重试', onClick: () => {} };
  const first = entry('下载到本地失败', 'id-1', { tone: 'error', dedupeKey: 'pull-failed', action: retry });
  const queue = enqueueToast(enqueueToast([], first), entry('下载到本地失败', 'id-2', { tone: 'error', dedupeKey: 'pull-failed' }));

  assert.equal(queue[0].action, retry);
});

test('enqueueToast 合并时保留先前的「查看日志」动作', () => {
  const logs = { label: '查看日志', onClick: () => {} };
  const first = entry('上传到云端失败', 'id-1', { tone: 'error', dedupeKey: 'push-failed', secondaryAction: logs });
  const queue = enqueueToast(enqueueToast([], first), entry('上传到云端失败', 'id-2', { tone: 'error', dedupeKey: 'push-failed' }));

  assert.equal(queue[0].secondaryAction, logs);
});

test('createToastEntry 未指定 dedupeKey 时用标题作为合并键', () => {
  assert.equal(createToastEntry({ title: '已删除备份' }, 'id-1').dedupeKey, '已删除备份');
  assert.equal(createToastEntry({ title: '已删除备份', dedupeKey: 'backup-delete' }, 'id-2').dedupeKey, 'backup-delete');
});

test('formatToastText 填充占位符，缺失的占位符原样保留', () => {
  assert.equal(formatToastText('已恢复备份 {filename}', { filename: 'backup_1.json' }), '已恢复备份 backup_1.json');
  assert.equal(formatToastText('已清空 {count} 条日志', { count: 12 }), '已清空 12 条日志');
  assert.equal(formatToastText('已清空 {count} 条日志', {}), '已清空 {count} 条日志');
});
