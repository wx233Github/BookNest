const { mkdirSync, writeFileSync, copyFileSync, cpSync, existsSync, readFileSync } = require('node:fs');
const { join, dirname } = require('node:path');

const projectRoot = process.cwd();
const distRoot = join(projectRoot, 'dist');

mkdirSync(distRoot, { recursive: true });

// Read manifest from root directory instead of hardcoding
const rootManifestPath = join(projectRoot, 'manifest.json');
const manifest = JSON.parse(readFileSync(rootManifestPath, 'utf8'));
writeFileSync(join(distRoot, 'manifest.json'), JSON.stringify(manifest, null, 2));

// Copy icons directory
const iconsSrc = join(projectRoot, 'icons');
const iconsDest = join(distRoot, 'icons');
if (existsSync(iconsSrc)) {
  cpSync(iconsSrc, iconsDest, { recursive: true });
  console.log('✓ Copied icons/ to dist/');
}

// Copy ui-build assets if needed
const uiBuildAssets = join(projectRoot, 'ui-build', 'assets');
const distAssets = join(distRoot, 'assets');
if (existsSync(uiBuildAssets)) {
  cpSync(uiBuildAssets, distAssets, { recursive: true });
  console.log('✓ Copied assets/ to dist/');
}

console.log('✅ Build distribution prepared!');
