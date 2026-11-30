import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // Synthesising a stack stages the Docker build context; that is slow on a cold disk.
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
