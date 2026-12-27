import { defineConfig } from 'vitest/config';
import { linked } from './web/linked';

export default defineConfig({
  resolve: linked,
  test: {
    globals: true,
    environment: 'node',
    include: [
      'deploy/__tests__/**/*.test.ts',
      'shared/src/__tests__/**/*.test.ts',
      'server/src/__tests__/**/*.test.ts',
      'web/src/__tests__/**/*.test.ts',
    ],
  },
});
