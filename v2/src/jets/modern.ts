import { clamp, D2R } from '../util';
import type { Flight } from '../sim/flight';
import type { Nav } from './hud';
import { attitude, COLORS as C, line, map, pfd, type Sys, text } from './screens';

const KT = 1.94384, FT = 3.28084, LB = 2.20462; type D = CanvasRenderingContext2D;
/** One page in its own frame: x, y, width and height on the canvas. */
export type Page = (d: D, x: number, y: number, w: number, h: number, f: Flight, n: Nav, s: Sys) => void;
export type Name = 'EFI' | 'TSD' | 'ENG' | 'FUEL' | 'FCS' | 'CKL' | 'ICAWS' | 'CNI' | 'SMS';
/** Speed as the jet's computer shows it: the probes feel nothing below about 30 knots. */
export const knots = (f: Flight) => f.onGround && f.cas * KT < 30 ? 0 : Math.round(f.cas * KT);
/** Thrust in the jet's own per cent: 100 without afterburner, 150 with all of it. */
export const thrust = (f: Flight, i = 0) => { const e = f.engines[i], a = clamp((e.n - f.s.idle) / (1 - f.s.idle)); return e.n < .1 ? 0 : Math.round(6 * clamp(e.n / f.s.idle) + 94 * a ** 1.5 + 50 * e.burn); };
const pounds = (v: number) => (Math.round(v * LB / 50) * 50).toLocaleString('en-US');
const fill = (d: D, c: string, ...p: number[]) => { d.fillStyle = c; d.beginPath(); for (let i = 0; i < p.length; i += 2) d.lineTo(p[i], p[i + 1]); d.closePath(); d.fill(); };
const box = (d: D, c: string, x: number, y: number, w: number, h: number, l = 1.5) => { d.strokeStyle = c; d.lineWidth = l; d.strokeRect(x, y, w, h); };
/** A half-ring dial with its figure in the middle. */
function ring(d: D, cx: number, cy: number, r: number, v: number, name: string, fig: string, col: string, marks: number[] = [], red = 2) {
  const a0 = Math.PI * .78, sp = Math.PI * 1.44, a = (q: number) => a0 + clamp(q) * sp; d.lineCap = 'butt'; d.lineWidth = r * .13; d.strokeStyle = '#1c282e'; d.beginPath(); d.arc(cx, cy, r, a0, a(1)); d.stroke(); if (v > .004) { d.strokeStyle = v > red ? C.r : col; d.beginPath(); d.arc(cx, cy, r, a0, a(v)); d.stroke(); }
  for (const m of marks) { const t = a(m); line(d, C.w, 2, cx + Math.cos(t) * r * .9, cy + Math.sin(t) * r * .9, cx + Math.cos(t) * r * 1.14, cy + Math.sin(t) * r * 1.14); } const t = a(v); line(d, '#fff', 2.5, cx + Math.cos(t) * r * .5, cy + Math.sin(t) * r * .5, cx + Math.cos(t) * r * 1.1, cy + Math.sin(t) * r * 1.1);
  text(d, fig, cx, cy + r * .02, r * .52, C.w, 'center'); text(d, name, cx, cy + r * .74, r * .28, C.grey, 'center');
}
const row = (d: D, x: number, y: number, w: number, z: number, a: string, b: string, c = C.w) => { text(d, a, x, y, z, C.grey); text(d, b, x + w, y, z, c, 'right'); };
const egtMax = (f: Flight) => f.s.id === 'f35' ? 1000 : 950, nozzle = (f: Flight, i: number) => { const e = f.engines[i]; return e.n < .05 ? 100 : Math.round(e.burn > .05 ? 40 + 55 * e.burn : clamp(1 - e.n, .08, 1) * 90); };

