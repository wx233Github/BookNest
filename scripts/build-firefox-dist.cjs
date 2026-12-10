const { mkdirSync, writeFileSync, cpSync, existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

const projectRoot = process.cwd();
const firefoxDistRoot = join(projectRoot, 'dist-firefox');

mkdirSync(firefoxDistRoot, { recursive: true });
mkdirSync(join(firefoxDistRoot, 'background'), { recursive: true });

const rootManifestPath = join(projectRoot, 'manifest.json');
const rootManifest = JSON.parse(readFileSync(rootManifestPath, 'utf8'));

const firefoxManifest = {
  manifest_version: 2,
  name: rootManifest.name,
  version: rootManifest.version,
  description: rootManifest.description,
  permissions: Array.from(new Set([
    ...(rootManifest.permissions ?? []),
    ...(rootManifest.host_permissions ?? []),
    'webRequestBlocking',
  ])).filter((permission) => permission !== 'webRequestAuthProvider'),
  browser_specific_settings: {
    gecko: {
      id: 'booknest@bookmark-assistant.local',
      strict_min_version: '120.0',
    },
    gecko_android: {
      strict_min_version: '120.0',
    },
  },
  background: {
    page: 'background/index.html',
  },
  content_scripts: rootManifest.content_scripts,
  icons: rootManifest.icons,
  browser_action: {
    default_popup: rootManifest.action?.default_popup,
    default_icon: rootManifest.action?.default_icon,
  },
  options_ui: rootManifest.options_ui,
};

writeFileSync(join(firefoxDistRoot, 'manifest.json'), JSON.stringify(firefoxManifest, null, 2));

for (const dir of ['icons', 'assets', 'popup', 'options', 'review', 'auto-organize', 'preview', 'background']) {
  const source = join(projectRoot, 'dist', dir);
  const target = join(firefoxDistRoot, dir);
  if (existsSync(source)) {
    cpSync(source, target, { recursive: true });
  }
}

for (const file of ['content-script.js']) {
  const source = join(projectRoot, 'dist', file);
  const target = join(firefoxDistRoot, file);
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

writeFileSync(join(firefoxDistRoot, 'background', 'index.html'), backgroundPage);

console.log('Firefox distribution prepared at dist-firefox/');
