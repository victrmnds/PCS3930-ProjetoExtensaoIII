// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // supabase/functions roda em Deno, com outras regras de importação
    ignores: ['dist/*', '.expo/*', 'supabase/functions/*'],
  },
]);
