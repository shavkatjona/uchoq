import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// One self-contained HTML file: a single request is the fastest start inside Telegram.
export default defineConfig({
  plugins: [viteSingleFile()],
  build: { target: 'es2022' },
});
