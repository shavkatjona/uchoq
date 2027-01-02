import * as THREE from 'three';
import { canvas, clamp, D2R } from '../util';
import type { Flight } from '../sim/flight';
import type { Nav } from './hud';

const KT = 1.94384, FT = 3.28084;
export const MONO = '"Share Tech Mono", ui-monospace, Menlo, Consolas, monospace';
type D = CanvasRenderingContext2D;
const C = { bg: '#04070a', g: '#35e06a', w: '#e8eef0', c: '#3fd3ff', y: '#ffd83a', r: '#ff4a3c', m: '#ff62e0', dim: '#4a5a62', grey: '#8b9aa2' };
const text = (d: D, s: string, x: number, y: number, size: number, col = C.w, a: CanvasTextAlign = 'left') => { d.font = `${size}px ${MONO}`; d.fillStyle = col; d.textAlign = a; d.textBaseline = 'middle'; d.fillText(s, x, y); };
const line = (d: D, col: string, w: number, ...p: number[]) => { d.strokeStyle = col; d.lineWidth = w; d.beginPath(); d.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) d.lineTo(p[i], p[i + 1]); d.stroke(); };

/** A screen of the cockpit: its own canvas, redrawn a few times a second. */
export class Screen {
  c: HTMLCanvasElement; d: D; t: THREE.CanvasTexture; mesh: THREE.Mesh; m: THREE.MeshBasicMaterial;
  constructor(w: number, h: number, pw: number, ph: number, private paint: (d: D, w: number, h: number, f: Flight, n: Nav, s: Sys) => void) {
    [this.c, this.d] = canvas(pw, ph); this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 4; this.m = new THREE.MeshBasicMaterial({ map: this.t, toneMapped: false }); this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.m);
  }
  /** What a finger on the glass does; u from the left, v from the top. */ tap: ((u: number, v: number) => void) | null = null;
  /** Painted even without power: lamps have names when they are dark. */ always = false;
  draw(f: Flight, n: Nav, s: Sys) { const d = this.d; d.fillStyle = s.power ? C.bg : '#020303'; d.fillRect(0, 0, this.c.width, this.c.height); if (s.power || this.always) this.paint(d, this.c.width, this.c.height, f, n, s); this.t.needsUpdate = true; }
}
export interface Sys { power: boolean; apu: number; canopy: number; warn: string[]; t: number; map: HTMLImageElement | ImageBitmap | null; route: { x: number; z: number }[]; leg: number; boot: number; /** The light test, 0 to 1; 0 when it does not run. */ test: number }

