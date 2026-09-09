import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { getManifestReferencedFiles, findMissingDistFiles } = require('../../../scripts/lib/dist-contract.cjs') as {
  getManifestReferencedFiles: (manifest: Record<string, unknown>) => string[];
  findMissingDistFiles: (payload: { distRoot: string; requiredFiles: string[] }) => string[];
};

test('dist-contract 会提取 manifest 引用的关键文件', () => {
  const manifest = JSON.parse(readFileSync(join(process.cwd(), 'manifest.json'), 'utf8')) as Record<string, unknown>;

  const files = getManifestReferencedFiles(manifest);

  assert.equal(files.includes('background.js'), true);
  assert.equal(files.includes('content-script.js'), true);
  assert.equal(files.includes('popup/index.html'), true);
  assert.equal(files.includes('options/index.html'), true);
  assert.equal(files.includes('icons/icon16.png'), true);
  assert.equal(files.includes('icons/icon48.png'), true);
  assert.equal(files.includes('icons/icon128.png'), true);
});

test('dist-contract 会返回缺失的产物路径', () => {
  const distRoot = mkdtempSync(join(tmpdir(), 'dist-contract-'));
  mkdirSync(join(distRoot, 'popup'), { recursive: true });
  writeFileSync(join(distRoot, 'manifest.json'), '{}');
  writeFileSync(join(distRoot, 'popup/index.html'), '<!doctype html>');

  const missing = findMissingDistFiles({
    distRoot,
    requiredFiles: ['manifest.json', 'popup/index.html', 'missing.js'],
  });

  assert.deepEqual(missing, ['missing.js']);
});
