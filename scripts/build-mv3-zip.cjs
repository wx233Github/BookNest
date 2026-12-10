const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');

const projectRoot = process.cwd();
const distRoot = join(projectRoot, 'dist');
const outputFile = join(projectRoot, 'booknest-mv3.zip');

if (!existsSync(join(distRoot, 'manifest.json'))) {
  throw new Error('dist/manifest.json not found. Run npm run build first.');
}

execFileSync('python3', ['-c', `
import os, zipfile
root = ${JSON.stringify(distRoot)}
target = ${JSON.stringify(outputFile)}
with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED) as zf:
    for current_root, _, files in os.walk(root):
        for name in files:
            full_path = os.path.join(current_root, name)
            arcname = os.path.relpath(full_path, root)
            zf.write(full_path, arcname)
print(target)
`], { stdio: 'inherit' });

console.log('MV3 package written to booknest-mv3.zip');
