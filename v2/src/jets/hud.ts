import * as THREE from 'three';
import { canvas, clamp, D2R } from '../util';
import type { Flight } from '../sim/flight';
import type { JetId } from './model';

const KT = 1.94384, FT = 3.28084, V = new THREE.Vector3(), Q = new THREE.Quaternion();
export interface Nav { brg: number; nm: number; name: string; course: number; dme: number; loc: number; gs: number; ils: boolean }
/**
 * Signs that stand at infinity: each dot of the glass shows the sign that lies in its direction, so they stay on the world behind
 * when the head moves, as on a real collimated sight. `frame` is the jet for a fixed glass and the head for the helmet.
 */
export class Hud {
  mesh: THREE.Mesh; private c: HTMLCanvasElement; private d: CanvasRenderingContext2D; private t: THREE.CanvasTexture; readonly half: number; private s: number; private u = { map: { value: null as THREE.Texture | null }, inv: { value: new THREE.Matrix3() }, half: { value: 0 }, lit: { value: 1.9 }, tint: { value: new THREE.Color(.12, 1, .28) }, jet: { value: new THREE.Matrix3() } };
  constructor(public id: JetId, glass: THREE.BufferGeometry, public helmet: boolean) {
    this.s = 1024; [this.c, this.d] = canvas(this.s, this.s); this.t = new THREE.CanvasTexture(this.c); this.t.generateMipmaps = true; this.t.minFilter = THREE.LinearMipmapLinearFilter; this.t.anisotropy = 4; this.half = Math.tan((helmet ? 20 : id === 'f22' ? 14 : 11) * D2R); this.u.map.value = this.t; this.u.half.value = this.half;
    this.mesh = new THREE.Mesh(glass, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, depthTest: !helmet, /* light added to what is behind, and a faint shade round each stroke so that bright cloud does not swallow it */ blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, toneMapped: false,
      vertexShader: helmet ? 'varying vec3 d, j; uniform mat3 jet; void main() { d = vec3(position.xy, -1.); j = jet * d; gl_Position = projectionMatrix * vec4(position.xy, -1., 1.); }' : 'varying vec3 d; uniform mat3 inv; void main() { vec4 w = modelMatrix * vec4(position, 1.); d = inv * (w.xyz - cameraPosition); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: (helmet ? 'varying vec3 j;\n#define OVER smoothstep(-.325, -.30, j.y / mix(length(j.yz), length(j), smoothstep(.34, .80, abs(j.x / length(j)))) + .28 * max(0., abs(j.x / length(j)) - .34))\n' : '#define OVER 1.\n') + 'varying vec3 d; uniform sampler2D map; uniform float half_, lit; uniform vec3 tint; void main() { vec2 p = d.xy / -d.z / HALF; if (d.z > 0. || max(abs(p.x), abs(p.y)) > 1.) discard; float a = texture2D(map, p * .5 + .5).g; float o = OVER, h = clamp(max(a, 3.2 * texture2D(map, p * .5 + .5, 3.).g), 0., 1.); a *= o; gl_FragColor = vec4(tint * a * lit, h * o * .74); }'.replace('uniform float half_, lit', 'uniform float lit').replace('HALF', this.half.toFixed(5)) }));
    this.mesh.renderOrder = 20; this.mesh.frustumCulled = false;
  }
  /** How bright the signs are, against a sunny day. */ dim(k: number) { this.u.lit.value = 1.9 * k; }
  private still = new THREE.Quaternion();
  /** Where the head looks now, not where it looked when the signs were drawn: else they flash over the panel in a quick glance down. */
  glance() { if (this.helmet) this.mesh.onBeforeRender = (_g, _s, cam) => { this.u.jet.value.setFromMatrix4(M4.makeRotationFromQuaternion(Q2.copy(this.still).multiply(cam.getWorldQuaternion(Q)))); }; }
  /** Draws the signs. `q`: how the frame stands in the world. */
  draw(f: Flight, q: THREE.Quaternion, nav: Nav, on: boolean, note: string, off = 0) {
    const d = this.d, S = this.s, C = S / 2, k = C / this.half; d.clearRect(0, 0, S, S); if (!on) { this.t.needsUpdate = true; return; }
    Q.copy(q).invert(); this.u.inv.value.setFromMatrix4(M4.makeRotationFromQuaternion(Q)); this.still.copy(f.q).invert(); const put = (v: THREE.Vector3): [number, number, boolean] => { V.copy(v).applyQuaternion(Q); return [C + V.x / Math.max(.05, -V.z) * k, C - V.y / Math.max(.05, -V.z) * k, V.z < -.3]; };
    const f14 = this.id === 'f14', f22 = this.id === 'f22', u = S / 1024; d.strokeStyle = d.fillStyle = '#0f0'; d.lineWidth = 4 * u; d.lineCap = 'butt'; d.textBaseline = 'middle'; const tall = innerWidth < innerHeight, big = this.helmet ? 1.22 : tall ? (f22 ? 1.6 : 1.85) : 1.35, fig = this.helmet || !tall ? 1 : f22 ? 1.24 : 1.26, small = this.helmet || !tall ? 1 : f22 ? 1.32 : 1.38, font = (n: number) => { d.font = `${n * u * big}px "Share Tech Mono", ui-monospace, Menlo, Consolas, monospace`; }, ln = (...p: number[]) => { d.beginPath(); d.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) d.lineTo(p[i], p[i + 1]); d.stroke(); }, tx = (s: string, x: number, y: number, a: CanvasTextAlign = 'center') => { d.textAlign = a; d.fillText(s, x, y); };
    const bore = Q2.copy(f.q), head = f.heading * D2R, air = f.tas > 25, gs = Math.hypot(f.vel.x, f.vel.z); const vel = air ? V2.copy(f.vel).normalize() : V2.set(0, 0, -1).applyQuaternion(bore);
    // flight path marker
    const [fx, fy, fOk] = put(vel), X = clamp(fx, C - 330 * u, C + 330 * u), Y = clamp(fy, C - 400 * u, C + 400 * u); void fOk;
    // ladder round the way the jet flies
    const tr = air && gs > 15 ? Math.atan2(f.vel.x, -f.vel.z) : head, zone = (x: number, y: number) => Math.hypot(x - C, (y - C) * .92) < C * .80; font(25);
    for (let a = -90; a <= 90; a += 5) { const e = a * D2R; if (Math.abs(a) === 90) continue; const at = (az: number, de = 0) => put(V3.set(Math.sin(tr + az * D2R) * Math.cos(e + de), Math.sin(e + de), -Math.cos(tr + az * D2R) * Math.cos(e + de))); const m = at(0); if (!m[2] || !zone(m[0], m[1])) continue; /* none through the compass tape */ if (this.helmet && Math.abs(m[1] - C + 342 * u) < 52 * u) continue; const g = 1 / Math.max(.25, Math.cos(e)), w = a === 0 ? (this.helmet ? 9 : f14 ? 4.6 : 5.6) : f14 ? 3.6 : 4.2, n = a === 0 ? 1.6 : 1.5;
      for (const s of [-1, 1]) { const [x1, y1] = at(s * n * g), [x2, y2] = at(s * w * g); d.setLineDash(a < 0 ? [14 * u, 9 * u] : []); ln(x1, y1, x2, y2); d.setLineDash([]); if (a) { const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1, o = (a > 0 ? 1 : -1) * 15 * u * s; ln(x2, y2, x2 - dy / l * o * 1, y2 + dx / l * o * 1); tx(String(Math.abs(a)), x2 + dx / l * 24 * u, y2 + dy / l * 24 * u); } } }
    // the figures come first: the ladder breaks off where they stand
    const off1 = this.helmet ? 335 : 350 - 42 * (big - 1) - (f22 && tall ? 20 : 0), L = C - off1 * u, R = C + off1 * u, T = C - (f22 || this.helmet ? 40 : 20) * u; { const c = 25 * big * small * .55 * u, hh = 24 * big * fig * u, r = (this.helmet ? 34 : 25.5 * big * small) * u, low = (n: number) => T + hh + (n + .3) * r; d.clearRect(L - 3.8 * c, T - hh, 8.8 * c, low(f.gear > .5 || this.helmet ? 3 : 1) - T + hh); d.clearRect(R - 5 * c, T - hh - r, 8.8 * c, low(this.helmet ? 1 : 3) - T + hh + r); if (this.helmet) d.clearRect(R - 112 * u, C + 42 * u, 224 * u, 68 * u); }
    // jet's own nose
    const [bx, by, bOk] = put(V3.set(0, 0, -1).applyQuaternion(bore)); if (bOk && zone(bx, by)) ln(bx - 30 * u, by, bx - 15 * u, by, bx - 7.5 * u, by + 12 * u, bx, by, bx + 7.5 * u, by + 12 * u, bx + 15 * u, by, bx + 30 * u, by);
    if (air) { d.beginPath(); d.arc(X, Y, 11 * u, 0, 7); d.stroke(); ln(X - 34 * u, Y, X - 11 * u, Y); ln(X + 11 * u, Y, X + 34 * u, Y); ln(X, Y - 11 * u, X, Y - 24 * u);
      if (f.gear > .5) { const e = clamp((f.alpha / D2R - f.s.appA) * 12, -46, 46) * u; const ex = X - 44 * u; ln(ex + 10 * u, Y - 16 * u - e * 0, ex, Y - 16 * u, ex, Y + 16 * u, ex + 10 * u, Y + 16 * u); ln(ex - 9 * u, Y + e, ex, Y + e); d.lineWidth = 5 * u; ln(ex - 11 * u, Y + e, ex - 2 * u, Y + e); d.lineWidth = 3.2 * u; } }
    // figures keep their place on the glass
    const top = C - (this.helmet ? 330 : 400) * u; font(38 * fig); const still = !air && f.cas * KT < 30, kt = still ? 0 : Math.round(f.cas * KT), ft = Math.round((f.pos.y - 0) * FT / 10) * 10 + 0; const alt = Math.round((f.agl + (f.pos.y - f.agl)) * FT / 10) * 10; void ft;
    const boxed = (s: string, x: number, y: number, w0: number) => { const w = w0 * big * fig / 1.2, hh = 21.5 * big * fig * u; d.strokeRect(x - w * .58, y - hh, w * 1.16, hh * 2); tx(s, x, y + 2 * u); }; boxed(String(Math.max(0, kt)), L, T, 96 * u); boxed(alt.toLocaleString('en-US'), R, T, 128 * u); font(25 * small);
    // few words beside the boxes: what matters now, each on its own line; the radar height and the climb stand on the right
    const row = (this.helmet ? 34 : 25.5 * big * small) * u, y0 = T + (this.helmet ? 52 : 14 + 21.5 * big * fig + 13 * big * small) * u, burn = f.engines[0].burn > .05, left = [air && f.gear > .5 || this.helmet ? `α ${air ? (f.alpha / D2R).toFixed(1) : '0.0'}` : '', !air || f.gear > .5 && !this.helmet ? '' : `M ${f.mach.toFixed(2)}`, this.helmet || Math.abs(f.nz - 1) > .3 ? `G ${f.nz.toFixed(1)}` : '', f.c.throttle > .82 || burn ? 'AB' : f.c.throttle > .78 ? 'MIL' : this.helmet || f.gear > .5 ? `${Math.round(f.engines.reduce((a, e) => a + e.n, 0) / f.engines.length * 100)}%` : '', f.sb > .05 ? 'SPD BRK' : '', f.gear > .02 && f.gear < .98 ? 'GEAR ··' : f.gear > .98 && !f.onGround ? 'GEAR DN' : ''].filter(Boolean); left.forEach((q, i) => tx(q, L, y0 + i * row));
    if (air) tx(`${Math.round(f.vs * FT * 60 / 50) * 50}`, R, T - (this.helmet ? 48 : 10 + 21.5 * big * fig + 13 * big * small) * u); if (f.agl * FT < 5000 && (air || this.helmet)) tx(`R ${Math.round(Math.max(0, f.agl) * FT / (f.agl < 30 ? 2 : 10)) * (f.agl < 30 ? 2 : 10)}`, R, y0);
    // compass tape
    const hw = 190 * u, pd = 9.5 * u; for (let h = Math.ceil((f.heading - 20) / 5) * 5; h <= f.heading + 20; h += 5) { const x = C + (h - f.heading) * pd; if (Math.abs(x - C) > hw) continue; ln(x, top, x, top + (h % 10 ? 9 : 16) * u); if (h % 10 === 0) { font(23); tx(String(((h + 360) % 360) / 10 | 0).padStart(2, '0'), x, top - 15 * u); } } ln(C, top + 19 * u, C - 8 * u, top + 31 * u, C + 8 * u, top + 31 * u, C, top + 19 * u);
    const db = ((nav.brg - f.heading + 540) % 360) - 180, cx = C + clamp(db * pd, -hw, hw); d.lineWidth = 5 * u; ln(cx, top + 2 * u, cx, top + 24 * u); d.lineWidth = 3.2 * u; font(25 * small); const far = `${nav.nm.toFixed(nav.nm < 10 ? 1 : 0)} NM`; if (this.helmet) { tx(`${nav.name}  ${far}`, R, C + 61 * u); tx(`${String(Math.round(nav.brg) % 360).padStart(3, '0')}°`, R, C + 91 * u); } else { const i = f.agl * FT < 5000 && air ? 1 : 0; tx(nav.name, R, y0 + i * row); tx(far, R, y0 + (i + 1) * row); }
    // bank scale
    if (!f14 && air) { const r = 345 * u; for (const a of [-45, -30, -15, 0, 15, 30, 45]) { const w = a * D2R; ln(C + Math.sin(w) * r, C + Math.cos(w) * r, C + Math.sin(w) * (r + (a % 30 ? 10 : 18) * u), C + Math.cos(w) * (r + (a % 30 ? 10 : 18) * u)); } const w = clamp(f.bank, -.9, .9); ln(C - Math.sin(-w) * 0 + Math.sin(w) * (r - 4 * u), C + Math.cos(w) * (r - 4 * u), C + Math.sin(w - .03) * (r - 20 * u), C + Math.cos(w - .03) * (r - 20 * u), C + Math.sin(w + .03) * (r - 20 * u), C + Math.cos(w + .03) * (r - 20 * u), C + Math.sin(w) * (r - 4 * u), C + Math.cos(w) * (r - 4 * u)); }
    // landing beam: two lines that meet in the marker
    if (nav.ils && air) { const gx = X + clamp(nav.loc / 2.5, -1, 1) * 90 * u, gy = Y - clamp(nav.gs / .7, -1, 1) * 90 * u; d.setLineDash([12 * u, 7 * u]); ln(gx, Y - 62 * u, gx, Y + 62 * u); ln(X - 62 * u, gy, X + 62 * u, gy); d.setLineDash([]); }
    font(30); if (note) tx(note, C, C + (this.helmet ? 262 : 290) * u); void off;
    this.t.needsUpdate = true;
  }
}
const M4 = new THREE.Matrix4(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), Q2 = new THREE.Quaternion();
