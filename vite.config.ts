import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Code and styles go into index.html; pictures and relief stay beside it as files.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  build: { target: 'es2022' },
});
