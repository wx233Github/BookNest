const { existsSync } = require('node:fs');
const { join } = require('node:path');

const getManifestReferencedFiles = (manifest) => {
  const files = new Set();

  if (manifest?.background?.service_worker) {
    files.add(manifest.background.service_worker);
  }

  for (const contentScript of manifest?.content_scripts ?? []) {
    for (const scriptPath of contentScript?.js ?? []) {
      files.add(scriptPath);
    }
  }

  if (manifest?.action?.default_popup) {
    files.add(manifest.action.default_popup);
  }

  for (const iconPath of Object.values(manifest?.action?.default_icon ?? {})) {
    files.add(iconPath);
  }

  if (manifest?.options_ui?.page) {
    files.add(manifest.options_ui.page);
  }

  for (const iconPath of Object.values(manifest?.icons ?? {})) {
    files.add(iconPath);
  }

  return [...files];
};

const findMissingDistFiles = ({ distRoot, requiredFiles }) =>
  requiredFiles.filter((relativePath) => !existsSync(join(distRoot, relativePath)));

module.exports = {
  getManifestReferencedFiles,
  findMissingDistFiles,
};
