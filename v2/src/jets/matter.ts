import * as THREE from 'three';
import { clamp, rng } from '../util';

/**
 * How the things inside a cockpit take the light. A small grid of cells holds how much of the sky each spot can see and from which side,
 * so the foot well is dark, the top of the panel bright and the consoles in between, without baked pictures. Paint gets its grain, dust and worn edges here too.
 */
export class Matter {
  private u = { uOpen: { value: null as THREE.Data3DTexture | null }, uLo: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector3(1, 1, 1) }, uBack: { value: new THREE.Matrix4() }, uGlow: { value: new THREE.Vector3() }, uGrain: { value: grain() }, uCloth: { value: cloth() }, /* the cockpit's own lamps after dark: colour times strength of the lamps that shine on things, and of the lettering lit from behind */ uFlood: { value: new THREE.Vector3() }, uBack2: { value: new THREE.Vector3() } };
  /** Lights the cockpit's own lamps: `k` from 0 to 1. Colours by memory: red in the F-14, a green that night goggles bear in the two newer ones. */
  lamps(k: number, red: boolean) { this.u.uFlood.value.set(red ? 1 : .55, red ? .24 : .80, red ? .15 : .66).multiplyScalar(k); this.u.uBack2.value.set(red ? 1 : .30, red ? .20 : 1, red ? .09 : .48).multiplyScalar(k); /* what the lit screens throw on the pilot: green in the F-14, cold white in the others */ this.u.uGlow.value.set(red ? .20 : .62, red ? 1 : .86, red ? .42 : 1).multiplyScalar(k * (red ? .6 : 1)); }
  constructor(private root: THREE.Object3D) {}
  /** Gives a material this light. `wear`: how far the paint is rubbed off the edges; `rough`: grain of the paint. */
  coat<T extends THREE.MeshStandardMaterial>(m: T, wear = 0, rough = .5, fine = 18, ink = 0, fold = 0): T {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u, { uWear: { value: wear }, uRough: { value: rough }, uFine: { value: fine }, uInk: { value: ink }, uFold: { value: fold } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoom, vOwn, vOwnN; uniform mat4 uBack;').replace('#include <project_vertex>', `#include <project_vertex>
        vRoom = (uBack * mvPosition).xyz; vOwn = position; vOwnN = normal;
        #ifdef USE_INSTANCING
          vOwn = (instanceMatrix * vec4(position, 1.)).xyz;
        #endif`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vRoom, vOwn, vOwnN; uniform mat4 uBack; uniform highp sampler3D uOpen; uniform sampler2D uGrain; uniform vec3 uLo, uSize; uniform float uWear, uRough, uFine, uInk, uFold; uniform sampler2D uCloth; uniform mat3 normalMatrix; uniform vec3 uFlood, uBack2, uGlow; float gWorn = 0.; vec3 gSpot = vec3(.5);
        vec3 spots(vec3 p, vec3 n) { vec3 w = pow(abs(n), vec3(4.)); w /= w.x + w.y + w.z + 1e-4; return texture2D(uGrain, p.zy).rgb * w.x + texture2D(uGrain, p.xz).rgb * w.y + texture2D(uGrain, p.xy).rgb * w.z; }
        float seen(vec4 o, vec3 d) { return clamp(o.a + dot((o.rgb - .5) * 2., d), 0., 1.); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 k = normalize(vOwnN + 1e-5); gSpot = spots(vOwn * uFine, k); vec3 big = spots(vOwn * 2.3, k);
          float bend = length(fwidth(normalize(vNormal))) / max(length(fwidth(vOwn)), 1e-5), close = smoothstep(.0045, .0012, length(fwidth(vOwn)));
          gWorn = uWear * smoothstep(260., 620., bend) * (1. - smoothstep(640., 740., bend)) /* threads and wires are not painted */ * smoothstep(.50, .66, big.g * .6 + gSpot.b * .55) * close;
          float dust = smoothstep(.45, .8, big.g) * max(k.y, 0.);
          diffuseColor.rgb *= 1. + (gSpot.r - .5) * .30 * uRough + (big.g - .5) * .16 * uRough; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.30, .28, .25), dust * .035 * uRough);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .43, .43), gWorn); }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (gSpot.g - .5) * .13 * uRough - gWorn * .25, .03, 1.);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition); float h = gSpot.r, hx = dFdx(h), hy = dFdy(h);
          if (uFold > 0.) { /* creases of cloth: their slopes lie in a picture of their own, so they stay soft however near they are */ vec3 k = normalize(vOwnN + 1e-5), w = pow(abs(k), vec3(4.)); w /= w.x + w.y + w.z; vec3 p = vOwn * 3.4, a = texture2D(uCloth, p.zy).rgb, b = texture2D(uCloth, p.xz + .31).rgb, c = texture2D(uCloth, p.xy + .67).rgb; float deep = a.b * w.x + b.b * w.y + c.b * w.z; a = a * 2. - 1.; b = b * 2. - 1.; c = c * 2. - 1.; diffuseColor.rgb *= 1. + (deep - .45) * .35 * uFold;
            vec3 g = vec3(0., a.y, a.x) * w.x + vec3(b.x, 0., b.y) * w.y + vec3(c.xy, 0.) * w.z; normal = normalize(normal - uFold * (normalMatrix * (g - k * dot(g, k)))); }
          float near = smoothstep(.0012, .0003, length(fwidth(vOwn))); vec3 r1 = cross(py, normal), r2 = cross(normal, px); float q = dot(px, r1); normal = normalize(abs(q) * normal + sign(q) * (.0018 / uFine) * uRough * near * (hx * r1 + hy * r2)); }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #ifdef USE_MAP
          if (uInk * uBack2.x > 0.) totalEmissiveRadiance += uBack2 * uInk * 1.7 * smoothstep(.14, .50, dot(texture2D(map, vMapUv).rgb, vec3(.3, .6, .1)));
        #endif`)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        { vec3 nr = normalize(mat3(uBack) * normal), rr = normalize(mat3(uBack) * reflect(-normalize(vViewPosition), normal));
          vec4 o = texture(uOpen, clamp((vRoom + nr * .05 - uLo) / uSize, .012, .988)); float a = seen(o, nr), b = seen(o, rr);
          vec3 sky = reflectedLight.indirectDiffuse; /* white balance: the eye takes the blue out of the shade */ reflectedLight.indirectDiffuse = mix(sky, vec3(dot(sky / max(diffuseColor.rgb, .002), vec3(.25, .6, .15))) * diffuseColor.rgb, .6) * vec3(1.10, 1., .90) * (1.1 + 3.9 * a); /* the eye gets used to the shade, and light comes back from the pilot and the sunny side */ reflectedLight.indirectSpecular *= .05 + 1.05 * b * b;
          if (uFlood.x > 0.) { /* a strip under the glareshield and one along each rail */ vec3 q = vec3(clamp(vRoom.x, -.38, .38), -.225, -.60) - vRoom, r1 = vec3(-.40, -.10, clamp(vRoom.z, -.5, .2)) - vRoom, r2 = vec3(.40, -.10, clamp(vRoom.z, -.5, .2)) - vRoom;
            #define STRIP(v) (max(0., .18 + .82 * dot(nr, normalize(v))) / (.035 + dot(v, v)))
            reflectedLight.indirectDiffuse += diffuseColor.rgb * uFlood * (.055 * STRIP(q) + .085 * (STRIP(r1) + STRIP(r2))); /* the screens, a bright sheet that looks at the pilot */ vec3 e = vec3(clamp(vRoom.x, -.16, .16), clamp(vRoom.y, -.48, -.30), -.70) - vRoom; float l = dot(e, e); e /= sqrt(l); reflectedLight.indirectDiffuse += diffuseColor.rgb * uGlow * .24 * (.12 + .88 * max(0., dot(nr, e))) * max(0., -e.z) * smoothstep(.02, .10, l) / (.16 + l); } }`);
    };
    m.customProgramCacheKey = () => 'matter'; return m;
  }
  /** Keeps the way from the eye's space back into the cockpit's; worked out in the computer's fine numbers, or it would tremble far from the field. */
  private stamp = -1; private inv = new THREE.Matrix4();
  follow(o: THREE.Object3D) { o.onBeforeRender = (g, _s, c) => { if (this.stamp === g.info.render.frame) return; this.stamp = g.info.render.frame; this.u.uBack.value.multiplyMatrices(this.inv.copy(this.root.matrixWorld).invert(), c.matrixWorld); }; }
  /** Fills the grid from the pieces that stand still. */
  measure(pieces: THREE.BufferGeometry[], lo: THREE.Vector3, hi: THREE.Vector3, c = .05) {
    const X = Math.ceil((hi.x - lo.x) / c), Y = Math.ceil((hi.y - lo.y) / c), Z = Math.ceil((hi.z - lo.z) / c), full = new Uint8Array(X * Y * Z), at = (x: number, y: number, z: number) => x + X * (y + Y * z);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(); for (const g of pieces) { const p = g.attributes.position; for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); d.fromBufferAttribute(p, i + 2).sub(a); const n = Math.ceil(Math.max(b.length(), d.length()) / (c * .55)); for (let j = 0; j <= n; j++) for (let k = 0; k <= n - j; k++) { const s = j / n, t = k / n, x = Math.floor((a.x + b.x * s + d.x * t - lo.x) / c), y = Math.floor((a.y + b.y * s + d.y * t - lo.y) / c), z = Math.floor((a.z + b.z * s + d.z * t - lo.z) / c); if (x >= 0 && y >= 0 && z >= 0 && x < X && y < Y && z < Z) full[at(x, y, z)] = 1; } } }
    const N = 40, rays: [number, number, number][] = Array.from({ length: N }, (_, i) => { const y = 1 - (i + .5) / N * 2, r = Math.sqrt(1 - y * y), f = i * 2.399963; return [Math.cos(f) * r, y, Math.sin(f) * r]; }), v = new Float32Array(X * Y * Z * 4);
    for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) { const q = at(x, y, z); if (full[q]) { v[q * 4 + 3] = -1; continue; } let s = 0, sx = 0, sy = 0, sz = 0; for (const [rx, ry, rz] of rays) { let px = x + .5 + rx * .6, py = y + .5 + ry * .6, pz = z + .5 + rz * .6, hit = 0; for (;;) { const ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz); if (ix < 0 || iy < 0 || iz < 0 || ix >= X || iy >= Y || iz >= Z) break; if (full[at(ix, iy, iz)]) { hit = 1; break; } px += rx * .8; py += ry * .8; pz += rz * .8; } if (!hit) { s++; sx += rx; sy += ry; sz += rz; } } v[q * 4] = sx / N; v[q * 4 + 1] = sy / N; v[q * 4 + 2] = sz / N; v[q * 4 + 3] = s / N; }
    // filled cells take what their free neighbours see
    for (let pass = 0; pass < 2; pass++) { const w = v.slice(); for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) { const q = at(x, y, z) * 4; if (w[q + 3] >= 0) continue; let n = 0; const m = [0, 0, 0, 0]; for (const [i, j, k] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const e = x + i, f = y + j, h = z + k; if (e < 0 || f < 0 || h < 0 || e >= X || f >= Y || h >= Z) continue; const r = at(e, f, h) * 4; if (w[r + 3] < 0) continue; n++; for (let t = 0; t < 4; t++) m[t] += w[r + t]; } if (n) for (let t = 0; t < 4; t++) v[q + t] = m[t] / n; } }
    const out = new Uint8Array(X * Y * Z * 4); for (let q = 0; q < X * Y * Z; q++) { const k = q * 4; for (let t = 0; t < 3; t++) out[k + t] = clamp(v[k + t] + .5) * 255; out[k + 3] = clamp(v[k + 3]) * 255; }
    const t = new THREE.Data3DTexture(out, X, Y, Z); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; this.u.uOpen.value = t; this.u.uLo.value.copy(lo); this.u.uSize.value.set(X * c, Y * c, Z * c);
  }
}
let one: THREE.Texture | null = null;
/** Tiles of spots: red the grain of sprayed paint, green soft stains, blue scratches. */
let fabric: THREE.DataTexture | null = null;
/** How cloth that is sat in lies in creases, as slopes: sharp folds that lean, branch and run out, and soft dents between them. */
function cloth() {
  if (fabric) return fabric; const S = 256, r = rng(23), field = (n: number, m = n) => { const g = Float32Array.from({ length: n * m }, () => r()), q = (t: number) => t * t * (3 - 2 * t); return (x: number, y: number) => { const a = ((x / S) % 1 + 1) % 1 * n, b = ((y / S) % 1 + 1) % 1 * m, i = Math.floor(a) % n, j = Math.floor(b) % m, u = q(a % 1), v = q(b % 1), G = (c: number, e: number) => g[(c % n) + (e % m) * n]; return (G(i, j) * (1 - u) + G(i + 1, j) * u) * (1 - v) + (G(i, j + 1) * (1 - u) + G(i + 1, j + 1) * u) * v; }; };
  const wx = field(4), wy = field(4), a = field(3, 7), b = field(8, 4), m = field(5), soft = field(6), h = new Float32Array(S * S), ridge = (n: number, p: number) => (1 - Math.min(1, Math.abs(n * 2 - 1) * 4.5)) ** p;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x + 46 * (wx(x, y) - .5), v = y + 46 * (wy(x, y) - .5), k = m(x, y); h[x + y * S] = ridge(a(u, v), 1.5) * clamp(k * 1.8 - .3) + .8 * ridge(b(v, u), 1.5) * clamp(1.4 - k * 1.8) + .7 * soft(x, y); }
  const d = new Uint8Array(S * S * 4), at = (x: number, y: number) => h[((x + S) % S) + ((y + S) % S) * S]; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let gx = 0, gy = 0; for (let q = -1; q <= 1; q++) { const w = q ? .25 : .5; gx += w * (at(x + 2, y + q) - at(x - 2, y + q)); gy += w * (at(x + q, y + 2) - at(x + q, y - 2)); } const o = (x + y * S) * 4; d[o] = 127.5 + 127.5 * clamp(gx * 4.5, -1, 1); d[o + 1] = 127.5 + 127.5 * clamp(gy * 4.5, -1, 1); d[o + 2] = 255 * clamp(h[x + y * S] / 1.4); d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return fabric = t;
}
function grain() {
  if (one) return one; const S = 256, r = rng(7), d = new Uint8Array(S * S * 4); const field = (n: number) => { const g = Float32Array.from({ length: n * n }, () => r()); return (x: number, y: number) => { const a = x / S * n, b = y / S * n, i = Math.floor(a), j = Math.floor(b), s = (q: number) => q * q * (3 - 2 * q), u = s(a - i), v = s(b - j), G = (p: number, q: number) => g[(p % n) + (q % n) * n]; return (G(i, j) * (1 - u) + G(i + 1, j) * u) * (1 - v) + (G(i, j + 1) * (1 - u) + G(i + 1, j + 1) * u) * v; }; };
  const f = [field(96), field(48), field(4), field(9), field(20)], sc = new Float32Array(S * S); for (let i = 0; i < 70; i++) { let x = r() * S, y = r() * S; const a = r() * 6.28, l = 12 + r() * 60, k = .3 + r() * .7; for (let j = 0; j < l; j++) { x += Math.cos(a); y += Math.sin(a); sc[(Math.floor(x + S * 4) % S) + (Math.floor(y + S * 4) % S) * S] = k; } }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const q = (x + y * S) * 4; d[q] = 255 * (f[0](x, y) * .6 + f[1](x, y) * .4); d[q + 1] = 255 * (f[2](x, y) * .5 + f[3](x, y) * .3 + f[4](x, y) * .2); d[q + 2] = 255 * clamp(f[3](x, y) * .5 + f[1](x, y) * .5 + sc[x + y * S] * .35); d[q + 3] = 255; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return one = t;
}
