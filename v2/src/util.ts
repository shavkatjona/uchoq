import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export * from './maths';

/** Phones get half-size pictures and fewer pixels. */
export const PHONE = matchMedia('(pointer: coarse)').matches;
export const TOUCH = PHONE || navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches;

/** Settles when the first screen stands: what only dresses the world further off is fetched after it. */
export let opened = () => {}; export const open_ = new Promise<void>((f) => { opened = f; });
/** Settles as soon as the garage can be seen: people, trees and grass outside come right after it. */
export let shown = () => {}; export const shown_ = new Promise<void>((f) => { shown = f; });
/** For long work behind a page that is in use: `await rest()` now and then lets the page draw and answer. It works about as long as the page takes to draw, and longer when somebody waits for it. */
export const hurry = { on: false };
export function breather() { let t = performance.now(), ms = 10; const c = new MessageChannel(); return () => performance.now() - t < (hurry.on ? 250 : ms) ? null : new Promise<void>((f) => { const a = performance.now(); c.port1.onmessage = () => { t = performance.now(); ms = Math.min(120, Math.max(10, t - a)); f(); }; c.port2.postMessage(0); }); }
/** What is being loaded, for the line on the first screen. */
export const load = { all: 0, done: 0, tell: () => {} };
const track = <T>(p: Promise<T>) => { load.all++; load.tell(); return p.finally(() => { load.done++; load.tell(); }); };
async function get(url: string) {
  for (let i = 0; ; i++) {
    try { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return r; } catch (e) { if (i === 3) throw e; await new Promise((f) => setTimeout(f, 500 << i)); }
  }
}
const texs = new Map<string, Promise<THREE.Texture>>();
export let anisotropy = 8;
export const setAnisotropy = (n: number) => { anisotropy = n; };
export function tex(url: string, o: { srgb?: boolean; repeat?: boolean; flip?: boolean } = {}) {
  let t = texs.get(url);
  if (!t) { texs.set(url, t = track((async () => {
    const b = await createImageBitmap(await (await get(url)).blob(), { imageOrientation: o.flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const x = new THREE.Texture(b); x.flipY = false; x.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; x.anisotropy = anisotropy;
    if (o.repeat) x.wrapS = x.wrapT = THREE.RepeatWrapping;
    x.needsUpdate = true; return x;
  })())); t.catch(() => texs.delete(url)); } /* what failed is asked for anew the next time */
  return t;
}
const gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), glbs = new Map<string, Promise<THREE.Group>>();
export const raw = (url: string) => track(get(url).then((r) => r.arrayBuffer()));
export function glb(url: string) { let g = glbs.get(url); if (!g) { glbs.set(url, g = track(get(url).then((r) => r.arrayBuffer()).then((b) => gl.parseAsync(b, '')).then((x) => x.scene))); g.catch(() => glbs.delete(url)); } return g; }
export const bin = (url: string, packed: boolean) => track(get(url).then(async (r) => {
  const b = new Uint8Array(await r.arrayBuffer());
  // some servers unpack .bin by themselves
  return packed && b[0] === 31 && b[1] === 139 ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : b;
}));
export function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; }
export function rng(seed: number) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const wait = (ms: number) => new Promise((f) => setTimeout(f, ms));
