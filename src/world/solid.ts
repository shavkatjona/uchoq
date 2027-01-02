import { BufferAttribute, BufferGeometry, ShaderMaterial, type DataArrayTexture, type Texture, type Vector4 } from 'three';
import { AIR, WEATHER } from './air';

/** Where the open hangar stands: its gate and its middle */
export const HALL = [392, -222];

/** Layers of materials.webp, in the order they lie in the sheet. PLAIN has no picture, only its tint. */
export const M = {
  PLAIN: -1, STEEL: 0, DOOR: 1, STUCCO: 2, OLIVE: 3, OFFICE: 4, CAB: 5, SHUTTER: 6, TANK: 7, SLABS: 8, ASPHALT: 9,
  GRASS: 10, GRAVEL: 11, BITUMEN: 12, RIBS: 13, PANELS: 14, RUST: 15,
} as const;

type P3 = [number, number, number];
export interface Skin {
  layer: number;
  /** Metres that one picture covers, across and up; 0 stretches it once over the face */
  size?: [number, number];
  tint?: P3;
  /** 0 dull, 1 glass */
  gloss?: number;
}

/** Collects walls, roofs, pipes and vehicles into one mesh, so that a whole airfield is one draw call. */
export class Builder {
  private p: number[] = []; private n: number[] = []; private u: number[] = []; private t: number[] = []; private k: number[] = [];
  private index: number[] = [];
  /** Everything added is turned round the vertical by this angle and moved here. */
  private ox = 0; private oy = 0; private oz = 0; private cos = 1; private sin = 0;

  /** What is added while this is set stands in the open hangar and takes its light from the gate and the lamps there. */
  indoors = false;

  /** Points so far */
  get size() { return this.p.length / 3; }
  /** Corners of triangles so far */
  get corners() { return this.index.length; }

  at(x: number, z: number, turn = 0, y = 0) { this.ox = x; this.oy = y; this.oz = z; this.cos = Math.cos(turn); this.sin = Math.sin(turn); return this; }

  point(p: P3, n: P3, u: number, v: number, s: Skin, shade = 1) {
    const { cos: c, sin: k } = this, t = s.tint ?? [1, 1, 1];
    this.p.push(this.ox + c * p[0] + k * p[2], this.oy + p[1], this.oz - k * p[0] + c * p[2]);
    this.n.push(c * n[0] + k * n[2], n[1], -k * n[0] + c * n[2]);
    this.u.push(u, v);
    this.t.push(t[0] * shade, t[1] * shade, t[2] * shade);
    this.k.push(s.layer + (this.indoors ? 0.3 : 0), s.gloss ?? 0);
    return this.p.length / 3 - 1;
  }