export function attitude(d: D, x: number, y: number, w: number, h: number, f: Flight, full = true) {
  d.save(); d.beginPath(); d.rect(x, y, w, h); d.clip(); const cx = x + w / 2, cy = y + h / 2, k = h / 50; d.translate(cx, cy); d.rotate(-f.bank); const p = f.pitch / D2R * k;
  d.fillStyle = '#1f6fb8'; d.fillRect(-w * 2, -h * 4 + p, w * 4, h * 4); d.fillStyle = '#6b4a26'; d.fillRect(-w * 2, p, w * 4, h * 4); line(d, '#fff', 2, -w * 2, p, w * 2, p);
  for (let a = -60; a <= 60; a += 5) { if (!a) continue; const yy = p - a * k, l = a % 10 ? w * .07 : w * .15; if (Math.abs(yy) > h) continue; line(d, '#fff', 1.6, -l, yy, l, yy); if (a % 10 === 0) { text(d, String(Math.abs(a)), l + 6, yy, h * .055, '#fff'); } }
  d.restore(); line(d, C.y, 4, cx - w * .24, cy, cx - w * .1, cy, cx - w * .1, cy + h * .03); line(d, C.y, 4, cx + w * .24, cy, cx + w * .1, cy, cx + w * .1, cy + h * .03); d.fillStyle = C.y; d.fillRect(cx - 3, cy - 3, 6, 6);
  if (full) { const r = Math.min(w, h) * .44; for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) { const s = Math.sin(a * D2R), c = Math.cos(a * D2R), q = a % 30 ? .94 : .9; line(d, '#fff', 2, cx + s * r, cy - c * r, cx + s * r * q, cy - c * r * q); } const s = Math.sin(-f.bank), c = Math.cos(f.bank); d.fillStyle = C.y; d.beginPath(); d.moveTo(cx + s * r * .89, cy - c * r * .89); d.lineTo(cx + Math.sin(-f.bank - .04) * r * .8, cy - Math.cos(f.bank + .04) * r * .8); d.lineTo(cx + Math.sin(-f.bank + .04) * r * .8, cy - Math.cos(f.bank - .04) * r * .8); d.fill(); }
}
function tape(d: D, x: number, y: number, w: number, h: number, v: number, per: number, step: number, big: number, right: boolean) {
  d.save(); d.fillStyle = 'rgba(12,18,22,.82)'; d.fillRect(x, y, w, h); d.beginPath(); d.rect(x, y, w, h); d.clip(); const k = h / per, c = y + h / 2; for (let a = Math.floor((v - per / 2) / step) * step; a <= v + per / 2; a += step) { if (a < 0 && !right) continue; const yy = c - (a - v) * k, b = a % big === 0; const e = right ? x : x + w; line(d, C.grey, 1.5, e, yy, e + (right ? 1 : -1) * (b ? 12 : 6), yy); if (b) text(d, String(a), right ? x + 16 : x + w - 16, yy, h * .062, C.w, right ? 'left' : 'right'); } d.restore();
  d.fillStyle = '#000'; d.strokeStyle = C.w; d.lineWidth = 1.5; d.fillRect(x, c - h * .055, w, h * .11); d.strokeRect(x, c - h * .055, w, h * .11); text(d, String(Math.round(v / (right ? 10 : 1)) * (right ? 10 : 1)), right ? x + w - 6 : x + w - 8, c + 1, h * .078, C.g, 'right');
}
/** Flight page: horizon, speed, height, climb. */
export function pfd(d: D, x: number, y: number, w: number, h: number, f: Flight, n: Nav) {
  attitude(d, x, y, w, h, f); tape(d, x, y + h * .12, w * .19, h * .72, f.onGround && f.cas * KT < 30 ? 0 : Math.max(0, f.ias), 120, 10, 20, false); tape(d, x + w * .78, y + h * .12, w * .22, h * .72, f.pos.y * FT, 1600, 100, 200, true); const s = h * .055;
  text(d, `M ${f.mach.toFixed(2)}`, x + 6, y + h * .91, s, C.w); text(d, `${f.nz.toFixed(1)} G`, x + 6, y + h * .06, s, C.w); text(d, `${Math.round(f.vs * FT * 60 / 100) * 100}`, x + w - 6, y + h * .06, s, C.g, 'right'); text(d, `RA ${Math.round(Math.min(5000, Math.max(0, f.agl * FT)))}`, x + w - 6, y + h * .91, s, C.g, 'right');
  d.fillStyle = 'rgba(0,0,0,.7)'; d.fillRect(x + w / 2 - w * .09, y + h * .88, w * .18, h * .08); text(d, String(Math.round(f.heading) % 360).padStart(3, '0') + '°', x + w / 2, y + h * .922, s * 1.2, C.w, 'center');
  if (n.ils) { const cx = x + w / 2, cy = y + h / 2; line(d, C.grey, 1, cx - w * .2, y + h * .83, cx + w * .2, y + h * .83); d.fillStyle = C.m; d.beginPath(); d.arc(cx + clamp(n.loc / 2.5, -1, 1) * w * .2, y + h * .83, 5, 0, 7); d.fill(); line(d, C.grey, 1, x + w * .75, cy - h * .2, x + w * .75, cy + h * .2); d.beginPath(); d.arc(x + w * .75, cy - clamp(n.gs / .7, -1, 1) * h * .2, 5, 0, 7); d.fill(); }
}
/** Map page: the real land from above, the way, the field. Nose up. */
export function map(d: D, x: number, y: number, w: number, h: number, f: Flight, n: Nav, s: Sys, range: number, low = .72, blue = false) {
  d.save(); d.beginPath(); d.rect(x, y, w, h); d.clip(); d.fillStyle = '#0a1210'; d.fillRect(x, y, w, h); const cx = x + w / 2, cy = y + h * low, k = h * low * .88 / range; d.translate(cx, cy); d.rotate(-f.heading * D2R);
  if (s.map) { const R = 110000; d.globalAlpha = blue ? .42 : .62; d.drawImage(s.map, (-R - f.pos.x) * k, (-R - f.pos.z) * k, 2 * R * k, 2 * R * k); d.globalAlpha = 1; }
  const P = (p: { x: number; z: number }) => [(p.x - f.pos.x) * k, (p.z - f.pos.z) * k] as const; d.strokeStyle = C.c; d.lineWidth = 2.5; d.beginPath(); s.route.forEach((p, i) => { const q = P(p); if (i) d.lineTo(...q); else d.moveTo(...q); }); d.stroke(); const rw = [P({ x: -1212, z: 238 }), P({ x: 1200, z: -336 })]; line(d, '#fff', 4, ...rw[0], ...rw[1]);
  s.route.forEach((p, i) => { const q = P(p); d.fillStyle = i === s.leg ? C.m : C.c; d.beginPath(); d.moveTo(q[0], q[1] - 7); d.lineTo(q[0] + 7, q[1]); d.lineTo(q[0], q[1] + 7); d.lineTo(q[0] - 7, q[1]); d.fill(); }); d.restore();
  d.save(); d.beginPath(); d.rect(x, y, w, h); d.clip(); for (const r of [.5, 1]) { d.strokeStyle = 'rgba(200,220,230,.45)'; d.lineWidth = 1.3; d.beginPath(); d.arc(cx, cy, range * k * r, Math.PI * 1.1, Math.PI * 1.9); d.stroke(); if (r < 1) /* the outer one is written below as the range, here it would lie on the compass figures */ text(d, String(Math.round(range * r / 1852)), cx + range * k * r * .72, cy - range * k * r * .68, h * .045, C.grey); }
  for (let a = 0; a < 360; a += 10) { const q = (a - f.heading) * D2R, r = range * k; if (Math.cos(q) < .3) continue; line(d, C.w, 1.3, cx + Math.sin(q) * r, cy - Math.cos(q) * r, cx + Math.sin(q) * (r - 6), cy - Math.cos(q) * (r - 6)); if (a % 30 === 0) text(d, String(a / 10 || 36), cx + Math.sin(q) * (r - 17), cy - Math.cos(q) * (r - 17), h * .05, C.w, 'center'); }
  const q = (n.brg - f.heading) * D2R; line(d, C.m, 2, cx + Math.sin(q) * range * k * .2, cy - Math.cos(q) * range * k * .2, cx + Math.sin(q) * range * k * .96, cy - Math.cos(q) * range * k * .96); if (blue) { d.fillStyle = '#3f8dff'; d.strokeStyle = '#cfe4ff'; d.lineWidth = 1.5; d.beginPath(); for (const [a, b] of [[0, -17], [3, -8], [13, 4], [13, 7], [4, 6], [4, 9], [8, 14], [-8, 14], [-4, 9], [-4, 6], [-13, 7], [-13, 4], [-3, -8]]) d.lineTo(cx + a, cy + b); d.closePath(); d.fill(); d.stroke(); } else { line(d, '#fff', 3, cx, cy - 13, cx, cy + 11); line(d, '#fff', 3, cx - 11, cy, cx + 11, cy); line(d, '#fff', 2, cx - 5, cy + 9, cx + 5, cy + 9); } d.restore();
  d.fillStyle = 'rgba(0,0,0,.66)'; d.fillRect(x, y, w, h * .115); text(d, `${n.name} ${n.nm.toFixed(1)}NM`, x + 8, y + h * .06, h * .058, C.m); const gs = Math.hypot(f.vel.x, f.vel.z), et = gs > 30 ? n.nm * 1852 / gs : 0; text(d, `GS ${Math.round(gs * KT)}  ${et ? `${Math.floor(et / 60)}:${String(Math.floor(et % 60)).padStart(2, '0')}` : '--:--'}`, x + w - 8, y + h * .06, h * .058, C.w, 'right');
}
/** A screen waking up: dark glass, colour bars with a grid, then the list of what was tested. Says true once the page itself may be painted. */
export function wake(d: D, w: number, h: number, s: Sys, name: string, parts: string[], from = 0) {
  const k = (s.boot - from) / (1 - from); if (k >= 1) return true; if (k < .10) { d.fillStyle = `rgba(70,86,96,${clamp(k * 6) * .5})`; d.fillRect(0, 0, w, h); return false; }
  if (k < .30) { const c = ['#c8c8c8', '#c8c800', '#00c8c8', '#00c800', '#c800c8', '#c80000', '#0000c8', '#101010']; c.forEach((q, i) => { d.fillStyle = q; d.fillRect(w * i / 8, 0, w / 8 + 1, h * .62); }); for (let i = 0; i < 16; i++) { const g = Math.round(i / 15 * 255); d.fillStyle = `rgb(${g},${g},${g})`; d.fillRect(w * i / 16, h * .62, w / 16 + 1, h * .2); } d.fillStyle = '#000'; d.fillRect(0, h * .82, w, h * .18); for (let i = 1; i < 12; i++) line(d, 'rgba(255,255,255,.35)', 1, w * i / 12, 0, w * i / 12, h); for (let i = 1; i < 8; i++) line(d, 'rgba(255,255,255,.35)', 1, 0, h * i / 8, w, h * i / 8); d.strokeStyle = '#fff'; d.lineWidth = 2; d.beginPath(); d.arc(w / 2, h / 2, h * .42, 0, 7); d.stroke(); text(d, name, w / 2, h * .91, h * .09, C.w, 'center'); return false; }
  const z = Math.min(h * .07, w * .05), n = (k - .3) / .62 * parts.length, x = Math.max(w * .06, w / 2 - z * 9), r = Math.min(w - w * .06, w / 2 + z * 9); text(d, `${name}  INITIATED BIT`, x, h * .09, z, C.c); line(d, C.dim, 1.5, x, h * .15, r, h * .15); parts.forEach((p, i) => { if (i > n) return; const y = h * .22 + i * Math.min(z * 1.35, h * .68 / parts.length), go = i + .75 < n; text(d, p, x, y, z * .9, C.w); text(d, go ? 'GO' : 'TEST', r, y, z * .9, go ? C.g : C.y, 'right'); }); d.strokeStyle = C.g; d.lineWidth = 1.5; d.strokeRect(x, h * .93, r - x, h * .03); d.fillStyle = C.g; d.fillRect(x, h * .93, (r - x) * k, h * .03); return false;
}
export { text, line, C as COLORS };
