import assert from 'node:assert/strict';
import test from 'node:test';
import { selectBackupsForCleanup } from '@/core/webdav/manifest';

test('备份达到上限时只清理最早的普通备份', () => {
  const toDelete = selectBackupsForCleanup([
    { filename: 'new.json' },
    { filename: 'anchor.json', permanent: true },
    { filename: 'old.json' },
  ], 1);

  assert.deepEqual(toDelete.map((backup) => backup.filename), ['old.json']);
});

test('永久保留备份不占用普通备份保留上限', () => {
  const toDelete = selectBackupsForCleanup([
    { filename: 'anchor.json', permanent: true },
    { filename: 'new.json' },
    { filename: 'old.json' },
  ], 1);

  assert.deepEqual(toDelete.map((backup) => backup.filename), ['old.json']);
});
