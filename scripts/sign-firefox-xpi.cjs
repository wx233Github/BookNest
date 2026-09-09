const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { spawnSync } = require('node:child_process');

const projectRoot = process.cwd();
const firefoxDistRoot = join(projectRoot, 'dist-firefox');

if (!existsSync(join(firefoxDistRoot, 'manifest.json'))) {
  throw new Error('dist-firefox/manifest.json not found. Run npm run build:firefox first.');
}

const issuer = process.env.AMO_JWT_ISSUER;
const secret = process.env.AMO_JWT_SECRET;

if (!issuer || !secret) {
  console.error('缺少 Firefox AMO 签名凭据。');
  console.error('请设置环境变量 AMO_JWT_ISSUER 和 AMO_JWT_SECRET 后再执行。');
  console.error('参考文档：docs/FIREFOX_SIGNING.md');
  process.exit(1);
}

const result = spawnSync(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  [
    '--yes',
    'web-ext',
    'sign',
    '--source-dir',
    firefoxDistRoot,
    '--artifacts-dir',
    join(projectRoot, 'web-ext-artifacts'),
    '--channel',
    'unlisted',
    '--amo-base-url',
    'https://addons.mozilla.org/api/v5/',
  ],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      WEB_EXT_API_KEY: issuer,
      WEB_EXT_API_SECRET: secret,
    },
  }
);

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

console.log('✅ Firefox signed XPI generated into web-ext-artifacts/');