export const PAGES: Record<Name, Page> = {
  EFI: (d, x, y, w, h, f, n) => pfd(d, x, y, w, h, f, n),
  TSD: (d, x, y, w, h, f, n, s) => map(d, x, y, w, h, f, n, s, 25000),
  ENG: (d, x, y, w, h, f) => {
    const N = f.engines.length, one = N === 1, cw = w / N, small = h < w * .7;
    f.engines.forEach((e, i) => { const cx = x + cw * (i + .5), r = Math.min(cw * (one ? .24 : .33), h * (small ? .34 : .23)), T = thrust(f, i), cy = y + h * (small ? .5 : .34), c = e.burn > .05 ? C.y : C.g;
      if (small) { ring(d, x + cw * (i + .5), cy, r, T / 150, 'THR %', String(T), c, [.667]); return; }
      if (one) { ring(d, x + w * .27, cy, r, T / 150, 'THRUST %', String(T), c, [.667]); ring(d, x + w * .75, cy, r, e.egt / egtMax(f) * .9, 'EGT °C', String(Math.round(e.egt)), C.g, [.9], .9); } else ring(d, cx, cy, r, T / 150, `THR ${'LR'[i]} %`, String(T), c, [.667]);
      const z = h * .058, x0 = x + cw * i + cw * .08, rw = cw * .84, L: [string, string, string][] = [['N2', `${(e.n * 100).toFixed(1)}%`, C.w], ...(one ? [] : [['EGT', `${Math.round(e.egt)}°C`, C.w] as [string, string, string]]), ['FF PPH', (Math.round(e.flow * 3600 * LB / 50) * 50).toLocaleString('en-US'), C.w], ['NOZ', `${nozzle(f, i)}%`, C.w], ['OIL PSI', String(Math.round(e.n * 62)), e.n > .3 ? C.g : C.y], ['HYD PSI', String(Math.round(clamp(e.n / .5) * 400) * 10), e.n > .45 ? C.g : C.y]]; L.forEach(([a, b, c], j) => row(d, x0, y + h * (.635 + j * (one ? .078 : .066)), rw, one ? z : z * .88, a, b, c)); if (i) line(d, '#2a363d', 1.5, x + cw, y + h * .08, x + cw, y + h * .97); });
  },
  // tanks fill from the middle out and empty from the wings in
  FUEL: (d, x, y, w, h, f) => {
    const M = f.s.fuelMax, z = Math.min(h * .075, w * .062), /* a small window shows the drawing and two figures, the rest waits for the large one */ tiny = w < 240, parts: [string, number, number, number, number, number][] = f.s.id === 'f35' ? [['F1', .24, .5, .24, .20, .15], ['F2', .20, .5, .41, .20, .13], ['WL', .15, .22, .50, .26, .12], ['WR', .15, .78, .50, .26, .12], ['F5', .26, .5, .59, .22, .18]] : [['F1', .30, .5, .24, .20, .16], ['WL', .20, .21, .48, .28, .13], ['WR', .20, .79, .48, .28, .13], ['A1', .15, .38, .60, .20, .15], ['A2', .15, .62, .60, .20, .15]]; let left = f.fuel; const body = parts.filter((p) => p[0][0] !== 'W'), B = body.reduce((a, p) => a + p[1], 0) * M, inB = Math.min(left, B); left -= inB;
    outline(d, x + w / 2, y + h * .43, h * .0082, f.s.id === 'f35', '#141d22'); for (const [nm, share, px, py, pw, ph] of parts) { const wing = nm[0] === 'W', k = wing ? clamp(left / (M - B)) : inB / B, X = x + w * (px - pw / 2), Y = y + h * (py - ph / 2); d.fillStyle = '#0c1417'; d.fillRect(X, Y, w * pw, h * ph); d.fillStyle = k < .15 && !wing ? '#8a6c14' : '#1f6b3a'; d.fillRect(X, Y + h * ph * (1 - k), w * pw, h * ph * k); box(d, C.grey, X, Y, w * pw, h * ph); if (!tiny) text(d, nm, x + w * px, Y + h * ph * .32, z * .8, C.grey, 'center'); text(d, String(Math.round(share * M * k * LB / 50) * 50), x + w * px, Y + h * ph * (tiny ? .54 : .70), z * (tiny ? 1.1 : .95), C.w, 'center'); }
    const low = f.fuel < M * .12, run = f.engines.some((e) => e.on), cg = f.s.id === 'f35' ? 25.4 + 1.6 * (inB / B) : 24.1 + 1.9 * (inB / B); text(d, 'TOTAL LB', x + w * .04, y + h * .09, z * .9, C.grey); text(d, pounds(f.fuel), x + w * .04, y + h * .175, z * 1.35, low ? C.r : C.w); text(d, 'BINGO', x + w * (tiny ? .84 : .96), y + h * .09, z * .9, C.grey, 'right'); text(d, pounds(M * .18), x + w * .96, y + h * .175, z * 1.2, C.c, 'right');
    if (tiny) { text(d, run ? 'PUMP ON' : 'PUMP OFF', x + w * .5, y + h * .93, z * 1.15, run ? C.g : C.y, 'center'); return; }
    row(d, x + w * .05, y + h * .76, w * .40, z, 'PUMP', run ? 'ON' : 'OFF', run ? C.g : C.y); row(d, x + w * .55, y + h * .76, w * .40, z, 'TEMP', '23°C'); row(d, x + w * .05, y + h * .86, w * .40, z, 'CG', `${cg.toFixed(1)}%`); row(d, x + w * .55, y + h * .86, w * .40, z, 'FF', String(Math.round(f.engines.reduce((a, e) => a + e.flow, 0) * 3600 * LB / 50) * 50));
  },
  // rudders and wheels seen from above, each with its angle
  FCS: (d, x, y, w, h, f, _n, s) => {
    const f35 = f.s.id === 'f35', k = Math.min(h * .0078, w * .0112), cx = x + w / 2, cy = y + h * .40, z = Math.min(h * .062, w * .056), X = (a: number) => cx + a * k, Y = (b: number) => cy + b * k; outline(d, cx, cy, k, f35, '#1b262c'); const good = f.hyd ? '#2fae57' : '#8a6c14';
    const fl = (f.flap * .5), part = (m: number, pts: number[], v: number) => { fill(d, good, ...pts.map((q, i) => i % 2 ? Y(q) : X(q * m))); const ex = pts[0] * m, ey = Math.max(pts[1], pts[3]); d.fillStyle = '#eafff0'; d.fillRect(X(ex) - 2, Y(ey - 1), 4, v * 7 * k); }, W = f35 ? [33, 15, 15, 23, 15, 19, 33, 11] : [34, 24, 14, 29, 14, 25, 34, 20], T = f35 ? [13, 31, 23, 41, 23, 48, 11, 46] : [13, 32, 25, 44, 25, 50, 12, 48];
    for (const m of [-1, 1]) { const a = clamp(-m * f.ail * .8 + fl, -1, 1), e = clamp(f.elev + m * f.ail * -.25, -1, 1); part(m, W, a); part(m, T, e); const r = f.rud * 20 * D2R; line(d, C.g, 4, X(m * 8), Y(33), X(m * 8 - Math.sin(r) * 9), Y(33 + Math.cos(r) * 9)); text(d, String(Math.round(a * 25) || 0), X(m * 42), Y(f35 ? 14 : 26), z * .9, C.w, 'center'); text(d, String(Math.round(e * 25) || 0), X(m * 31), Y(46), z * .9, C.w, 'center'); }
    for (const [a, b] of [[0, -33], [-8, 6], [8, 6]]) { const g = f.gear; d.fillStyle = g > .98 ? C.g : g < .02 ? '#0c1417' : C.y; d.beginPath(); d.arc(X(a), Y(b), 4.4 * k, 0, 7); d.fill(); d.strokeStyle = g < .02 ? C.dim : '#0c1417'; d.lineWidth = 1.5; d.stroke(); }
    const L: [string, string, string][] = [['GEAR', f.gear > .98 ? 'DOWN' : f.gear < .02 ? 'UP' : 'TRANSIT', f.gear > .98 ? C.g : f.gear < .02 ? C.w : C.y], ['CANOPY', s.canopy > .02 ? 'OPEN' : 'LOCKED', s.canopy > .02 ? C.y : C.g], ['PARK BRAKE', f.c.park ? 'SET' : 'OFF', f.c.park ? C.y : C.w]]; if (w < 240) { /* one line, large enough to read, in a small window */ const q = L.find((q) => q[2] !== C.w && q[2] !== C.g) ?? L[0]; text(d, `${q[0]} ${q[1]}`, cx, y + h * .93, z * 1.25, q[2], 'center'); return; } L.forEach(([a, b, c], i) => row(d, x + w * .07, y + h * (.83 + i * .068), w * .86, z, a, b, c));
  },
  // the list ticks itself: what the jet can feel, it marks as done
  CKL: (d, x, y, w, h, f, _n, s) => {
    const e = f.engines, run = (i: number) => e[i].on && e[i].n > f.s.idle - .02, two = e.length > 1, air = !f.onGround, [t, L]: [string, [string, string, boolean][]] = air && f.gear < .5 && f.agl > 900 ? ['CRUISE', [['LDG GEAR', 'UP', f.gear < .02], ['FUEL', 'CHECK', f.fuel > f.s.fuelMax * .18], ['CABIN PRESS', 'CHECK', true], ['OXYGEN', 'ON', true]]] : air ? ['LANDING', [['LDG GEAR', 'DOWN', f.gear > .98], ['GEAR LIGHTS', '3 GREEN', f.gear > .98], ['HOOK', 'UP', true], ['SPEED', `${f.s.app} KT`, Math.abs(f.cas * KT - f.s.app) < 12], ['FUEL', 'CHECK', f.fuel > f.s.fuelMax * .12]]] : e.every((_, i) => run(i)) ? ['BEFORE TAKEOFF', [['CANOPY', 'LOCKED', s.canopy < .01], ['FLT CONTROLS', 'FREE', f.hyd], ['PARK BRAKE', 'OFF', !f.c.park], ['TRIM', 'T/O', true], ['WARNINGS', 'NONE', !s.warn.length]]] : ['ENGINE START', [['BATTERY', 'ON', s.power], [two ? 'APU' : 'IPP', 'RUN', s.apu > .99], ...(two ? [['ENGINE R', 'IDLE', run(1)], ['ENGINE L', 'IDLE', run(0)]] as [string, string, boolean][] : [['ENGINE', 'IDLE', run(0)]] as [string, string, boolean][]), ['HYD PRESS', '4000', f.hyd], ['CANOPY', 'CLOSE', s.canopy < .01]]];
    const z = Math.min(h * .085, w * .066), sm = h < w * .8; text(d, t, x + w / 2, y + h * .10, z * 1.05, C.c, 'center'); line(d, C.dim, 1.5, x + w * .05, y + h * .165, x + w * .95, y + h * .165); const next = L.findIndex((q) => !q[2]); L.forEach(([a, b, ok], i) => { const yy = y + h * (sm ? .26 + i * .13 : .24 + i * .105); if (i === next) { d.fillStyle = 'rgba(63,211,255,.13)'; d.fillRect(x + w * .02, yy - z * .72, w * .96, z * 1.44); } box(d, ok ? C.g : C.grey, x + w * .05, yy - z * .4, z * .8, z * .8); if (ok) line(d, C.g, 2.5, x + w * .05 + z * .15, yy, x + w * .05 + z * .35, yy + z * .25, x + w * .05 + z * .75, yy - z * .4); const c = ok ? C.g : i === next ? C.w : C.grey; text(d, a, x + w * .05 + z * 1.25, yy, z, c); text(d, b, x + w * .95, yy, z, c, 'right'); });
  },
  ICAWS: (d, x, y, w, h, _f, _n, s) => { const z = Math.min(h * .135, w * .085); if (!s.warn.length) { text(d, 'NO ACTIVE ICAWS', x + w / 2, y + h * .5, z * .85, C.dim, 'center'); return; } s.warn.slice(0, 5).forEach((t, i) => { const red = /PULL|STALL|ENGINE|FIRE/.test(t) && !s.test, yy = y + h * (.14 + i * .175); d.fillStyle = red ? '#7a1410' : 'rgba(255,216,58,.14)'; d.fillRect(x + w * .03, yy - z * .66, w * .94, z * 1.32); text(d, t, x + w * .07, yy + 1, z, red ? '#fff' : C.y); }); },
  CNI: (d, x, y, w, h, _f, n) => { const z = Math.min(h * .105, w * .07), L: [string, string, string][] = [['COM A', '124.100 TWR', C.g], ['COM B', '121.700 GND', C.w], ['ILS', '110.30 / 257', n.ils ? C.g : C.w], ['TCN', '41X', C.w], ['IFF', 'M3 4512', C.w], ['LINK', 'SILENT', C.grey]]; L.forEach(([a, b, c], i) => row(d, x + w * .05, y + h * (.15 + i * .145), w * .90, z, a, b, c)); },
  // doors of the weapon bays; the jet flies empty
  SMS: (d, x, y, w, h, f) => { const z = Math.min(h * .07, w * .06), k = h * .0078, cx = x + w / 2, cy = y + h * .42; outline(d, cx, cy, k, f.s.id === 'f35', '#1b262c'); for (const m of [-1, 1]) { box(d, C.grey, cx + m * 5.2 * k - 3.6 * k, cy - 8 * k, 7.2 * k, 26 * k); text(d, 'EMPTY', cx + m * 27 * k, cy - 22 * k, z * .9, C.grey, 'center'); } row(d, x + w * .08, y + h * .84, w * .84, z, 'BAY DOORS', 'CLOSED', C.g); row(d, x + w * .08, y + h * .92, w * .84, z, 'MASTER ARM', 'SAFE', C.g); },
};
/** The jet from above, in the middle of a page; the unit is a hundredth of its length. */
function outline(d: D, cx: number, cy: number, k: number, f35: boolean, c: string) {
  const P = f35 ? [0, -50, 3, -43, 6, -34, 10, -27, 12, -14, 35, 9, 35, 15, 14, 24, 14, 31, 24, 41, 24, 48, 10, 47, 6, 50] : [0, -50, 3, -42, 6, -33, 9, -25, 13, -18, 14, -11, 36, 18, 36, 24, 14, 30, 14, 33, 26, 44, 26, 50, 12, 49, 7, 47]; const q = [...P]; for (let i = P.length - 2; i >= 0; i -= 2) q.push(-P[i], P[i + 1]); fill(d, c, ...q.map((v, i) => i % 2 ? cy + v * k : cx + v * k)); d.strokeStyle = '#6f7f87'; d.lineWidth = 1.5; d.stroke(); fill(d, '#0c1417', ...[0, -37, 3, -33, 3.4, -27, 0, -19, -3.4, -27, -3, -33].map((v, i) => i % 2 ? cy + v * k : cx + v * k));
}