  /** a, b along the bottom, c, d back along the top; seen from outside this runs anticlockwise. */
  quad(a: P3, b: P3, c: P3, d: P3, s: Skin, shade: [number, number] = [1, 1]) {
    const e: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f: P3 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n: P3 = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const l = Math.hypot(...n) || 1; n[0] /= l; n[1] /= l; n[2] /= l;
    const w = s.size ? Math.max(1, Math.round(Math.hypot(...e) / s.size[0])) : 1, h = s.size ? Math.hypot(...f) / s.size[1] : 1;
    const i = this.point(a, n, 0, 1, s, shade[0]); this.point(b, n, w, 1, s, shade[0]); this.point(c, n, w, 1 - h, s, shade[1]); this.point(d, n, 0, 1 - h, s, shade[1]);
    this.index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  /** A box standing at height y; walls and lid may differ. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, side: Skin, lid: Skin = side, front: Skin = side) {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, t = y + h, foot: [number, number] = [y < 0.3 ? 0.72 : 0.95, 1];
    this.quad([a, y, e], [b, y, e], [b, t, e], [a, t, e], side, foot);
    this.quad([b, y, c], [a, y, c], [a, t, c], [b, t, c], side, foot);
    this.quad([b, y, e], [b, y, c], [b, t, c], [b, t, e], side, foot);
    this.quad([a, y, c], [a, y, e], [a, t, e], [a, t, c], front, foot);
    this.quad([a, t, e], [b, t, e], [b, t, c], [a, t, c], lid);
    if (y > 0.2) this.quad([a, y, c], [b, y, c], [b, y, e], [a, y, e], side, [0.45, 0.45]);
  }

  /** An upright round body through (radius, height) pairs. */
  lathe(x: number, z: number, rings: [number, number][], s: Skin, sides = 16, repeat = 4) {
    for (let r = 0; r + 1 < rings.length; r++) {
      const [r0, y0] = rings[r], [r1, y1] = rings[r + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, ny = (r0 - r1) / l, nr = (y1 - y0) / l;
      const start = this.p.length / 3;
      for (let i = 0; i <= sides; i++) {
        const a = i / sides * Math.PI * 2, c = Math.cos(a), k = Math.sin(a), n: P3 = [c * nr, ny, k * nr];
        this.point([x + c * r0, y0, z + k * r0], n, i / sides * repeat, 1 - r / (rings.length - 1), s, y0 < 0.3 ? 0.75 : 1);
        this.point([x + c * r1, y1, z + k * r1], n, i / sides * repeat, 1 - (r + 1) / (rings.length - 1), s);
      }
      for (let i = 0; i < sides; i++) { const q = start + i * 2; this.index.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
    }
  }

  /** A limb or a body: rings of [x, y, z, half depth, half width] joined by a smooth skin. A skin for each length between two rings, or one for all. */
  limb(rings: [number, number, number, number, number][], skins: Skin | Skin[], sides = 6) {
    const start = this.p.length / 3, n = sides + 1, last = rings.length - 1;
    for (let r = 0; r < last; r++) for (const q of [r, r + 1]) {
      const [x, y, z, deep, wide] = rings[q], a = rings[Math.max(q - 1, 0)], c = rings[Math.min(q + 1, last)];
      const d: P3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], l = Math.hypot(...d) || 1; d[0] /= l; d[1] /= l; d[2] /= l;
      // One axis of the ring lies across, towards z, the other is square to it and to the way the limb runs
      const k = Math.hypot(d[0], d[1]) || 1, s: P3 = [-d[2] * d[0] / k, -d[2] * d[1] / k, k], f: P3 = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]], thin = (a[3] + a[4] - c[3] - c[4]) / 2 / l;
      for (let i = 0; i < n; i++) {
        const t = i / sides * Math.PI * 2, u = Math.cos(t), v = Math.sin(t), nu = u * deep, nv = v * wide, m = Math.hypot(nu, nv) || 1, o = [0, 1, 2].map((e) => (s[e] * nu + f[e] * nv) / m + d[e] * thin), w = Math.hypot(...o) || 1;
        this.point([x + s[0] * u * wide + f[0] * v * deep, y + s[1] * u * wide + f[1] * v * deep, z + s[2] * u * wide + f[2] * v * deep], [o[0] / w, o[1] / w, o[2] / w], i / sides, q / last, Array.isArray(skins) ? skins[r] : skins);
      }
    }
    for (let r = 0; r < last; r++) for (let i = 0; i < sides; i++) { const q = start + r * 2 * n + i; this.index.push(q, q + n, q + 1, q + 1, q + n, q + n + 1); }
  }

  /** A smooth curved sheet over a grid of points, its picture laid on from above every `tile` metres. */
  sheet(nu: number, nv: number, at: (u: number, v: number) => P3, s: Skin, tile: number) {
    const start = this.p.length / 3, e = 0.01;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv, p = at(u, v), a = at(Math.max(u - e, 0), v), b = at(Math.min(u + e, 1), v), c = at(u, Math.max(v - e, 0)), d = at(u, Math.min(v + e, 1));
      const x: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y: P3 = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], o: P3 = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = (Math.hypot(...o) || 1) * (o[1] < 0 ? -1 : 1);
      this.point(p, [o[0] / l, o[1] / l, o[2] / l], p[0] / tile, p[2] / tile, s);
    }
    // Seen from above whichever way u and v run
    const a = at(0.5, 0.5), b = at(0.6, 0.5), c = at(0.5, 0.6), up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = start + i * (nv + 1) + j, r = q + nv + 1; if (up) this.index.push(q, r, q + 1, q + 1, r, r + 1); else this.index.push(q, q + 1, r, q + 1, r + 1, r); }
  }

  /** A thin straight bar between two points. */
  bar(a: P3, b: P3, w: number, s: Skin) {
    const d: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1;
    const u: P3 = Math.abs(d[1]) / l > 0.9 ? [1, 0, 0] : [-d[2] / Math.hypot(d[0], d[2]), 0, d[0] / Math.hypot(d[0], d[2])];
    const v: P3 = [(d[1] * u[2] - d[2] * u[1]) / l, (d[2] * u[0] - d[0] * u[2]) / l, (d[0] * u[1] - d[1] * u[0]) / l];
    const c = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([p, q]) => [u[0] * p + v[0] * q, u[1] * p + v[1] * q, u[2] * p + v[2] * q].map((k) => k * w / 2));
    const on = (e: P3, i: number): P3 => [e[0] + c[i][0], e[1] + c[i][1], e[2] + c[i][2]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(on(a, i), on(a, j), on(b, j), on(b, i), s); }
  }

  /** A ready shape: points in metres and a colour for each. */
  shape(points: Float32Array, faces: ArrayLike<number>, paint: ArrayLike<number>) {
    const count = points.length / 3, n = new Float32Array(points.length), at = this.p.length / 3;
    for (let i = 0; i < faces.length; i += 3) {
      const [a, b, c] = [faces[i] * 3, faces[i + 1] * 3, faces[i + 2] * 3], q = points;
      const e = [q[b] - q[a], q[b + 1] - q[a + 1], q[b + 2] - q[a + 2]], f = [q[c] - q[a], q[c + 1] - q[a + 1], q[c + 2] - q[a + 2]];
      const m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
      for (const k of [a, b, c]) { n[k] += m[0]; n[k + 1] += m[1]; n[k + 2] += m[2]; }
      this.index.push(at + faces[i], at + faces[i + 1], at + faces[i + 2]);
    }
    for (let i = 0; i < count; i++) {
      const l = Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) || 1, tint = [0, 1, 2].map((k) => (paint[i * 3 + k] / 255) ** 2.2) as P3;
      this.point([points[i * 3], points[i * 3 + 1], points[i * 3 + 2]], [n[i * 3] / l, n[i * 3 + 1] / l, n[i * 3 + 2] / l], 0, 0, { layer: M.PLAIN, tint, gloss: 0.25 });
    }
  }

  geometry() {
    const g = new BufferGeometry(), f = (a: number[], n: number) => new BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.u, 2));
    g.setAttribute('tint', f(this.t, 3)); g.setAttribute('kind', f(this.k, 2));
    g.setIndex(this.index);
    return g;
  }
}

