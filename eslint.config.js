/**
 * ESLint flat config for Accrete. Lints all TypeScript and React sources with
 * the recommended JS, typescript-eslint and React Hooks rule sets. Build
 * output in dist/ is ignored.
 */
import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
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
    ],
    languageOptions: {
      // Every entry point (pages and the background worker) runs in a browser context.
      globals: globals.browser,
    },
  },
])
