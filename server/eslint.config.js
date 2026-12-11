// Light linting for the API: the recommended rule set, Node globals.
// No stylistic rules — formatting stays as written.
const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: { ...globals.node },
    },
  },
  {
    ignores: ['node_modules/**'],
  },
];
