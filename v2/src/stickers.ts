import * as THREE from 'three';
import { canvas, D2R } from './util';
import type { JetId, JetModel } from './jets/model';

/** One thing the player put on a jet. Places are in the jet's own metres. */
export interface Sticker { kind: 'text' | 'art' | 'pic'; value: string; font: number; color: string; size: number; angle: number; at: [number, number, number]; n: [number, number, number]; both: boolean }
export const FONTS = [['Trafaret', '"Saira Stencil One"'], ['Marker', '"Permanent Marker"'], ['Oddiy', '700 "Saira Condensed"']] as const;
export const PAINTS = ['#f4f4f0', '#16181a', '#d8261c', '#f5b714', '#1795d4', '#1f9b4b', '#8a9096', '#ef6a1a'];

type D = CanvasRenderingContext2D;
const poly = (d: D, p: number[]) => { d.beginPath(); d.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) d.lineTo(p[i], p[i + 1]); d.closePath(); };
const star = (d: D, x: number, y: number, r: number, k = .382) => { const p: number[] = []; for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, q = i & 1 ? r * k : r; p.push(x + Math.sin(a) * q, y - Math.cos(a) * q); } poly(d, p); d.fill(); };
const moon = (d: D, x: number, y: number, r: number) => { const a = .62, c = r * .36, q = Math.hypot(r * Math.cos(a) - c, r * Math.sin(a)); d.beginPath(); d.arc(x, y, r, a, 2 * Math.PI - a); d.arc(x + c, y, q, -Math.atan2(r * Math.sin(a), r * Math.cos(a) - c), Math.atan2(r * Math.sin(a), r * Math.cos(a) - c), true); d.closePath(); d.fill(); };
/** The set of pictures: drawn here, 512 points wide. Each gets the colour the player chose. */
export const ART: [string, string, number, (d: D, c: string) => void][] = [
  ['flag', 'Bayroq', .5, (d) => { const W = 512, H = 256; d.fillStyle = '#0099b5'; d.fillRect(0, 0, W, H); d.fillStyle = '#fff'; d.fillRect(0, H / 3, W, H / 3); d.fillStyle = '#1eb53a'; d.fillRect(0, H * 2 / 3, W, H / 3); d.fillStyle = '#ce1126'; d.fillRect(0, H / 3 - 3, W, 5); d.fillRect(0, H * 2 / 3 - 2, W, 5); d.fillStyle = '#fff'; moon(d, 58, 43, 32); for (const [r, n, o] of [[0, 3, 2], [1, 4, 1], [2, 5, 0]]) for (let i = 0; i < n; i++) star(d, 104 + (o + i) * 21, 18 + r * 25, 9); }],
  ['star', 'Yulduz', 1, (d, c) => { d.fillStyle = c; star(d, 256, 276, 250); }],
  ['moon', 'Hilol', 1, (d, c) => { d.fillStyle = c; moon(d, 230, 256, 220); star(d, 380, 262, 92); }],
  ['falcon', 'Lochin', .62, (d, c) => { // a falcon in a dive, seen from above
    d.fillStyle = c; const half = (s: number) => { const x = (v: number) => 256 + s * v; d.beginPath(); d.moveTo(x(0), 20); d.bezierCurveTo(x(14), 20, x(24), 36, x(26), 58); d.lineTo(x(34), 84); d.bezierCurveTo(x(90), 58, x(150), 56, x(196), 84); d.bezierCurveTo(x(226), 104, x(246), 160, x(252), 236); for (const [a, b, e, f] of [[222, 178, 226, 226], [194, 164, 196, 206], [164, 154, 164, 190], [134, 148, 130, 178]]) { d.lineTo(x(a), b); d.lineTo(x(e - 6), f); } d.bezierCurveTo(x(96), 150, x(60), 158, x(40), 176); d.lineTo(x(30), 220); d.lineTo(x(58), 304); d.lineTo(x(34), 290); d.lineTo(x(26), 312); d.lineTo(x(10), 292); d.lineTo(x(0), 316); d.closePath(); d.fill(); }; half(1); half(-1); d.globalCompositeOperation = 'destination-out'; for (const s of [-1, 1]) { d.beginPath(); d.arc(256 + s * 13, 50, 5, 0, 7); d.fill(); d.lineWidth = 5; for (let i = 0; i < 4; i++) { d.beginPath(); d.moveTo(256 + s * (62 + i * 36), 96 + i * 3); d.lineTo(256 + s * (74 + i * 37), 140 + i * 4); d.stroke(); } } d.globalCompositeOperation = 'source-over'; }],
  ['bolt', 'Chaqmoq', .8, (d, c) => { poly(d, [330, 8, 96, 232, 236, 236, 150, 404, 420, 164, 272, 166]); d.lineJoin = 'round'; d.strokeStyle = '#111'; d.lineWidth = 22; d.stroke(); d.fillStyle = c; d.fill(); }],
  ['shark', 'Nahang', .5, (d, c) => { // open mouth with teeth; the jet flies to the left
    d.beginPath(); d.moveTo(10, 120); d.bezierCurveTo(150, 60, 330, 60, 500, 16); d.bezierCurveTo(440, 110, 430, 160, 470, 236); d.bezierCurveTo(330, 180, 150, 230, 10, 150); d.closePath(); d.fillStyle = '#9c1410'; d.fill(); d.save(); d.clip(); d.fillStyle = '#16060a'; d.beginPath(); d.ellipse(330, 132, 190, 34, -.06, 0, 7); d.fill(); d.fillStyle = '#f6f4ea'; for (let i = 0; i < 11; i++) { const x = 30 + i * 42, t = 114 - i * 8.6, b = 166 + Math.sin(i / 10 * 3) * 14 + i * 3; poly(d, [x, t - 24, x + 42, t - 32, x + 20, t + 34]); d.fill(); poly(d, [x + 8, b + 46, x + 46, b + 50, x + 26, b - 12]); d.fill(); } d.restore(); d.strokeStyle = c; d.lineWidth = 11; d.lineJoin = 'round'; d.stroke(); }],
  ['eye', 'Ko‘z', .55, (d, c) => { d.beginPath(); d.moveTo(12, 60); d.bezierCurveTo(170, 50, 380, 60, 500, 210); d.bezierCurveTo(330, 290, 120, 230, 12, 60); d.closePath(); d.fillStyle = '#f6f4ea'; d.fill(); d.lineWidth = 20; d.strokeStyle = '#111'; d.stroke(); d.save(); d.clip(); d.fillStyle = c; d.beginPath(); d.arc(270, 138, 74, 0, 7); d.fill(); d.fillStyle = '#111'; d.beginPath(); d.ellipse(270, 138, 20, 62, 0, 0, 7); d.fill(); d.restore(); }],
  ['flame', 'Olov', .5, (d, c) => { const g = d.createLinearGradient(0, 0, 512, 0); g.addColorStop(0, '#ffd21f'); g.addColorStop(.4, c); g.addColorStop(1, '#a3150c'); d.fillStyle = g; d.beginPath(); d.moveTo(4, 128); d.bezierCurveTo(30, 30, 190, 20, 300, 40); d.bezierCurveTo(250, 60, 260, 84, 300, 84); d.bezierCurveTo(390, 84, 430, 50, 508, 20); d.bezierCurveTo(470, 90, 420, 120, 350, 122); d.bezierCurveTo(420, 140, 460, 132, 508, 112); d.bezierCurveTo(470, 180, 390, 190, 320, 172); d.bezierCurveTo(370, 210, 420, 214, 470, 210); d.bezierCurveTo(380, 262, 250, 246, 190, 226); d.bezierCurveTo(90, 240, 20, 210, 4, 128); d.fill(); }],
  ['wings', 'Qanotlar', .36, (d, c) => { d.fillStyle = c; for (const s of [-1, 1]) { const x = (v: number) => 256 + s * v; for (let i = 0; i < 5; i++) { d.beginPath(); d.moveTo(x(46), 50 + i * 17); d.lineTo(x(250 - i * 26), 22 + i * 27); d.quadraticCurveTo(x(226 - i * 26), 44 + i * 26, x(200 - i * 26), 44 + i * 24); d.lineTo(x(46), 64 + i * 17); d.closePath(); d.fill(); } } star(d, 256, 96, 74); }],
  ['heart', 'Yurak', .92, (d, c) => { d.fillStyle = c; d.beginPath(); d.moveTo(256, 462); d.bezierCurveTo(20, 290, 10, 150, 70, 80); d.bezierCurveTo(130, 14, 220, 30, 256, 116); d.bezierCurveTo(292, 30, 382, 14, 442, 80); d.bezierCurveTo(502, 150, 492, 290, 256, 462); d.fill(); }],
  ['crown', 'Toj', .7, (d, c) => { d.fillStyle = c; poly(d, [40, 90, 150, 190, 256, 30, 362, 190, 472, 90, 430, 300, 82, 300]); d.fill(); d.fillRect(82, 314, 348, 34); for (const [x, y] of [[40, 78], [256, 22], [472, 78]]) { d.beginPath(); d.arc(x, y, 22, 0, 7); d.fill(); } }],
  ['stripe', 'Chiziqlar', .5, (d, c) => { d.fillStyle = c; for (const [x, w] of [[30, 130], [200, 80], [320, 50], [410, 30]]) { poly(d, [x + 60, 10, x + 60 + w, 10, x + w, 246, x, 246]); d.fill(); } }],
];
/** Paints what a sticker shows; gives the picture and height over width. */
export async function paint(s: Pick<Sticker, 'kind' | 'value' | 'font' | 'color'>): Promise<[HTMLCanvasElement, number]> {
  if (s.kind === 'text') {
    const f = FONTS[s.font]?.[1] ?? FONTS[0][1], css = (n: number) => f.startsWith('700') ? `700 ${n}px ${f.slice(4)}, sans-serif` : `${n}px ${f}, sans-serif`; await document.fonts.load(css(100), s.value || 'A').catch(() => 0);
    const [, m] = canvas(8, 8); m.font = css(200); const w = m.measureText(s.value).width + 40, k = Math.min(1, 1020 / w), [c, d] = canvas(Math.ceil(w * k), Math.ceil(250 * k)); d.font = css(200 * k); d.textAlign = 'center'; d.textBaseline = 'middle'; d.fillStyle = s.color; d.fillText(s.value, c.width / 2, c.height * .54); return [c, c.height / c.width];
  }
  if (s.kind === 'pic') { const i = new Image(); i.src = s.value; await i.decode(); const [c, d] = canvas(i.width, i.height); d.drawImage(i, 0, 0); return [c, c.height / c.width]; }
  const a = ART.find((x) => x[0] === s.value) ?? ART[0], [c, d] = canvas(512, Math.round(512 * a[2])); d.lineCap = 'round'; a[3](d, s.color); return [c, a[2]];
}
/** The player's own picture, made small enough to keep. */
export async function shrink(f: File) { const b = await createImageBitmap(f), k = Math.min(1, 384 / Math.max(b.width, b.height)), [c, d] = canvas(Math.max(1, Math.round(b.width * k)), Math.max(1, Math.round(b.height * k))); d.drawImage(b, 0, 0, c.width, c.height); return c.toDataURL('image/webp', .85); }

