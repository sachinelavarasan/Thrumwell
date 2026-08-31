// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', '.expo/*', 'expo-env.d.ts'],
  },
  {
    rules: {
      // New opinionated rule in eslint-config-expo 57; the Expo scaffold's own
      // hydration hooks trip it. Keep as a warning rather than a hard error.
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
]);
