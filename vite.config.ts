import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig(({ mode }) => ({
  base: mode === 'pages' ? '/BriefReady/' : '/',
  plugins: [react(), tailwindcss(), {
    name: 'pages-no-jekyll',
    apply: 'build',
    generateBundle() {
      if (mode === 'pages') this.emitFile({ type: 'asset', fileName: '.nojekyll', source: '' });
    },
  }],
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false } },
  },
}));
