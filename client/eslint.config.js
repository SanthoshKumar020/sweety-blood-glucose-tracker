// Light linting for the React app: recommended rules + React rules
// (jsx-runtime: no need to import React in scope). Browser globals.
import js from '@eslint/js';
import react from 'eslint-plugin-react';
import globals from 'globals';

export default [
  js.configs.recommended,
  react.configs.flat.recommended,
  react.configs.flat['jsx-runtime'],
  {
    files: ['**/*.jsx', '**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser },
    },
    settings: { react: { version: 'detect' } },
    // This codebase does not use PropTypes (and does not install the
    // prop-types package): component props are small, documented by
    // usage, and covered by the Testing Library suite. Enforcing the
    // rule would mean adding PropTypes boilerplate to every component.
    rules: { 'react/prop-types': 'off' },
  },
  {
    ignores: ['dist/**', 'node_modules/**'],
  },
];
