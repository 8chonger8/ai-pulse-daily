import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, 'shared'),
      '@': path.resolve(__dirname, 'src'),
    },
  },
  test: {
    environment: 'node',
    include: ['pipeline/__tests__/**/*.test.ts', 'shared/__tests__/**/*.test.ts'],
    globals: false,
  },
});
