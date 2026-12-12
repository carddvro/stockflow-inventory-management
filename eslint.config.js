// ESLint 9 "flat" configuration.
// Run with: npm run lint
const js = require('@eslint/js');
const globals = require('globals');

const sharedRules = {
  'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
  eqeqeq: ['error', 'always'],
  'no-var': 'error',
  'prefer-const': 'error',
};

module.exports = [
  { ignores: ['node_modules/', 'coverage/'] },

  js.configs.recommended,

  // Back end: Node.js (CommonJS)
  {
    files: ['src/**/*.js', 'db/**/*.js', 'tests/**/*.js', 'eslint.config.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: { ...globals.node },
    },
    rules: sharedRules,
  },

  // Jest test files
  {
    files: ['tests/**/*.js'],
    languageOptions: { globals: { ...globals.jest } },
  },

  // Front end: classic browser scripts loaded with <script> tags.
  // Each shared module defines one global that later scripts use.
  {
    files: ['public/js/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: {
        ...globals.browser,
        bootstrap: 'readonly',
        Chart: 'readonly',
        Api: 'readonly',
        UI: 'readonly',
        Auth: 'readonly',
        Layout: 'readonly',
      },
    },
    rules: {
      ...sharedRules,
      // api.js, ui.js, auth.js and layout.js each declare one top-level
      // constant that the page scripts use, so it is "unused" in its own file.
      'no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_', varsIgnorePattern: '^(Api|UI|Auth|Layout)$' },
      ],
      'no-redeclare': ['error', { builtinGlobals: false }],
    },
  },
];
