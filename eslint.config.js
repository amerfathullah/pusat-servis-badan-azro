import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import { defineConfig, globalIgnores } from 'eslint/config'
import tseslint from 'typescript-eslint'

export default defineConfig(
  globalIgnores(['dist', 'dist-emulator', 'playwright-report', 'test-results', '.agents', '.claude']),
  js.configs.recommended,
  tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  {
    // Screens go through the data layer and never touch Firebase themselves.
    files: ['src/ui/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['firebase', 'firebase/*', '@firebase/*'] }],
    },
  },
)
