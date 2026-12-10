const { existsSync, readdirSync, readFileSync, rmSync, mkdtempSync, copyFileSync, cpSync } = require('node:fs');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');
const { tmpdir } = require('node:os');

/**
 * 用仓库里的 extension-key.pem 把 dist 打签名成 CRX3。
 *
 * 为什么要 .crx：部分 Chromium 衍生浏览器（含 Android 上的若干发行版）不接受解压目录或
 * 普通 zip，只认带签名的 .crx（报错形如 "That file is not a packed extension... Bare installs
 * signed .crx files only."）。签名必须沿用 extension-key.pem，换钥会改变扩展 ID。
 */
const projectRoot = process.cwd();
const distRoot = join(projectRoot, 'dist');
const keyPath = join(projectRoot, 'extension-key.pem');
const outputFile = join(projectRoot, 'booknest-mv3.crx');

if (!existsSync(join(distRoot, 'manifest.json'))) {
  throw new Error('dist/manifest.json not found. Run npm run build first.');
}
if (!existsSync(keyPath)) {
  throw new Error('extension-key.pem not found：签名必须沿用仓库内的密钥，换钥会改变扩展 ID。');
}

const resolveChrome = () => {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;

  const playwrightRoot = join(process.env.HOME ?? '/root', '.cache/ms-playwright');
  if (existsSync(playwrightRoot)) {
    // 取版本号最大的那个 chromium（目录名形如 chromium-1243）
    const versions = readdirSync(playwrightRoot)
      .filter((name) => /^chromium-\d+$/.test(name))
      .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
    for (const version of versions) {
      for (const candidate of [
        join(playwrightRoot, version, 'chrome-linux64', 'chrome'),
        join(playwrightRoot, version, 'chrome-linux', 'chrome'),
      ]) {
        if (existsSync(candidate)) return candidate;
      }
    }
  }

  for (const candidate of ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']) {
    if (existsSync(candidate)) return candidate;
  }

  throw new Error('找不到可用于打包 CRX 的 Chromium：设置 CHROME_BIN 指向 chrome 可执行文件。');
};

const chrome = resolveChrome();

// --pack-extension 会在源目录旁生成 <dir>.crx，所以在临时副本上操作，避免污染 dist
const workDir = mkdtempSync(join(tmpdir(), 'booknest-crx-'));
const sourceDir = join(workDir, 'extension');
cpSync(distRoot, sourceDir, { recursive: true });
const keyCopy = join(workDir, 'extension-key.pem');
copyFileSync(keyPath, keyCopy);

try {
  execFileSync(chrome, [
    '--no-sandbox',
    '--disable-gpu',
    `--pack-extension=${sourceDir}`,
    `--pack-extension-key=${keyCopy}`,
  ], { stdio: 'pipe' });

  const packed = `${sourceDir}.crx`;
  if (!existsSync(packed)) {
    throw new Error('Chromium 没有产出 .crx，打包失败。');
  }

  // 校验确实是 CRX3，而不是空文件或被截断的产物
  const header = readFileSync(packed).subarray(0, 8);
  const isCrx3 = header.subarray(0, 4).toString('ascii') === 'Cr24' && header.readUInt32LE(4) === 3;
  if (!isCrx3) {
    throw new Error('产出的文件不是 CRX3 格式。');
  }

  copyFileSync(packed, outputFile);
  console.log(`CRX3 package signed with extension-key.pem → ${outputFile}`);
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
