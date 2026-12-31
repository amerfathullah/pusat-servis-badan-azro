import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    testTimeout: 30_000,
    include: ['tests/rules/**/*.test.ts'],
    // Every file shares one emulator database.
    fileParallelism: false,
  },
})
