// Regenerates expo-router's typed-route declarations (.expo/types/router.d.ts)
// without starting the dev server, so `typecheck` works on a clean checkout/CI.
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
process.env.EXPO_ROUTER_APP_ROOT = path.join(projectRoot, 'src/app');

// Resolve @expo/router-server the same way the Expo CLI does (it may be nested under it).
const cliDir = path.dirname(require.resolve('@expo/cli/package.json', { paths: [projectRoot] }));
const typedRoutes = require(
  require.resolve('@expo/router-server/build/typed-routes', { paths: [cliDir, projectRoot] }),
);
typedRoutes.regenerateDeclarations(path.join(projectRoot, '.expo/types'), {});
