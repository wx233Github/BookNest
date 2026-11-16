import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_LOG_COUNT, dedupeLogIds, pruneLogs, type ExtensionLogEntry } from '@/lib/logs';

const NOW = Date.parse('2026-11-17T02:00:00+08:00');

const makeLog = (id: string, minutesAgo: number, message = '消息'): ExtensionLogEntry => ({
  id,
  at: new Date(NOW - minutesAgo * 60 * 1000).toISOString(),
  message,
  level: 'info',
});

test('重复的日志 id 被改成唯一值，内容保持不变', () => {
  const logs = [makeLog('log-100', 1, 'A'), makeLog('log-100', 2, 'B'), makeLog('log-100', 3, 'C')];

  const result = dedupeLogIds(logs);

  assert.deepEqual(result.map((log) => log.id), ['log-100', 'log-100~1', 'log-100~2']);
  assert.deepEqual(result.map((log) => log.message), ['A', 'B', 'C']);
});

test('id 本来就唯一时不做任何改动', () => {
  const logs = [makeLog('log-a', 1), makeLog('log-b', 2)];

  assert.deepEqual(dedupeLogIds(logs).map((log) => log.id), ['log-a', 'log-b']);
});

test('pruneLogs 输出的 id 一定唯一（修复撞号的已存日志）', () => {
  const logs = [makeLog('log-100', 1), makeLog('log-100', 2), makeLog('log-101', 3), makeLog('log-101', 4)];

  const ids = pruneLogs(logs, NOW).map((log) => log.id);

  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(ids, ['log-100', 'log-100~1', 'log-101', 'log-101~1']);
});

test('pruneLogs 按时间倒序、丢弃过期条目并限制条数', () => {
  const logs = [
    makeLog('old', 60 * 24 * 15),
    makeLog('recent', 1),
    makeLog('middle', 30),
  ];

  assert.deepEqual(pruneLogs(logs, NOW).map((log) => log.id), ['recent', 'middle']);

  const many = Array.from({ length: MAX_LOG_COUNT + 5 }, (_, index) => makeLog(`log-${index}`, index));
  assert.equal(pruneLogs(many, NOW).length, MAX_LOG_COUNT);
});
