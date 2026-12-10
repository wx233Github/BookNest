const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');

const projectRoot = process.cwd();
const androidDistRoot = join(projectRoot, 'dist-android-chromium');
const outputFile = join(projectRoot, 'booknest-android-chromium.zip');

if (!existsSync(join(androidDistRoot, 'manifest.json'))) {
  throw new Error('dist-android-chromium/manifest.json not found. Run build:android-chromium first.');
}

execFileSync('python3', ['-c', `
import os, zipfile
root = ${JSON.stringify(androidDistRoot)}
target = ${JSON.stringify(outputFile)}
with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED) as zf:
    for current_root, _, files in os.walk(root):
        for name in files:
            full_path = os.path.join(current_root, name)
            arcname = os.path.relpath(full_path, root)
            zf.write(full_path, arcname)
print(target)
`], { stdio: 'inherit' });

console.log('Android Chromium package written to booknest-android-chromium.zip');