/** How tall a thing the shade picture can hold, in metres */
export const TALL = 40;

/** Sun, blue light from the sky, warm light from the ground, and a mirrored sky on glass. */
export function solidMaterial(materials: DataArrayTexture, shade: { map: Texture; box: Vector4 }) {
  return new ShaderMaterial({
    uniforms: { ...WEATHER, sheet: { value: materials }, shade: { value: shade.map }, plot: { value: shade.box } },
    vertexShader: `attribute vec3 tint; attribute vec2 kind; varying vec3 w, nrm, vTint; varying vec2 vUv, vKind;
      void main(){ vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; nrm = mat3(modelMatrix) * normal; vTint = tint; vUv = uv; vKind = kind; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `precision highp sampler2DArray;
      varying vec3 w, nrm, vTint; varying vec2 vUv, vKind; uniform sampler2DArray sheet; uniform sampler2D shade; uniform vec4 plot;
      ${AIR}
      // The shade picture holds, for every spot on the ground, how high the highest thing stands that keeps the sun from it.
      float sunlit(vec3 n){
        vec3 q = w + n * 0.6, g = q - SUN * max(q.y, 0.0) / SUN.y;
        vec2 u = vec2((g.x - plot.x) / plot.z + 0.5, 0.5 - (g.z - plot.y) / plot.w), px = 0.5 / plot.zw;
        if (min(u.x, u.y) < 0.0 || max(u.x, u.y) > 1.0) return 1.0;
        float s = 0.0;
        for (int i = 0; i < 6; i++) { float k = float(i); s += smoothstep(0.4, 1.2, texture2D(shade, u + px * sqrt((k + 0.5) / 6.0) * vec2(cos(k * 2.4), sin(k * 2.4))).g * ${TALL.toFixed(1)} - q.y); }
        return 1.0 - s / 6.0;
      }
      void main(){
        vec3 n = normalize(nrm), ray = w - cameraPosition, v = normalize(ray);
        vec3 c = vTint;
        if (vKind.x > -0.5) c *= texture(sheet, vec3(vUv, floor(vKind.x + 0.5))).rgb;
        vec3 bare = c;
        float sunny = max(dot(n, SUN), 0.0);
        if (sunny > 0.0) sunny = mix(sunny * sunlit(n), 0.25, murk(w.y));
        vec3 light = vec3(1.0, 0.90, 0.76) * 1.55 * sunny + mix(vec3(0.27, 0.25, 0.20), mix(vec3(0.42, 0.52, 0.68), vec3(0.58, 0.60, 0.62), uFog), n.y * 0.5 + 0.5) * 0.85;
        vec3 r = reflect(v, n);
        float edge = pow(1.0 - max(dot(-v, n), 0.0), 4.0);
        vec3 seen = r.y > 0.0 ? mix(skyColor(r), FOGGY * 0.9, uFog) : vec3(0.16, 0.15, 0.11);
        bool indoors = abs(fract(vKind.x + 1.0) - 0.3) < 0.1;
        vec3 hall = vec3(0.0);
        if (indoors) {
          // Under the hangar's roof: the sky lights it through the gate, less and less towards the back, and lamps hang in rows under the girders.
          vec3 p = w - vec3(${HALL[0].toFixed(1)}, 0.0, ${HALL[1].toFixed(1)}), to = vec3(-1.0, 4.5, clamp(p.z, -17.0, 17.0)) - p; float r2 = dot(to, to);
          light = vec3(0.60, 0.68, 0.80) * (0.22 + 0.78 * max(dot(n, to) / sqrt(r2), 0.0)) * 480.0 / (r2 + 300.0);
          vec2 row = abs(fract(vec2(p.x / 13.0, p.z / 15.0 + 0.5)) - 0.5);
          float nook = smoothstep(-1.0, 5.0, min(51.6 - p.x, 29.6 - abs(p.z))) * 0.6 + 0.4;
          hall = vec3(1.0, 0.92, 0.78) * (0.21 + 0.22 * max(n.y, 0.0) * (1.25 - dot(row, row) * 2.5) + 0.09 * (1.0 - abs(n.y))) * nook * mix(1.0, 0.45, smoothstep(8.0, 15.0, p.y));
          // Little of it gets under the two jets
          if (p.y < 0.08) { vec2 a = (p.xz - vec2(18.0, -10.5)) / vec2(5.5, 2.2), b = (p.xz - vec2(24.0, 10.0)) / vec2(5.5, 2.2); float under = 1.0 - 0.62 * max(exp(-dot(a, a)), exp(-dot(b, b))); light *= under; hall *= under; }
          seen = vec3(0.16, 0.17, 0.18); sunny = 0.0;
          if (bare.r > 1.5) { hall = vec3(1.0); light = vec3(0.0); }
        }
        c = c * light + seen * vKind.y * (0.12 + 0.75 * edge) + vec3(1.0, 0.9, 0.75) * vKind.y * (indoors ? 0.0 : 3.0 * (1.0 - uFog)) * pow(max(dot(r, SUN), 0.0), 120.0);
        vec3 lamp = indoors ? veil(bare * hall, ray, cameraPosition.y) : vec3(0.0);
        if (uNight > 0.0 && (abs(vKind.x - ${M.OFFICE.toFixed(1)}) < 0.5 || abs(vKind.x - ${M.CAB.toFixed(1)}) < 0.5)) {
          // Someone is still at work behind some of the windows; the tower's cab keeps only a dim green light.
          vec3 wall = texture(sheet, vec3(vUv, floor(vKind.x + 0.5))).rgb; float pane = smoothstep(0.16, 0.05, wall.r) * step(abs(n.y), 0.5), cab = step(abs(vKind.x - ${M.CAB.toFixed(1)}), 0.5);
          vec2 room = floor(vec2(vUv.x * 3.0, vUv.y * 2.0)); float on = step(0.58, fract(sin(dot(room + floor(w.xz / 40.0), vec2(127.1, 311.7))) * 4375.85));
          lamp = veil(mix(vec3(0.30, 0.205, 0.105) * on * (0.6 + 0.4 * fract(room.x * 0.37)), vec3(0.035, 0.06, 0.05), cab) * pane, ray, cameraPosition.y);
        }
        if (uNight > 0.0 && !indoors) {
          // The floodlights of the apron also fall on the walls that face them.
          vec3 to = vec3(352.0, 25.0, clamp(floor(w.z / 110.0 + 0.5), -3.0, 3.0) * 110.0) - w; float r2 = dot(to, to);
          lamp += veil(bare * vec3(0.95, 0.74, 0.46) * 1500.0 / (r2 + 2200.0) * exp(-r2 / 32000.0) * max(dot(n, to), 0.0) / sqrt(r2 + 1.0), ray, cameraPosition.y);
        }
        // The lamp in a shelter's mouth shines on the vault round it, less and less towards the back.
        if (uNight > 0.0 && abs(w.z - 635.0) < 210.0 && w.y < 8.2) {
          float side = sign(w.x - 259.0), deep = abs(w.x - 259.0), z = (fract((w.z - 440.0) / 130.0 + 0.5) - 0.5) * 130.0;
          if (deep > 37.9 && deep < 72.0 && abs(z) < 10.4) { vec3 to = vec3(0.0, 7.1, 0.0) - vec3(deep - 38.5, w.y, z); float r2 = dot(to, to); to.x *= side; lamp += veil(bare * vec3(0.95, 0.88, 0.72) * 42.0 / (r2 + 14.0) * (0.35 + 0.65 * abs(dot(n, to)) / sqrt(r2 + 0.1)), ray, cameraPosition.y); }
        }
        // The glass of the floodlights and of the lamps in the shelters, known by its gloss
        if (uNight > 0.0 && vKind.y > 0.625 && vKind.y < 0.635) lamp = vec3(2.2, 1.9, 1.4);
        gl_FragColor = vec4(air(c, ray, cameraPosition.y) + lamp, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
