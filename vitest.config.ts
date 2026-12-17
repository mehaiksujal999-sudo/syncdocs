import { defineConfig } from 'vitest/config'
import { useTestDatabase } from './scripts/test-db.ts'
import react from '@vitejs/plugin-react'
useTestDatabase()
export default defineConfig({
  plugins: [react()],
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    testTimeout: 20000,
    hookTimeout: 15000,
    fileParallelism: false,
  },
})