/** The F-35's one wide screen: a strip of touch fields on top, then windows that swap their pages when they are touched. */
export class Wide {
  big: [Name, Name] = ['EFI', 'ENG']; small: [Name, Name][] = [['ICAWS', 'CKL'], ['FUEL', 'FCS']]; range = 1; /** Where the finger was and how long ago. */ private hit = { x: 0, y: 0, t: 9 }; private last = 0;
  readonly ranges = [9260, 18520, 37040, 74080];
  private geo(w: number, h: number) { const b = h * .125, q = w / 4, m = (h - b) * .69; return { b, q, m }; }
  paint = (d: D, w: number, h: number, f: Flight, n: Nav, s: Sys) => {
    const { b, q, m } = this.geo(w, h), now = s.t; this.hit.t += Math.max(0, Math.min(.5, now - this.last)); this.last = now; d.fillStyle = '#03060a'; d.fillRect(0, 0, w, h); this.strip(d, w, b, f, s);
    map(d, 0, b, q * 2, h - b, f, n, s, this.ranges[this.range], .68, true); this.frame(d, 0, b, q * 2, h - b, 'TSD', '#ffd83a'); const z = (h - b) * .052; text(d, `RNG ${Math.round(this.ranges[this.range] / 1852)} NM`, q * 2 - 10, h - z * .9, z, C.c, 'right'); text(d, 'LOCHIN 1', 10, h - z * .9, z, C.grey);
    for (const i of [0, 1]) { const x = q * (2 + i); this.page(d, this.big[i], x, b, q, m, f, n, s); this.frame(d, x, b, q, m, this.big[i]); for (const j of [0, 1]) { const xx = x + q / 2 * j; this.page(d, this.small[i][j], xx, b + m, q / 2, h - b - m, f, n, s); this.frame(d, xx, b + m, q / 2, h - b - m, '', C.c); } }
    if (this.hit.t < .35) { d.strokeStyle = `rgba(160,230,255,${.8 * (1 - this.hit.t / .35)})`; d.lineWidth = 4; d.beginPath(); d.arc(this.hit.x * w, this.hit.y * h, 12 + this.hit.t * 90, 0, 7); d.stroke(); }
  };
  private page(d: D, k: Name, x: number, y: number, w: number, h: number, f: Flight, n: Nav, s: Sys) { d.save(); d.beginPath(); d.rect(x, y, w, h); d.clip(); if (k === 'EFI' && h < w) attitude(d, x, y, w, h, f, false); else PAGES[k](d, x, y, w, h, f, n, s); d.restore(); }
  /** Window edge with the hatched corner of a window that can grow. */
  private frame(d: D, x: number, y: number, w: number, h: number, name: string, corner = '') { box(d, '#3a4a53', x + 1, y + 1, w - 2, h - 2, 2); void name; if (corner) for (let i = 1; i < 4; i++) line(d, corner, 2, x + w - 3, y + 3 + i * 6, x + w - 3 - i * 6, y + 3); }
  private strip(d: D, w: number, b: number, f: Flight, s: Sys) {
    const T = thrust(f), e = f.engines[0], X = [0, .17, .36, .48, .60, .80, 1].map((v) => v * w), z = b * .40; d.fillStyle = '#10181d'; d.fillRect(0, 0, w, b); X.slice(1, -1).forEach((x) => line(d, '#33434c', 2, x, 0, x, b)); const bar = (x: number, l: number, v: number, c: string, mark = 0) => { d.fillStyle = '#26343b'; d.fillRect(x, b * .70, l, b * .16); d.fillStyle = c; d.fillRect(x, b * .70, l * clamp(v), b * .16); if (mark) line(d, C.w, 2, x + l * mark, b * .64, x + l * mark, b * .92); };
    text(d, 'THR', X[0] + 10, b * .36, z, C.grey); text(d, `${T}%`, X[1] - 12, b * .36, z * 1.2, e.burn > .05 ? C.y : C.g, 'right'); bar(X[0] + 10, X[1] - 22, T / 150, e.burn > .05 ? C.y : C.g, .667); text(d, 'FUEL', X[1] + 10, b * .36, z, C.grey); text(d, pounds(f.fuel), X[2] - 12, b * .36, z * 1.2, f.fuel < f.s.fuelMax * .12 ? C.r : C.w, 'right'); bar(X[1] + 10, X[2] - X[1] - 22, f.fuel / f.s.fuelMax, C.g, .18);
    const two = (i: number, a: string, v: string, c: string) => { text(d, a, (X[i] + X[i + 1]) / 2, b * .28, z * .85, C.grey, 'center'); text(d, v, (X[i] + X[i + 1]) / 2, b * .69, z * 1.1, c, 'center'); }; two(2, 'GEAR', f.gear > .98 ? 'DOWN' : f.gear < .02 ? 'UP' : '· · ·', f.gear > .98 ? C.g : f.gear < .02 ? C.w : C.y); two(3, 'IPP', s.apu > .95 ? 'RUN' : s.apu > .02 ? 'START' : 'OFF', s.apu > .95 ? C.g : C.y); two(4, 'COM A  TWR', '124.100', C.c); const k = s.warn.length; if (k) { d.fillStyle = s.warn.some((t) => /PULL|STALL/.test(t)) ? '#a01812' : '#5c4a08'; d.fillRect(X[5] + 2, 0, w - X[5], b); } two(5, 'ICAWS', k ? s.warn[Math.floor(s.t / 1.5) % k] : 'CLEAR', k ? C.y : C.g);
  }
  /** A finger on the glass; u from the left, v from the top, 0 to 1. */
  tap = (u: number, v: number) => {
    this.hit = { x: u, y: v, t: 0 }; const { b, m } = this.geo(1, 1); if (v < b) { const i = [.17, .36, .48, .60, .80, 1].findIndex((x) => u < x); this.open((['ENG', 'FUEL', 'FCS', 'ENG', 'CNI', 'ICAWS'] as const)[i]); return; }
    if (u < .5) { this.range = (this.range + 1) % this.ranges.length; return; } const i = u < .75 ? 0 : 1; if (v > b + m) { const j = u % .25 < .125 ? 0 : 1, t = this.small[i][j]; this.small[i][j] = this.big[i]; this.big[i] = t; } else { const all: Name[] = ['EFI', 'ENG', 'FUEL', 'FCS', 'CKL', 'CNI', 'SMS', 'ICAWS'], used = [...this.big, ...this.small.flat()]; let k = all.indexOf(this.big[i]); for (let g = 0; g < 8; g++) { k = (k + 1) % 8; if (!used.includes(all[k])) break; } this.big[i] = all[k]; }
  };
  /** Brings a page to a large window. */
  private open(k: Name) { if (this.big.includes(k)) return; for (const i of [0, 1]) for (const j of [0, 1]) if (this.small[i][j] === k) { this.small[i][j] = this.big[i]; this.big[i] = k; return; } this.big[1] = k; }
}
/** One of the F-22's square screens: a few pages, the buttons on its edge name them, a touch goes to the next. */
export class Square {
  i = 0; constructor(private names: Name[], private own: Partial<Record<Name, Page>> = {}) {}
  tap = () => { this.i = (this.i + 1) % this.names.length; };
  paint = (d: D, w: number, h: number, f: Flight, n: Nav, s: Sys) => { const t = h * .075, k = this.names[this.i]; d.save(); d.beginPath(); d.rect(0, 0, w, h - t); d.clip(); (this.own[k] ?? PAGES[k])(d, 0, 0, w, h - t, f, n, s); d.restore(); if (this.names.length < 2) return; const q = w / 5, o = (5 - this.names.length) / 2; d.fillStyle = '#04070a'; d.fillRect(0, h - t, w, t); this.names.forEach((a, i) => { const cx = q * (o + i + .5); text(d, a, cx, h - t * .48, t * .68, i === this.i ? C.g : C.grey, 'center'); if (i === this.i) box(d, C.g, cx - q * .46, h - t * .94, q * .92, t * .88, 2); }); };
}
/** The F-22's left small screen: spare horizon with speed and height, alive as long as there is any power. */
export const standby: Page = (d, x, y, w, h, f) => { const k = w * .25; attitude(d, x + k, y, w - 2 * k, h, f, false); d.fillStyle = '#060a0d'; d.fillRect(x, y, k, h); d.fillRect(x + w - k, y, k, h); const z = h * .15, B = (X: number, v: string, a: string) => { box(d, C.w, X + 3, y + h * .38, k - 6, h * .24); text(d, v, X + k / 2, y + h * .51, z * Math.min(1, 3.3 / v.length), C.w, 'center'); text(d, a, X + k / 2, y + h * .24, z * .72, C.grey, 'center'); }; B(x, String(knots(f)), 'KT'); B(x + w - k, String(Math.round(f.pos.y * FT / 10) * 10), 'FT'); text(d, String(Math.round(f.heading) % 360).padStart(3, '0'), x + w / 2, y + h * .9, z * .9, '#fff', 'center'); text(d, f.mach.toFixed(2), x + k / 2, y + h * .78, z * .8, C.w, 'center'); };
/** The right one: what is wrong, or the radio and fuel when nothing is. */
export const upfront: Page = (d, x, y, w, h, f, n, s) => { const z = h * .125, L = s.warn.slice(0, 8); L.forEach((t, i) => text(d, t, x + w * (i % 2 ? .52 : .04), y + h * (.13 + (i >> 1) * .165), z * .84, /PULL|STALL|ENGINE/.test(t) ? C.r : C.y)); if (!L.length) { row(d, x + w * .04, y + h * .13, w * .92, z, 'COM1 TWR', '124.100', C.g); row(d, x + w * .04, y + h * .30, w * .92, z, 'COM2 GND', '121.700'); row(d, x + w * .04, y + h * .47, w * .92, z, 'TCN 41X', `${n.dme.toFixed(1)} NM`); } line(d, C.dim, 1.5, x, y + h * .78, x + w, y + h * .78); row(d, x + w * .04, y + h * .89, w * .92, z * 1.1, 'FUEL', pounds(f.fuel), f.fuel < f.s.fuelMax * .12 ? C.r : C.w); };
/** The window in the F-22's key panel: one page for each of the first keys above it. A caret marks what the number keys would change. */
export const KEYED = ['STPT', 'COM 1', 'COM 2', 'NAV', 'ALT', 'OTHR'] as const;
export function keyed(f: Flight, n: Nav, i: number): [string, string][] {
  const ft = (v: number) => String(Math.round(v * 3.28084 / 10) * 10); switch (KEYED[i % KEYED.length]) {
    case 'STPT': { const gs = Math.hypot(f.vel.x, f.vel.z), t = gs > 30 ? n.nm * 1852 / gs : 0; return [['>' + n.name, ''], ['BRG', `${String(Math.round(n.brg) % 360).padStart(3, '0')}°`], ['RNG', `${n.nm.toFixed(1)} NM`], ['TTG', t ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}` : '--:--']]; }
    case 'COM 1': return [['>124.100', ''], ['TWR', 'UHF'], ['VOL', '70'], ['SQL', 'ON']];
    case 'COM 2': return [['>121.700', ''], ['GND', 'UHF'], ['VOL', '55'], ['SQL', 'ON']];
    case 'NAV': return [['>TCN 41X', ''], ['DME', `${n.dme.toFixed(1)} NM`], ['CRS', `${String(Math.round(n.course) % 360).padStart(3, '0')}°`], ['ILS', n.ils ? 'ON' : 'OFF']];
    case 'ALT': return [['>LOW 300', ''], ['BARO', ft(f.pos.y)], ['RADAR', f.agl < 1524 ? ft(f.agl) : '----'], ['FT', '']];
    default: return [['>BINGO', pounds(f.s.fuelMax * .18)], ['FUEL', pounds(f.fuel)], ['FF', String(Math.round(f.engines.reduce((a, e) => a + e.flow, 0) * 3600 * LB / 50) * 50)], ['LB', '']];
  }
}
export const keypage = (i: () => number): Page => (d, x, y, w, h, f, n) => { const k = i() % KEYED.length, z = h * .185, G = '#9dffb0'; text(d, KEYED[k], x + w * .04, y + h * .12, z, G); text(d, `${k + 1}/${KEYED.length}`, x + w * .96, y + h * .12, z * .8, G, 'right'); line(d, '#2f5a3a', 2, x, y + h * .225, x + w, y + h * .225); keyed(f, n, k).forEach(([a, b], j) => { const Y = y + h * (.335 + j * .185); text(d, a, x + w * .04, Y, z * .95, G); if (b) text(d, b, x + w * .96, Y, z * .95, G, 'right'); }); };
