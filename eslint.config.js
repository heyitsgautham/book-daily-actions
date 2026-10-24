import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    ignores: [
      'node_modules/',
      'coverage/',
      'public-mobile/vendor/',
      'android/',
      'kotlin-app/',
    ],
  },
  js.configs.recommended,
  {
    rules: {
      // Empty catch blocks are used on purpose for best-effort cleanup.
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
    },
  },
  {
    files: ['server.js', 'src/**/*.js', 'scripts/**/*.mjs', 'test/**/*.js', '*.config.js'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['public/**/*.js'],
    languageOptions: { sourceType: 'script', globals: globals.browser },
  },
  {
    files: ['public-mobile/**/*.js'],
    languageOptions: { globals: globals.browser },
  },
];
