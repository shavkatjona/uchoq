import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
// The second game, lochinair.com/v2. It shares nothing with the first one but the packages.
export default defineConfig({ root: fileURLToPath(new URL('.', import.meta.url)), base: './', build: { target: 'es2022', outDir: '../site/v2', emptyOutDir: true, chunkSizeWarningLimit: 2000 } });
