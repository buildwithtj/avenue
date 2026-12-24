const spfxProfile = require('@microsoft/eslint-config-spfx/lib/flat-profiles/react');

module.exports = [
  { ignores: ['sharepoint/solution/**', 'scripts/**', 'temp/**'] },
  ...spfxProfile,
  {
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: {
      parserOptions: {
        tsconfigRootDir: __dirname,
        project: './tsconfig.json'
      }
    }
  },
  {
    // SharePoint returns null for an empty column, and null is how a column is cleared.
    files: ['src/staff/**', 'src/webparts/avenueStaff/**'],
    rules: { '@rushstack/no-new-null': 'off' }
  }
];
