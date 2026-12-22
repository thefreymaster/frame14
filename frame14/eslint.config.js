import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
  },
  {
    // Syntax the React Compiler can't compile yet, reported in the editor: a
    // component or hook with any of it runs uncompiled, and the build says
    // nothing. Only a hint — this plugin bundles its own, newer copy of the
    // compiler, which takes syntax the build's doesn't and says nothing of a
    // rule switched off (its rule-suppression rule reported neither of the
    // two `eslint-disable`s 0.189.3 removed). The guard is
    // tests/server/react-compiler.test.js, which runs the build's own.
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'react-hooks/todo': 'error',
    },
  },
  {
    // Chakra CLI snippets (`npx @chakra-ui/cli snippet add`) export part
    // aliases and a toaster store alongside their components.
    files: ['src/components/ui/**/*.tsx'],
    rules: {
      'react-refresh/only-export-components': 'off',
      '@typescript-eslint/no-empty-object-type': 'off',
    },
  },
])
