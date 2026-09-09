const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { findMissingDistFiles, getManifestReferencedFiles } = require('./lib/dist-contract.cjs');

const projectRoot = process.cwd();
const distRoot = join(projectRoot, 'dist');
const manifest = JSON.parse(readFileSync(join(distRoot, 'manifest.json'), 'utf8'));
const requiredFiles = [
  'manifest.json',
  'review/index.html',
  'auto-organize/index.html',
  ...getManifestReferencedFiles(manifest),
];

const missing = findMissingDistFiles({ distRoot, requiredFiles });

if (missing.length > 0) {
  console.error('缺少最终扩展包文件:');
  for (const file of missing) {
    console.error(`- dist/${file}`);
  }
  process.exit(1);
}

console.log('✅ dist 交付物完整，可用于导入/验证');
