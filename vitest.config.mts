import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@shared': resolve(import.meta.dirname, 'src/shared'),
      '@main': resolve(import.meta.dirname, 'src/main'),
      '@renderer': resolve(import.meta.dirname, 'src/renderer')
    }
  },
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/validators/**/*.test.ts'],
    environment: 'node',
    pool: 'forks',
    coverage: {
      provider: 'v8',
      include: ['src/main/db/**', 'src/main/library/**', 'src/main/backup/**', 'src/main/storage/**', 'src/main/ipc/**', 'src/main/bootstrap.ts', 'src/shared/**', 'src/renderer/stores/**'],
      exclude: ['**/*.d.ts'],
      thresholds: { lines: 80, functions: 80, statements: 80, branches: 70 }
    }
  }
})
