import js from '@eslint/js';
import globals from 'globals';
import security from 'eslint-plugin-security';

export default [
  {
    ignores: [
      'node_modules/',
      'coverage/',
      'public-mobile/vendor/',
      'capacitor-app/android/',
      'kotlin-app/',
    ],
  },
  js.configs.recommended,
  security.configs.recommended,
  {
    rules: {
      // Every fs path here comes from config or multer's own temp names, and
      // these two rules flag each one; they stay off rather than add 70
      // suppressions. The rest of the plugin (eval, unsafe regex, child
      // process, timing attacks, bidi characters) warns, and --max-warnings=0
      // turns any warning into a failed lint run.
      'security/detect-non-literal-fs-filename': 'off',
      'security/detect-object-injection': 'off',
    },
  },
  {
    rules: {
      // Empty catch blocks are used on purpose for best-effort cleanup.
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
    },
  },
  {
    files: [
      'server.js',
      'src/**/*.js',
      'scripts/**/*.mjs',
      'test/**/*.js',
      'e2e/**/*.js',
      '*.config.js',
    ],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['public/**/*.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['public-mobile/**/*.js'],
    languageOptions: { globals: globals.browser },
  },
];
