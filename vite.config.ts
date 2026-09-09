import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  build: {
    outDir: 'ui-build',
    emptyOutDir: true,
    cssCodeSplit: false,
    rollupOptions: {
      input: {
        popup: resolve(__dirname, 'popup/index.html'),
        options: resolve(__dirname, 'options/index.html'),
        review: resolve(__dirname, 'review/index.html'),
        'auto-organize': resolve(__dirname, 'auto-organize/index.html'),
        'review-bookmark-ui-proposals': resolve(__dirname, 'preview/review-bookmark-ui-proposals.html'),
        'review-progress-jump-preview': resolve(__dirname, 'preview/review-progress-jump-preview.html'),
        'review-results-optimization-preview': resolve(__dirname, 'preview/review-results-optimization-preview.html'),
        'sync-center-redesign-preview': resolve(__dirname, 'preview/sync-center-redesign-preview.html'),
        background: resolve(__dirname, 'background/index.ts'),
        'content-script': resolve(__dirname, 'src/content-script.ts'),
      },
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          icons: ['lucide-react'],
        },
        assetFileNames: 'assets/[name]-[hash][extname]',
        entryFileNames: (chunkInfo) => {
          if (chunkInfo.name === 'background') {
            return 'background.js';
          }
          if (chunkInfo.name === 'content-script') {
            return 'content-script.js';
          }
          return 'assets/[name]-[hash].js';
        },
      },
    },
  },
});
