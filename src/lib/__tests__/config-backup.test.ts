import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildConfigBackupFile,
  CONFIG_BACKUP_FILE_FORMAT,
  createConfigBackupBundle,
  getConfigBackupScopeLabel,
  isConfigBackupScope,
  normalizeConfigBackupBundle,
  parseConfigBackupFile,
  summarizeConfigBackupBundle,
} from '@/lib/config-backup';
import { decryptConfigBackupBundle, encryptConfigBackupBundle } from '@/core/adapters/config-backup-cipher';
import { defaultSettings } from '@/lib/dashboard-defaults';
import type { Bookmark } from '@/core/types/bookmark';

const now = new Date('2026-11-26T10:00:00.000Z');
const bookmark = (id: string): Bookmark => ({
  id,
  title: id,
  url: `https://example.com/${id}`,
  parentId: 'root',
  createdAt: now.toISOString(),
  modifiedAt: now.toISOString(),
  platform: 'chrome',
});

describe('config-backup 纯函数', () => {
  it('scope 判定与标签', () => {
    assert.equal(isConfigBackupScope('settings'), true);
    assert.equal(isConfigBackupScope('all'), true);
    assert.equal(isConfigBackupScope('nope'), false);
    assert.equal(getConfigBackupScopeLabel('settings_bookmarks'), '设置 + 本地书签');
  });

  it('按范围收集数据', () => {
    const onlySettings = createConfigBackupBundle({ scope: 'settings', settings: defaultSettings, bookmarks: [bookmark('a')], now });
    assert.equal(onlySettings.bookmarks, undefined);
    assert.equal(onlySettings.logs, undefined);
    assert.equal(onlySettings.version, 1);

    const all = createConfigBackupBundle({
      scope: 'all',
      settings: defaultSettings,
      bookmarks: [bookmark('a')],
      logs: [{ id: 'l', at: now.toISOString(), message: 'x', level: 'info' }],
      suggestions: [],
      now,
    });
    assert.equal(all.logs?.length, 1);
    assert.deepEqual(summarizeConfigBackupBundle(all), {
      scopeLabel: '全部数据',
      bookmarkCount: 1,
      logCount: 1,
      suggestionCount: 0,
    });
  });

  it('settings 缺字段时与默认值深合并，关键字段类型不对则拒绝', () => {
    const partial = { version: 1, createdAt: now.toISOString(), scope: 'settings', settings: { general: {}, webdav: { baseUrl: 'https://dav.example' }, ai: { model: 'm' } } };
    const merged = normalizeConfigBackupBundle(partial);
    assert.ok(merged);
    assert.equal(merged.settings.webdav.enabled, defaultSettings.webdav.enabled);
    assert.equal(merged.settings.ai.baseUrl, defaultSettings.ai.baseUrl);
    assert.equal(merged.settings.webdav.baseUrl, 'https://dav.example');

    assert.equal(normalizeConfigBackupBundle({ ...partial, settings: { general: {} } }), null);
    assert.equal(
      normalizeConfigBackupBundle({ ...partial, settings: { general: {}, webdav: { enabled: 'yes', baseUrl: 'x' }, ai: {} } }),
      null
    );
  });

  it('过滤级别非法的日志条目', () => {
    const bundle = normalizeConfigBackupBundle({
      version: 1,
      createdAt: now.toISOString(),
      scope: 'all',
      settings: defaultSettings,
      logs: [
        { id: 'a', at: now.toISOString(), message: 'ok', level: 'info' },
        { id: 'b', at: now.toISOString(), message: 'bad', level: 'fatal' },
        { id: 'c', at: now.toISOString(), message: 1, level: 'error' },
      ],
    });
    assert.equal(bundle?.logs?.length, 1);
    assert.equal(bundle?.logs?.[0].id, 'a');
  });

  it('校验导入内容，丢弃版本或结构不符的包', () => {
    const good = createConfigBackupBundle({ scope: 'settings', settings: defaultSettings, now });
    assert.ok(normalizeConfigBackupBundle(good));
    assert.equal(normalizeConfigBackupBundle({ ...good, version: 2 }), null);
    assert.equal(normalizeConfigBackupBundle({ ...good, scope: 'x' }), null);
    assert.equal(normalizeConfigBackupBundle({ ...good, settings: null }), null);
    assert.equal(normalizeConfigBackupBundle(null), null);
  });
});

describe('config-backup 加密与文件格式', () => {
  it('加密后不含明文，解密可还原', async () => {
    const bundle = createConfigBackupBundle({
      scope: 'settings',
      settings: { ...defaultSettings, webdav: { ...defaultSettings.webdav, password: 'secret-pass' } },
      now,
    });
    const cipher = await encryptConfigBackupBundle(bundle);
    assert.ok(cipher.startsWith('CFGENC:v1:'));
    assert.equal(cipher.includes('secret-pass'), false);
    assert.equal(cipher.includes('"scope"'), false);

    const restored = await decryptConfigBackupBundle(cipher);
    assert.equal(restored?.scope, 'settings');
    assert.equal(restored?.settings.webdav.password, 'secret-pass');
  });

  it('密文损坏时返回 null', async () => {
    assert.equal(await decryptConfigBackupBundle('CFGENC:v1:bad:bad'), null);
    assert.equal(await decryptConfigBackupBundle('not-a-cipher'), null);
  });

  it('打包文件后能解析回同一载荷，并能拒绝别的 JSON', () => {
    const text = buildConfigBackupFile('CFGENC:v1:abc:def');
    assert.equal(parseConfigBackupFile(text), 'CFGENC:v1:abc:def');
    assert.equal(parseConfigBackupFile('{"format":"other","payload":"x"}'), null);
    assert.equal(parseConfigBackupFile('{"format":"shelvo-config-backup"}'), null);
    assert.equal(parseConfigBackupFile('not json'), null);
  });

  it('格式标识不带产品名，旧标识不再接受', () => {
    assert.equal(CONFIG_BACKUP_FILE_FORMAT, 'config-backup');
    assert.equal(parseConfigBackupFile(JSON.stringify({ format: 'config-backup', version: 1, payload: 'CFGENC:v1:a:b' })), 'CFGENC:v1:a:b');
    assert.equal(
      parseConfigBackupFile(JSON.stringify({ format: 'shelvo-config-backup', version: 1, payload: 'CFGENC:v1:a:b' })),
      null,
      '不做兼容：改名前的旧格式不再接受'
    );
  });
});
