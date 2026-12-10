const { mkdirSync, writeFileSync, cpSync, existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

const projectRoot = process.cwd();
const androidDistRoot = join(projectRoot, 'dist-android-chromium');

mkdirSync(androidDistRoot, { recursive: true });

const rootManifestPath = join(projectRoot, 'manifest.json');
const rootManifest = JSON.parse(readFileSync(rootManifestPath, 'utf8'));

const androidManifest = {
  manifest_version: 2,
  name: rootManifest.name,
  version: rootManifest.version,
  description: rootManifest.description,
  permissions: Array.from(new Set([
    ...(rootManifest.permissions ?? []),
    ...(rootManifest.host_permissions ?? []),
    'webRequestBlocking',
  ])).filter((permission) => permission !== 'webRequestAuthProvider'),
  background: {
    page: 'background/index.html',
    persistent: true,
  },
  content_scripts: rootManifest.content_scripts,
  icons: rootManifest.icons,
  browser_action: {
    default_popup: rootManifest.action?.default_popup,
    default_icon: rootManifest.action?.default_icon,
  },
  options_ui: rootManifest.options_ui,
};

writeFileSync(join(androidDistRoot, 'manifest.json'), JSON.stringify(androidManifest, null, 2));

for (const dir of ['icons', 'assets', 'popup', 'options', 'review', 'auto-organize', 'preview']) {
  const source = join(projectRoot, 'dist', dir);
  const target = join(androidDistRoot, dir);
  if (existsSync(source)) {
    cpSync(source, target, { recursive: true });
  }
}

mkdirSync(join(androidDistRoot, 'background'), { recursive: true });

for (const file of ['background.js', 'content-script.js']) {
  const source = join(projectRoot, 'dist', file);
  const target = join(androidDistRoot, file);
  if (existsSync(source)) {
    cpSync(source, target);
  }
}

const backgroundPage = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>BookNest Background</title>
  </head>
  <body>
    <script type="module" src="../background.js"></script>
  </body>
</html>
`;

writeFileSync(join(androidDistRoot, 'background', 'index.html'), backgroundPage);

console.log('Android Chromium distribution prepared at dist-android-chromium/');
