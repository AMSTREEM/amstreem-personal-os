import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const output = fileURLToPath(new URL('../dist', import.meta.url));

export default defineConfig({
  root: here,
  publicDir: false,
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:3000' }
  },
  build: {
    outDir: output,
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('/node_modules/')) return;
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'vendor-react';
          if (/\/node_modules\/@tanstack\//.test(id)) return 'vendor-query';
          if (/\/node_modules\/@supabase\//.test(id)) return 'vendor-supabase';
          if (/\/node_modules\/motion\//.test(id)) return 'vendor-motion';
          if (/\/node_modules\/lucide-react\//.test(id)) return 'vendor-icons';
          if (/\/node_modules\/react-router(-dom)?\//.test(id)) return 'vendor-router';
        }
      }
    }
  }
});