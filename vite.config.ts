import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * The files of public/ under names that change with their contents, so that browsers and the CDN may keep them for ever.
 * JSON goes out as .js: Cloudflare keeps and squeezes .js by itself, .json only after extra settings.
 */
const files = () => readdirSync('public').map((name) => {
  const data = readFileSync(`public/${name}`), hash = createHash('sha256').update(data).digest('hex').slice(0, 10), [, stem, end] = /^(.+)\.(\w+)$/.exec(name)!;
  return { name, data, as: `assets/${stem}-${hash}.${end === 'json' ? 'js' : end}` };
});
const kept = (list: ReturnType<typeof files>): Plugin => ({
  name: 'kept-files', enforce: 'post',
  // These start together with the code instead of after it.
  transformIndexHtml: (html) => ({ html: html.replace('lochinair.com/share.jpg', `lochinair.com/${list.find((f) => f.name === 'share.jpg')!.as}`), tags: ['terrain.json', 'land.webp', 'ground-near-s.webp', 'ground-mid-s.webp'].map((name) => ({ tag: 'link', attrs: { rel: 'preload', as: 'fetch', crossorigin: 'anonymous', href: `./${list.find((f) => f.name === name)!.as}` }, injectTo: 'head' as const })) }),
  generateBundle(_, bundle) {
    // Squeezed once here, so that the server does not do it for every player.
    const squeeze = (name: string, data: string | Uint8Array) => { if (/\.(js|css|html)$/.test(name)) this.emitFile({ type: 'asset', fileName: `${name}.gz`, source: gzipSync(data, { level: 9 }) }); };
    for (const [name, x] of Object.entries(bundle)) squeeze(name, x.type === 'chunk' ? x.code : x.source);
    // For Cloudflare, which squeezes by itself
    this.emitFile({ type: 'asset', fileName: '_headers', source: '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n' });
    this.emitFile({ type: 'asset', fileName: '.assetsignore', source: '*.gz\n' });
    for (const { as, data } of list) { this.emitFile({ type: 'asset', fileName: as, source: data }); squeeze(as, data); }
  },
});

// `npm run build`: code and styles go into index.html; pictures and relief stay beside it as files.
// `npm run build:server`: the build for many players, into site/; see server/README.md.
export default defineConfig(({ mode }) => {
  const server = mode === 'server', list = server ? files() : [];
  return {
    base: './',
    define: { __FILES__: JSON.stringify(Object.fromEntries(list.map((f) => [f.name, f.as]))) },
    plugins: server ? [kept(list)] : [viteSingleFile()],
    publicDir: server ? false : 'public',
    build: { target: 'es2022', ...(server && { outDir: 'site' }) },
  };
});
