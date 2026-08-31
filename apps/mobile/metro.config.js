// Metro config for use inside the NutriSnap npm-workspaces monorepo.
// Expo SDK 52+ auto-detects monorepos, but we set this explicitly because the
// workspace packages (@nutrisnap/shared, @nutrisnap/nutrition-core) are shipped
// as TypeScript source via a "react-native" export condition.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('node:path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [monorepoRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

module.exports = config;
