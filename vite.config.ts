import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { createViteLlmProxyPlugin } from './server/llmProxy.mjs';

export default defineConfig({
  base: '/unaligned-game/',
  plugins: [react(), createViteLlmProxyPlugin()],
  server: {
    port: 5173,
    strictPort: false,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'lucide-react'],
          story: ['./src/data/story.ts', './src/data/endings.ts', './src/data/tribunals.ts'],
        },
      },
    },
  },
  test: {
    environment: 'node',
    globals: true,
    include: ['tests/**/*.test.ts'],
  },
});
