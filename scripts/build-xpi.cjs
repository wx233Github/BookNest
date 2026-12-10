const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');

const projectRoot = process.cwd();
const firefoxDistRoot = join(projectRoot, 'dist-firefox');
const outputFile = join(projectRoot, 'booknest-firefox.xpi');

if (!existsSync(join(firefoxDistRoot, 'manifest.json'))) {
  throw new Error('dist-firefox/manifest.json not found. Run build:firefox first.');
}

execFileSync('python3', ['-c', `
import os, zipfile
root = ${JSON.stringify(firefoxDistRoot)}
target = ${JSON.stringify(outputFile)}
with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED) as zf:
    for current_root, _, files in os.walk(root):
        for name in files:
            full_path = os.path.join(current_root, name)
            arcname = os.path.relpath(full_path, root)
            zf.write(full_path, arcname)
print(target)
`], { stdio: 'inherit' });

console.log('XPI package written to booknest-firefox.xpi');
