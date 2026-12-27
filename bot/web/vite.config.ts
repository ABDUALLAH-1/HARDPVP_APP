import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@rockhard/shared': path.resolve(__dirname, '../shared/src/index.ts'),
      '@hardpvp/brand/logo': path.resolve(__dirname, '../../packages/brand/src/logo.tsx'),
      '@hardpvp/brand/theme.css': path.resolve(__dirname, '../../packages/brand/src/theme.css'),
      '@hardpvp/ui/staff': path.resolve(__dirname, '../../packages/ui/src/staff/index.ts'),
      '@hardpvp/ui/shapes.css': path.resolve(__dirname, '../../packages/ui/src/shapes.css'),
      '@hardpvp/ui': path.resolve(__dirname, '../../packages/ui/src/index.ts'),
      '@hardpvp/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts'),
      '@': path.resolve(__dirname, './src'),
    },
    // The packages of the app lie outside this workspace and must use what is installed for the dashboard.
    dedupe: ['react', 'react-dom', '@heroui/react', 'lucide-react', 'zod'],
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/');
          if (normalized.includes('/node_modules/')) {
            if (
              normalized.includes('/node_modules/react/') ||
              normalized.includes('/node_modules/react-dom/') ||
              normalized.includes('/node_modules/scheduler/')
            ) {
              return 'react-vendor';
            }
            if (normalized.includes('/node_modules/react-router')) {
              return 'router';
            }
            if (
              normalized.includes('/node_modules/@heroui/') ||
              normalized.includes('/node_modules/@react-aria/') ||
              normalized.includes('/node_modules/react-aria') ||
              normalized.includes('/node_modules/@react-stately/')
            ) {
              return 'ui-vendor';
            }
            if (normalized.includes('/node_modules/i18next') || normalized.includes('/node_modules/react-i18next')) {
              return 'i18n';
            }
            if (normalized.includes('/node_modules/lucide-react/')) return 'icons';
            if (normalized.includes('/node_modules/zod/')) return 'zod';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5174,
    proxy: {
      '/api': 'http://localhost:20027',
    },
  },
});
