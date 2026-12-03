import js from '@eslint/js';

export default [
  {
    ignores: [
      'dist/**',
      'packages/*/dist/**',
      'coverage/**',
      '.stryker-tmp/**',
      'reports/mutation/**',
    ],
  },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      globals: { console: 'readonly', fetch: 'readonly' },
    },
  },
];
