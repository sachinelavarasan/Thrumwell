// Metro config for use inside the Thrumwell npm-workspaces monorepo.
// Expo SDK 52+ auto-detects monorepos, but we set this explicitly because the
// workspace packages (@thrumwell/shared, @thrumwell/nutrition-core) are shipped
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

// The workspace packages (@thrumwell/shared, @thrumwell/nutrition-core) are
// authored as NodeNext ESM TypeScript: their relative imports carry a `.js`
// extension that actually points at a `.ts` source file. tsc and Node resolve
// that; Metro does not, so for imports originating inside `packages/*/src` we
// retry resolution with the extension stripped and let `sourceExts` find the
// `.ts`/`.tsx` file.
const upstreamResolveRequest = config.resolver.resolveRequest;
// @noble/hashes 1.x maps "./crypto" to "./crypto.js" in its `browser` field,
// a subpath its `exports` don't list, so Metro warns before falling back to
// that same file. Resolve it directly (the non-Node build, as on device).
const NOBLE_CRYPTO = path.resolve(monorepoRoot, 'node_modules/@noble/hashes/crypto.js');
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === '@noble/hashes/crypto') {
    return { type: 'sourceFile', filePath: NOBLE_CRYPTO };
  }
  const isRelative =
    moduleName.startsWith('./') || moduleName.startsWith('../');
  if (
    isRelative &&
    moduleName.endsWith('.js') &&
    context.originModulePath.includes(`${path.sep}packages${path.sep}`)
  ) {
    try {
      return context.resolveRequest(
        context,
        moduleName.slice(0, -'.js'.length),
        platform,
      );
    } catch {
      // fall through to the default resolver below
    }
  }
  return (upstreamResolveRequest ?? context.resolveRequest)(
    context,
    moduleName,
    platform,
  );
};

module.exports = config;
