import test from 'node:test';
import assert from 'node:assert/strict';

import { WebDAVRequestError } from '@/core/webdav/client';
import { describeWebdavError } from '@/lib/webdav-error-messages';

const makeError = (status: number | undefined, message = '请求失败') =>
  new WebDAVRequestError(message, { status, path: '/x', operation: 'upload' });

test('401 / 403 归为认证失败，提示检查账号密码', () => {
  for (const status of [401, 403]) {
    const result = describeWebdavError(makeError(status));
    assert.equal(result.kind, 'auth');
    assert.match(result.message, /用户名或密码/);
  }
});

test('404 归为文件不存在', () => {
  const result = describeWebdavError(makeError(404));
  assert.equal(result.kind, 'not_found');
  assert.match(result.message, /不存在/);
});

test('5xx 归为服务器错误并带上状态码', () => {
  const result = describeWebdavError(makeError(503));
  assert.equal(result.kind, 'server');
  assert.match(result.message, /503/);
});

test('网络层 TypeError 归为网络连接失败', () => {
  const result = describeWebdavError(new TypeError('Failed to fetch'));
  assert.equal(result.kind, 'network');
  assert.match(result.message, /网络连接失败/);
});

test('加密错误原样透出，供用户先设置密码', () => {
  const result = describeWebdavError(new Error('云端数据已加密，请先设置云端加密密码。'));
  assert.equal(result.kind, 'encrypted');
  assert.match(result.message, /已加密/);
});

test('未知状态保留原始错误信息', () => {
  const result = describeWebdavError(makeError(418, '我是一把茶壶'));
  assert.equal(result.kind, 'unknown');
  assert.equal(result.message, '我是一把茶壶');
});

test('非 Error 值兜底为未知错误', () => {
  assert.equal(describeWebdavError('boom').kind, 'unknown');
  assert.equal(describeWebdavError(null).message, '未知错误');
});