interface Skin { part: THREE.Object3D; /** Place in the jet's own paint and the smooth normal of each corner: u, v, x, y, z. */ c: Float32Array; p: Float32Array; n: Float32Array; box: Float32Array; back: THREE.Matrix4 }
const A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3();

/** Corners, places in the picture, places in the jet's own paint and directions. */
export interface Cut { P: number[]; U: number[]; U1: number[]; S: number[] }
export function shaped(c: Cut) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(c.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(c.U, 2)); g.setAttribute('uv1', new THREE.Float32BufferAttribute(c.U1, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(c.S, 3)); return g; }
/** What is stuck on one jet. */
export class Livery {
  list: Sticker[] = []; private skins: Skin[] = []; private made = new Map<Sticker, THREE.Mesh[]>(); env: THREE.Texture | null = null; private glow = 2; /** The jet's own signs, a mesh on each part that has any. */ words: THREE.Mesh[] = []; private own: THREE.MeshStandardMaterial | null = null;
  printed(m: THREE.MeshStandardMaterial) { this.own = m; m.envMap = this.env; m.envMapIntensity = this.glow; }
  coarse(on: boolean) { for (const m of this.words) m.visible = !on; }
  constructor(public jet: JetModel) { this.read(); }
  private get key() { return `v2-livery-${this.jet.id satisfies JetId}`; }
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.list)); return true; } catch { return false; } }
  /** Takes the shape of the skin with everything at rest. */
  private read() {
    const r = this.jet.root; r.updateMatrixWorld(true); const inv = r.matrixWorld.clone().invert();
    for (const [name, part] of Object.entries(this.jet.parts)) { if (/^(gear|wheel)/.test(name)) continue; part.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh || m.material !== this.jet.skin || (m.parent !== part && m.parent?.parent !== part && m !== part)) return; const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, P = g.attributes.position, n = P.count, p = new Float32Array(n * 3), q = new Float32Array(n * 5), T = g.attributes.uv, S = g.attributes.normal, box = new Float32Array(n / 3 * 4), M = inv.clone().multiply(m.matrixWorld);
      for (let i = 0; i < n; i++) { A.fromBufferAttribute(P, i).applyMatrix4(M); A.toArray(p, i * 3); q[i * 5] = T.getX(i); q[i * 5 + 1] = T.getY(i); A.fromBufferAttribute(S, i).transformDirection(M).toArray(q, i * 5 + 2); } const nn = new Float32Array(n);
      for (let t = 0; t < n / 3; t++) { const i = t * 9; A.set(p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]); B.set(p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]); N.crossVectors(A, B).normalize().toArray(nn, t * 3); const cx = (p[i] + p[i + 3] + p[i + 6]) / 3, cy = (p[i + 1] + p[i + 4] + p[i + 7]) / 3, cz = (p[i + 2] + p[i + 5] + p[i + 8]) / 3; box[t * 4] = cx; box[t * 4 + 1] = cy; box[t * 4 + 2] = cz; box[t * 4 + 3] = Math.max(...[0, 3, 6].map((k) => Math.hypot(p[i + k] - cx, p[i + k + 1] - cy, p[i + k + 2] - cz))); }
      this.skins.push({ part, c: q, p, n: nn, box, back: part.matrixWorld.clone().invert().multiply(r.matrixWorld) });
    }); }
  }
  async restore() { let l: Sticker[] = []; try { l = JSON.parse(localStorage.getItem(this.key) ?? '[]'); } catch { /* nothing kept */ } for (const s of l) await this.add(s).catch(() => 0); }
  async add(s: Sticker) { if (!this.list.includes(s)) this.list.push(s); await this.build(s); }
  remove(s: Sticker) { this.list = this.list.filter((x) => x !== s); this.drop(s); }
  private drop(s: Sticker) { for (const m of this.made.get(s) ?? []) { m.removeFromParent(); m.geometry.dispose(); } this.made.delete(s); }
  private tex = new Map<string, Promise<[THREE.MeshStandardMaterial, number]>>();
  private look(s: Sticker) { const k = `${s.kind}|${s.value}|${s.font}|${s.color}`; let m = this.tex.get(k); if (!m) this.tex.set(k, m = paint(s).then(([c, r]) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return [this.jet.painted(new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, envMap: this.env, envMapIntensity: this.glow })) as THREE.MeshStandardMaterial, r]; })); return m; }
  surroundings(env: THREE.Texture | null, k = 1) { if (env === this.env) return; k *= this.jet.lift; this.env = env; this.glow = k; if (this.own) { this.printed(this.own); this.own.needsUpdate = true; } for (const p of this.tex.values()) void p.then(([m]) => { m.envMap = env; m.envMapIntensity = k; m.needsUpdate = true; }); }
  private busy = new Map<Sticker, number>();
  async build(s: Sticker) {
    const turn = (this.busy.get(s) ?? 0) + 1; this.busy.set(s, turn); const [mat, ratio] = await this.look(s); if (this.busy.get(s) !== turn || !this.list.includes(s)) return; this.drop(s); const out: THREE.Mesh[] = [];
    for (const side of s.both && Math.abs(s.at[0]) > .05 ? [1, -1] : [1]) out.push(...this.wrap(s, ratio, mat, side)); this.made.set(s, out);
  }
  /** Lays the picture on every triangle of the skin that looks the same way and lies within its frame. */
  private wrap(s: Sticker, ratio: number, mat: THREE.Material, side: number) {
    const o = new THREE.Vector3(s.at[0] * side, s.at[1], s.at[2]), n = new THREE.Vector3(s.n[0] * side, s.n[1], s.n[2]).normalize(); const { u, v } = frame(n, s.angle * side);
    const w = s.size / 2, h = w * ratio, out: THREE.Mesh[] = [];
    this.cut(o, u, v, n, w, h, Math.min(.9, Math.max(.12, Math.hypot(w, h) * .6)), .12, (part, c) => { const m = new THREE.Mesh(shaped(c), mat); m.receiveShadow = true; m.renderOrder = 2; m.userData.sticker = s; part.add(m); out.push(m); }); return out;
  }
  /** The pieces of skin inside a frame of 2w x 2h that looks along n, each with its place in the picture. */
  cut(o: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, n: THREE.Vector3, w: number, h: number, dep: number, face: number, take: (part: THREE.Object3D, c: Cut) => void) {
    const R = Math.hypot(w, h);
    for (const k of this.skins) {
      const P: number[] = [], U: number[] = [], U1: number[] = [], S: number[] = [], T = k.box;
      for (let t = 0; t < T.length / 4; t++) {
        const dx = T[t * 4] - o.x, dy = T[t * 4 + 1] - o.y, dz = T[t * 4 + 2] - o.z, q = R + dep + T[t * 4 + 3]; if (dx * dx + dy * dy + dz * dz > q * q) continue; if (k.n[t * 3] * n.x + k.n[t * 3 + 1] * n.y + k.n[t * 3 + 2] * n.z < face) continue;
        let g: number[][] = [0, 3, 6].map((e) => { const i = t * 9 + e, j = (t * 3 + e / 3) * 5, a = k.p[i] - o.x, b = k.p[i + 1] - o.y, c = k.p[i + 2] - o.z; return [a * u.x + b * u.y + c * u.z, a * v.x + b * v.y + c * v.z, a * n.x + b * n.y + c * n.z, ...k.c.subarray(j, j + 5)]; });
        for (const [ax, lim] of [[0, w], [1, h], [2, dep]] as const) for (const sg of [1, -1]) { if (!g.length) break; const r: number[][] = []; g.forEach((a, i) => { const b = g[(i + 1) % g.length], da = lim - a[ax] * sg, db = lim - b[ax] * sg; if (da >= 0) r.push(a); if (da * db < 0) { const f = da / (da - db); r.push(a.map((x, j) => x + (b[j] - x) * f)); } }); g = r; }
        for (let i = 2; i < g.length; i++) for (const a of [g[0], g[i - 1], g[i]]) { A.copy(o).addScaledVector(u, a[0]).addScaledVector(v, a[1]).addScaledVector(n, a[2]); A.x += k.n[t * 3] * .0025; A.y += k.n[t * 3 + 1] * .0025; A.z += k.n[t * 3 + 2] * .0025; A.applyMatrix4(k.back); P.push(A.x, A.y, A.z); U.push(a[0] / w / 2 + .5, a[1] / h / 2 + .5); U1.push(a[3], a[4]); N.set(a[5], a[6], a[7]).transformDirection(k.back); S.push(N.x, N.y, N.z); }
      }
      if (P.length) take(k.part, { P, U, U1, S });
    }
  }
  /** Where a ray meets the skin, and which sticker is there. */
  hit(ray: THREE.Raycaster): { at: [number, number, number]; n: [number, number, number]; s: Sticker | null } | null {
    const r = this.jet.root, h = ray.intersectObject(r, true).filter((x) => { const m = (x.object as THREE.Mesh).material; return x.object.visible && (m === this.jet.skin || x.object.userData.sticker); }); const k = h.find((x) => (x.object as THREE.Mesh).material === this.jet.skin); if (!k?.face) return null;
    let p: THREE.Object3D | null = k.object; while (p && p !== r) { if (/^(gear|wheel)/.test(p.name)) return null; p = p.parent; } const on = h.find((x) => x.object.userData.sticker && Math.abs(x.distance - k.distance) < .05); const inv = r.matrixWorld.clone().invert(), a = k.point.clone().applyMatrix4(inv), n = k.face.normal.clone().transformDirection(k.object.matrixWorld).transformDirection(inv); return { at: a.toArray() as [number, number, number], n: n.toArray() as [number, number, number], s: (on?.object.userData.sticker as Sticker) ?? null };
  }
  /** The frame round the chosen sticker. */
  outline(s: Sticker) { const pts: THREE.Vector3[] = []; for (const m of this.made.get(s) ?? []) { const e = new THREE.Box3().setFromObject(m); pts.push(e.min, e.max); } return pts; }
}
/** Right and up of a picture on a surface that looks along n: text reads from left to right for who stands before it. */
export function frame(n: THREE.Vector3, deg: number) {
  const up = Math.abs(n.y) > .8 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0), u = new THREE.Vector3().crossVectors(up, n).normalize(), v = new THREE.Vector3().crossVectors(n, u), a = deg * D2R, c = Math.cos(a), s = Math.sin(a);
  return { u: u.clone().multiplyScalar(c).addScaledVector(v, s), v: v.clone().multiplyScalar(c).addScaledVector(u, -s) };
}
