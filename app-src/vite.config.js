import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The Novak app builds into /app/ at the site root, which Cloudflare Pages serves as is (no build step there).
export default defineConfig({
  plugins: [react()],
  base: '/app/',
  build: { outDir: '../app', emptyOutDir: true, assetsDir: 'assets', sourcemap: false },
  server: { proxy: { '/app/api': 'http://localhost:8788' } },
});
