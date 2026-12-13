// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const eslintPluginPrettierRecommended = require('eslint-plugin-prettier/recommended');

/** domain/ holds the money rules as pure functions: it must not know about UI, storage or other layers. */
const DOMAIN_IS_PURE = {
  files: ['src/domain/**'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: ['react', 'react-*', 'react/**', 'expo', 'expo-*', 'expo/**', '@expo/*'],
            message: 'domain/ holds pure money rules: no React or Expo (SQLite included).',
          },
          {
            // Covers both the `@/` alias and relative paths.
            group: [
              '**/data',
              '**/data/**',
              '**/features',
              '**/features/**',
              '**/app',
              '**/app/**',
            ],
            message: 'domain/ must not import other layers: data/ and features/ call domain/.',
          },
        ],
      },
    ],
  },
};

module.exports = defineConfig([
  expoConfig,
  eslintPluginPrettierRecommended,
  {
    ignores: ['dist/*'],
  },
  DOMAIN_IS_PURE,
]);
