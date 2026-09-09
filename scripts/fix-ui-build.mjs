import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const buildRoot = join(process.cwd(), 'ui-build');
const outputDir = join(process.cwd(), 'dist');

rmSync(outputDir, { recursive: true, force: true });
mkdirSync(outputDir, { recursive: true });

for (const entry of readdirSync(buildRoot, { withFileTypes: true })) {
  const sourcePath = join(buildRoot, entry.name);
  const targetPath = join(outputDir, entry.name);

  if (entry.isDirectory()) {
    cpSync(sourcePath, targetPath, { recursive: true });
    continue;
  }

  cpSync(sourcePath, targetPath);
}

if (!existsSync(join(outputDir, 'popup', 'index.html'))) {
  throw new Error('popup/index.html was not generated into dist');
}

if (!existsSync(join(outputDir, 'options', 'index.html'))) {
  throw new Error('options/index.html was not generated into dist');
}

if (!existsSync(join(outputDir, 'review', 'index.html'))) {
  throw new Error('review/index.html was not generated into dist');
}

if (!existsSync(join(outputDir, 'auto-organize', 'index.html'))) {
  throw new Error('auto-organize/index.html was not generated into dist');
}

if (!existsSync(join(outputDir, 'content-script.js'))) {
  throw new Error('content-script.js was not generated into dist');
}
