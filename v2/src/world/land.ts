import * as THREE from 'three';
import { bin, clamp, rng, tex, PHONE } from '../util';
import { overcast } from './clouds';
import { inAir } from './sky';
import { hull, shade, SX, SZ } from './kit';

/** The real land round Karshi-Khanabad. World axes: x east, y up, z south, metres; 0 is the middle of the field, 397 m above the sea. */
export const FIELD_MSL = 397;
const NM = 1025, RM = 25600, RF = 110000;
export class Land {
  group = new THREE.Group(); private hm!: Float32Array; private hf!: Float32Array; private mesh!: THREE.InstancedMesh | THREE.Mesh; private rings: THREE.Mesh[] = []; private cells = PHONE ? 64 : 96; private unit = 12.5;
  private u = { tM: { value: null as THREE.Texture | null }, tF: { value: null as THREE.Texture | null } };
  private grid(a: Float32Array, R: number, x: number, z: number) {
    const s = (NM - 1) / (2 * R), u = clamp((x + R) * s, 0, NM - 1.001), v = clamp((z + R) * s, 0, NM - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * NM + i;
    return (a[k] * (1 - f) + a[k + 1] * f) * (1 - g) + (a[k + NM] * (1 - f) + a[k + NM + 1] * f) * g;
  }
  height(x: number, z: number) { const d = Math.max(Math.abs(x), Math.abs(z)), k = clamp((d - 23500) / 1900); return k >= 1 ? this.grid(this.hf, RF, x, z) : k <= 0 ? this.grid(this.hm, RM, x, z) : this.grid(this.hm, RM, x, z) * (1 - k) + this.grid(this.hf, RF, x, z) * k; }
  async load() {
    const un = (b: Uint8Array) => { const n = NM * NM, a = new Float32Array(n); for (let j = 0; j < NM; j++) { let v = 0; for (let i = 0; i < NM; i++) { const k = j * NM + i; v += ((b[k] | (b[k + n] << 8)) << 16) >> 16; a[k] = (v - 8000) / 4; } } return a; };
    const [hm, hf, near, mid, far, grass, grassN, soil, way, kinds, things, more] = await Promise.all([bin('land/hm.bin', true), bin('land/hf.bin', true), tex('land/near.webp', { srgb: true }), tex('land/mid.webp', { srgb: true }), tex('land/far.webp', { srgb: true }), tex('tex/grass.webp', { srgb: true, repeat: true }), tex('tex/grass-n.webp', { repeat: true }), tex('tex/soil.webp', { srgb: true, repeat: true }), tex('land/way.webp', { srgb: true }), tex('land/kinds.webp'), bin('land/things.bin', false), bin('land/things-way.bin', false)]);
    this.hm = un(hm); this.hf = un(hf);
    const ht = (a: Float32Array) => { const t = new THREE.DataTexture(a, NM, NM, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; return t; };
    const normals = (a: Float32Array, R: number) => { // and in its fourth number the shadows of the clouds
      const o = overcast(NM, R); if (R === RF) this.dull = o; const d = new Uint8Array(NM * NM * 4), s = (NM - 1) / (4 * R); for (let j = 0; j < NM; j++) for (let i = 0; i < NM; i++) { const k = j * NM + i, gx = (a[j * NM + Math.min(NM - 1, i + 1)] - a[j * NM + Math.max(0, i - 1)]) * s, gz = (a[Math.min(NM - 1, j + 1) * NM + i] - a[Math.max(0, j - 1) * NM + i]) * s, l = 1 / Math.hypot(gx, gz, 1); d[k * 4] = 128 - gx * l * 127; d[k * 4 + 1] = l * 255; d[k * 4 + 2] = 128 - gz * l * 127; d[k * 4 + 3] = o[k]; }
      const t = new THREE.DataTexture(d, NM, NM); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
    };
    this.u.tM.value = ht(this.hm); this.u.tF.value = ht(this.hf);
    const own = { ...this.u, nM: { value: normals(this.hm, RM) }, nF: { value: normals(this.hf, RF) }, near: { value: near }, mid: { value: mid }, far: { value: far }, grass: { value: grass }, grassN: { value: grassN }, soil: { value: soil }, way: { value: way }, kinds: { value: kinds }, time: this.time };
    const mat = inAir(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 16 }), (s) => {
      Object.assign(s.uniforms, own);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        uniform highp sampler2D tM, tF; varying vec3 vW;
        float grid(highp sampler2D t, float R, vec2 p) { vec2 u = clamp((p + R) * ${(NM - 1).toFixed(1)} / (2. * R), 0., ${(NM - 1.001).toFixed(3)}); ivec2 i = ivec2(u); vec2 f = u - vec2(i); return mix(mix(texelFetch(t, i, 0).r, texelFetch(t, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(t, i + ivec2(0, 1), 0).r, texelFetch(t, i + ivec2(1, 1), 0).r, f.x), f.y); }
        float H(vec2 p) { float d = max(abs(p.x), abs(p.y)), k = clamp((d - 23500.) / 1900., 0., 1.); return k >= 1. ? grid(tF, ${RF.toFixed(1)}, p) : k <= 0. ? grid(tM, ${RM.toFixed(1)}, p) : mix(grid(tM, ${RM.toFixed(1)}, p), grid(tF, ${RF.toFixed(1)}, p), k); }`)
        .replace('#include <begin_vertex>', `vec3 transformed; { // rings of ever larger squares; towards its edge a ring takes the shape of the next one
          float unit = modelMatrix[0][0]; vec2 o = modelMatrix[3].xz, g = position.xz, e = abs(g) / ${(this.cells / 2).toFixed(1)}; float k = smoothstep(.72, .96, max(e.x, e.y)); vec2 w = o + g * unit, c = fract(w / (unit * 2.)) * 2.;
          vec2 a = w - c * unit, b = w + c * unit; float h = mix(H(w), .5 * (H(a) + H(b)), k); transformed = vec3(g.x, h / unit, g.y); vW = vec3(w.x, h, w.y); }`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; uniform sampler2D nM, nF, near, mid, far, grass, grassN, soil, way, kinds; uniform float time; vec3 gN; float gWet, gSun = 1.;
        float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        // The satellite's dots are 10 m wide, so borders of fields melt away close by. Where two sides differ, this finds them and draws the border sharp, with a strip of weeds on it.
        vec3 border(sampler2D t, vec2 uv, vec2 m, vec3 c, float k, float keep) {
          const vec3 L = vec3(.5, 1.2, .2); vec2 g = vec2(dot(textureLod(t, uv + vec2(8., 0.) * m, 0.).rgb - textureLod(t, uv - vec2(8., 0.) * m, 0.).rgb, L), dot(textureLod(t, uv + vec2(0., 8.) * m, 0.).rgb - textureLod(t, uv - vec2(0., 8.) * m, 0.).rgb, L)); float l = length(g); if (l < .02) return c;
          g *= 13. / l; vec3 a = textureLod(t, uv + g * m, 0.).rgb, b = textureLod(t, uv - g * m, 0.).rgb, d = a - b; float q = dot(d, d), f = clamp(dot(c - b, d) / max(q, 1e-5), 0., 1.), s = k * smoothstep(.02, .085, l); vec3 o = mix(b, a, smoothstep(.5 - keep, .5 + keep, f));
          o = mix(o, vec3(.085, .088, .04), (1. - smoothstep(.06, .06 + keep, abs(f - .5))) * .38 * smoothstep(.04, .1, l)); return mix(c, o, s); }
        float n21(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <map_fragment>', `{
          vec2 p = vW.xz; float D = distance(cameraPosition, vW), m = max(abs(p.x), abs(p.y)); vec2 w = vec2(0.); if (D < 3000.) w = vec2(n21(p * .11) + .5 * n21(p * .27 + 9.), n21(p * .11 + 40.) + .5 * n21(p * .27 + 30.)) - .75;
          vec2 st = vec2(p.x * .95053 - p.y * .31066, -p.x * .31066 - p.y * .95053); // along the way to the reservoir, and to its left
          float kn = 1. - smoothstep(4700., 5080., m), km = 1. - smoothstep(23500., 25300., m), kw = smoothstep(500., 2500., st.x) * (1. - smoothstep(49000., 51100., st.x)) * (1. - smoothstep(6900., 7950., abs(st.y))), cl = 1. - smoothstep(600., 3000., D), crisp = 1. - smoothstep(2500., 9000., D);
          vec2 un = (p + w * 3. * cl) / 10240. + .5, uw = vec2(st.x + w.x * 7. * cl, 8000. - st.y + w.y * 7. * cl) / vec2(51200., 16000.);
          bool sub = kn >= 1. || kw >= 1.; vec3 c = vec3(0.); if (!sub && km < 1.) c = texture2D(far, p / ${(2 * RF).toFixed(1)} + .5).rgb; if (!sub && km > 0.) c = mix(c, texture2D(mid, (p + w * 14. * cl) / ${(2 * RM).toFixed(1)} + .5).rgb, km);
          // the picture is soft close by: pull each dot away from the mean of those round it
          float sh = 1. - smoothstep(1000., 2000., D), ke = clamp(D / 5200., .05, .45);
          if (kw > 0. && kn < 1.) { vec3 q = texture2D(way, uw).rgb; if (sh > 0.) q = border(way, uw, vec2(1.) / vec2(51200., 16000.), q, sh, ke); if (crisp > 0.) q = max(q + (q - textureLod(way, uw, 1.8).rgb) * .8 * crisp * (1. - .7 * sh), q * .6); c = mix(c, q, kw); }
          if (kn > 0.) { vec3 q = texture2D(near, un).rgb; if (sh > 0.) q = border(near, un, vec2(1. / 10240.), q, sh, ke); if (crisp > 0.) q = max(q + (q - textureLod(near, un, 2.3).rgb) * .8 * crisp * (1. - .7 * sh), q * .6); c = mix(c, q, kn); }
          vec4 kind = vec4(0., 0., .5, 0.); if (kw > 0. && kn < 1.) kind = mix(kind, texture2D(kinds, vec2(uw.x, (1024.5 + clamp(uw.y, 0., 1.) * 639.) / 1664.)), kw); if (kn > 0.) kind = mix(kind, texture2D(kinds, un * vec2(.5, 1024. / 1664.)), kn);
          float wet = smoothstep(.35, .65, kind.r), town = kind.g, grown = kind.b; gWet = wet;
          { float red = max(smoothstep(1.6, 2.1, c.r / max(c.g, .004)), smoothstep(1.05, 1.22, c.r / max(c.g, .004)) * smoothstep(.74, .92, c.b / max(c.g, .004))) * kn * (1. - smoothstep(900., 1500., distance(p, vec2(-960., -230.)))); c = mix(c, vec3(.30, .255, .195) * (.5 + 1.4 * dot(c, vec3(.33))), red); }
          float green = smoothstep(-.012, .035, c.g - max(c.r, c.b * 1.25)) * (1. - wet); vec3 dn = vec3(0., 0., 1.); float det = (1. - smoothstep(250., 1500., D)) * (1. - wet);
          c = mix(c, c * vec3(1.62, 1.04, .78) + vec3(.004, .003, 0.), green * .85); c = mix(c * vec3(.90, .97, .84), c, max(green, wet)); // young wheat and steppe grass are yellower than the satellite's picture makes them
          float big = .5; if (D < 9000.) big = n21(p * .021) * .6 + n21(p * .083) * .4; c *= mix(1., .74 + .52 * big, .75 * (1. - smoothstep(1500., 9000., D)) * (1. - wet));
          vec2 o = abs(vec2(p.x * .973 - p.y * .2315, -p.x * .2315 - p.y * .973)); float base = smoothstep(1500., 1800., o.x) + smoothstep(700., 900., o.y); base = min(base, 1.); // 0 on the airfield itself
          float fp = max(fwidth(p.x), fwidth(p.y)), fields = (1. - smoothstep(.1, .5, town)) * (1. - wet) * base;
          if (D < 5000. && fields > .01) { // drilled rows, wheel marks, uneven growth; the rows follow the fields' usual directions
            vec2 r = step(.5, n21(p * .0017 + 3.)) > .5 ? vec2(p.x * .973 - p.y * .23, p.x * .23 + p.y * .973) : vec2(p.x * .23 + p.y * .973, p.x * .973 - p.y * .23); float a = 1. - smoothstep(2500., 5000., D);
            float streak = n21(vec2(r.x * .012, r.y * .16)) * .6 + n21(vec2(r.x * .03, r.y * .55) + 7.) * .4 * (1. - smoothstep(.3, .9, fp)) + .2 * smoothstep(.3, .9, fp); streak = mix(streak, .5, smoothstep(1.4, 3.5, fp)); c *= mix(1., .80 + .42 * streak, fields * a);
            float q = abs(mod(r.y + 3. * n21(r * .004), 24.) - 12.), tram = (1. - smoothstep(.3, .3 + max(fp, .15), abs(q - .95))) * min(1., .5 / max(fp, .1)); c = mix(c, vec3(.19, .15, .095), tram * .55 * fields * a * smoothstep(.45, .8, grown));
            float row = sin(r.y * 6.2831853 / .8); c *= 1. + .16 * row * fields * (1. - smoothstep(.08, .32, fp)) * (1. - .5 * grown); }
          if (town > .05 && D < 6000.) { // yards behind walls of clay, beds, sheds, lanes of earth
            vec2 g = vec2(p.x * .973 + p.y * -.23, p.x * .23 + p.y * .973), size = vec2(21., 34.); float block = floor(g.y / 73.); g.y = mod(g.y, 73.); float road = 1. - smoothstep(2.6, 2.6 + max(.5, fp), abs(g.y - 36.5 - 33.9) ); vec2 f = vec2(mod(g.x + h21(vec2(block, 1.)) * 21., 21.), mod(g.y, 34.)); vec2 id = vec2(floor((g.x + h21(vec2(block, 1.)) * 21.) / 21.), block * 2. + floor(g.y / 34.)); float h = h21(id + .5), t_ = town * (1. - smoothstep(3500., 6000., D)); vec2 e = min(f, size - f);
            vec3 y = mix(vec3(.235, .19, .135), vec3(.33, .285, .22), h21(id + 7.)) * (.75 + .5 * big); float bed = step(.3, h) * step(f.y, 8. + h * 20.); vec3 green_ = mix(vec3(.05, .075, .022), vec3(.10, .12, .04), n21(p * .6)) * (1. + .35 * sin(f.x * 4.2) * (1. - smoothstep(.1, .5, fp))); y = mix(y, green_, bed * .8);
            float wall = (1. - smoothstep(.16, .16 + max(fp, .08), min(e.x, e.y))) * min(1., .4 / max(fp, .1)); y = mix(y, vec3(.40, .335, .25), wall); y = mix(y, vec3(.27, .235, .19) * (.8 + .4 * n21(p * .5)), road);
            c = mix(c, mix(c, y, .55), smoothstep(.15, .6, t_)); }
          if (base < 1. && fp < 3.) { // the field's own grass: clumps, dry stalks, bare spots
            float a = (1. - base) * (1. - smoothstep(1., 3., fp)), c1 = n21(p * .42), c2 = mix(.5, n21(p * 1.7 + 3.), 1. - smoothstep(.15, .5, fp)), dry = smoothstep(.55, .85, n21(p * .09 + 11.) * .6 + c1 * .4); c *= mix(1., .62 + .46 * c1 + .34 * c2, a * (.35 + .65 * green)); c = mix(c, vec3(.20, .165, .075) * (.7 + .6 * c2), dry * .5 * a * green); }
          if (det > 0.) { vec2 q = p / 2.6; vec3 a = mix(texture2D(soil, q).rgb / vec3(.265, .182, .105), texture2D(grass, q * .8).rgb / vec3(.105, .135, .036), green), b = mix(texture2D(soil, q * .137).rgb / vec3(.265, .182, .105), texture2D(grass, q * .11).rgb / vec3(.105, .135, .036), green);
            float l = dot(a, vec3(.33)), l2 = dot(b, vec3(.33)); c *= mix(vec3(1.), mix(vec3(l), a, .5) * mix(1., l2, .6), det * .85); dn = texture2D(grassN, mix(q, q * .8, green)).xyz * 2. - 1.; dn.xy *= det * .8; }
          if (wet > 0.) { c = mix(c, c * .45, wet); float far_ = smoothstep(300., 6000., D); vec2 v = vec2(0.); // wind waves, and beyond them the slow swell of gusts
            v += (vec2(n21(p * .9 + time * .8), n21(p * .9 + 31. - time * .7)) - .5) * .22 * (1. - smoothstep(.2, .55, fp)); v += (vec2(n21(p * .17 + time * .3), n21(p * .17 + 17. - time * .25)) - .5) * .16 * (1. - smoothstep(1., 2.6, fp)); v += (vec2(n21(p * .008 + time * .01), n21(p * .008 + 5.)) - .5) * .028; dn.xy = mix(dn.xy, v, wet); }
          c *= 1. - .2 * uDay.y * (1. - wet); diffuseColor.rgb = c; vec3 n = vec3(0.); if (km < 1.) { vec4 q = texture2D(nF, p / ${(2 * RF).toFixed(1)} + .5); n = q.xyz; gSun = q.a; } if (km > 0.) { vec4 q = texture2D(nM, p / ${(2 * RM).toFixed(1)} + .5); n = mix(n, q.xyz, km); gSun = mix(gSun, q.a, km); } n = vec3(n.x * 2. - 1.004, n.y, n.z * 2. - 1.004); n.xz *= 1.25 * (1. - wet); gN = normalize(vec3(n.x + dn.x, n.y, n.z + dn.y)); }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(1., mix(.16, .34, smoothstep(300., 9000., distance(cameraPosition, vW))), gWet);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.)).xyz);')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= gSun; reflectedLight.directSpecular *= gSun;');
    }, 'land');
    const geo = (hole: boolean, part: number) => { const n = this.cells, h = n / 2, P: number[] = [], I: number[] = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) P.push(i - h, 0, j - h); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = h / 2; if (hole && i >= h - q + 1 && i < h + q - 1 && j >= h - q + 1 && j < h + q - 1) continue; if ((i < h ? 0 : 1) + (j < h ? 0 : 2) !== part) continue; const a = j * (n + 1) + i, b = a + n + 1; if ((i + j) & 1) I.push(a, b, a + 1, a + 1, b, b + 1); else I.push(a, b, b + 1, a, b + 1, a + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g; };
    const full = [0, 1, 2, 3].map((p) => geo(false, p)), ring = [0, 1, 2, 3].map((p) => geo(true, p)); // in quarters, so that what is behind the eye is not drawn
    for (let k = 0; k < (PHONE ? 9 : 8); k++) for (let p = 0; p < 4; p++) { const m = new THREE.Mesh((k ? ring : full)[p], mat); m.frustumCulled = false; this.boxes.push(new THREE.Box3()); m.receiveShadow = k < 3; m.matrixAutoUpdate = false; m.renderOrder = -2; this.rings.push(m); this.group.add(m); }
    await this.stand([things, more]);
    return this;
  }
  private boxes: THREE.Box3[] = []; private was: number[] = []; private seen = new THREE.Frustum(); private vp = new THREE.Matrix4();
  private time = { value: 0 }; private plots: { at: THREE.Vector3; m: THREE.Object3D; far: number }[] = [];
  update(eye: THREE.Vector3, cam?: THREE.Camera) {
    this.time.value = performance.now() / 1000 % 3600; for (const c of this.plots) c.m.visible = c.at.distanceTo(eye) < c.far;
    // high up the smallest squares are not needed
    const lift = clamp(Math.floor(Math.log2(Math.max(1, eye.y / 900))), 0, 4);
    if (cam) this.seen.setFromProjectionMatrix(this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    this.rings.forEach((m, i) => {
      const k = i >> 2, p = i & 3, u = this.unit * 2 ** (k + lift), s = u * 2, x = Math.round(eye.x / s) * s, z = Math.round(eye.z / s) * s, key = x + z * 1e-7 + u * 1e7;
      if (this.was[i] !== key) {
        this.was[i] = key; m.matrix.set(u, 0, 0, x, 0, u, 0, 0, 0, 0, u, z, 0, 0, 0, 1); m.matrixWorldNeedsUpdate = true;
        // how high the ground of this quarter goes: a few places are asked, with room to spare between them
        const l = this.cells / 2 * u, x0 = p & 1 ? x : x - l, z0 = p & 2 ? z : z - l; let a = 1e9, b = -1e9; for (let q = 0; q < 36; q++) { const h = this.height(x0 + (q % 6) * l / 5, z0 + Math.floor(q / 6) * l / 5); a = Math.min(a, h); b = Math.max(b, h); }
        const room = Math.min(900, 6 + l * .05 + (b - a) * .5); this.boxes[i].min.set(x0, a - room, z0); this.boxes[i].max.set(x0 + l, b + room, z0 + l);
      }
      m.visible = !cam || this.seen.intersectsBox(this.boxes[i]);
    });
  }
  private dull!: Uint8Array;
  /** 1 in the sun, less under a cloud. */
  private sunAt(x: number, z: number) { const k = (NM - 1) / (2 * RF); return this.dull[Math.round(clamp((z + RF) * k, 0, NM - 1)) * NM + Math.round(clamp((x + RF) * k, 0, NM - 1))] / 255; }
  /** Houses and trees, found on the satellite picture. */
  private async stand(all: Uint8Array[]) {
    const r = rng(5), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), C = new THREE.Color(), SIDE = 2500;
    // everything is kept in squares of 2.5 km, so that what lies behind the eye or far away is not drawn
    interface Plot { h: { m: THREE.Matrix4; c: number[] }[]; t: { m: THREE.Matrix4; c: number[] }[]; P: number[]; I: number[] } const plots = new Map<string, Plot>(), plot = (x: number, z: number) => { const k = Math.floor(x / SIDE) + ',' + Math.floor(z / SIDE); let p = plots.get(k); if (!p) plots.set(k, p = { h: [], t: [], P: [], I: [] }); return p; };
    const cast = (p: Plot, pts: [number, number][]) => { const h = hull(pts), i = p.P.length / 3; for (const [x, z] of h) p.P.push(x, this.height(x, z) + .1, z); for (let k = 1; k + 1 < h.length; k++) p.I.push(i, i + k + 1, i + k); };
    const g = new THREE.BufferGeometry(), P: number[] = [], U: number[] = [], K: number[] = [], f = (a: number[][], uv: number[][], k: number) => { for (const i of [0, 1, 2, 0, 2, 3]) { const p = a[i % a.length]; P.push(...p); U.push(...uv[i % a.length]); K.push(k, k, k); } };
    const c = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]; for (let i = 0; i < 4; i++) { const [a, d] = c[i], [e, h] = c[(i + 1) % 4]; f([[e, -.4, h], [a, -.4, d], [a, 1, d], [e, 1, h]], [[1, 0], [0, 0], [0, 1], [1, 1]], .86); }
    f([[-.56, .96, .56], [.56, .96, .56], [.56, 1.42, 0], [-.56, 1.42, 0]], [[0, 2], [1, 2], [1, 3], [0, 3]], 1); f([[.56, .96, -.56], [-.56, .96, -.56], [-.56, 1.42, 0], [.56, 1.42, 0]], [[0, 2], [1, 2], [1, 3], [0, 3]], 1);
    for (const s of [-1, 1]) { const t = [[s * .5, 1, s * .5], [s * .5, 1, -s * .5], [s * .5, 1.38, 0]]; for (const p of t) { P.push(...p); U.push(.5, .99); K.push(.86, .86, .86); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('shade', new THREE.Float32BufferAttribute(K, 3)); g.computeVertexNormals();
    const hmat = (inAir(new THREE.MeshStandardMaterial({ roughness: .85 }), (s) => {
      s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvH = uv; vS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz), instanceMatrix[1].x * 100. * uDay.x); // the third: how much sun a cloud takes').replace('#include <common>', '#include <common>\nuniform vec4 uDay; varying vec2 vH; varying vec3 vS;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vH; varying vec3 vS;').replace('#include <color_fragment>', `#include <color_fragment>
        if (vH.y < 1.5) { float w = vS.x; diffuseColor.rgb = mix(vec3(.60, .55, .46), diffuseColor.rgb, .25); vec2 p = vec2(vH.x * 4., vH.y); float win = step(abs(fract(p.x) - .5), .17) * step(abs(p.y - .62), .17); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03, .04, .05), win); diffuseColor.rgb *= .8 + .2 * smoothstep(.0, .3, vH.y); } else diffuseColor.rgb *= .92 + .08 * sin(vH.x * 60.); diffuseColor.rgb *= 1. - .6 * vS.z; diffuseColor.rgb *= 1. - .35 * uDay.y;`);
    }, 'house'));
    const roofs = [[.62, .60, .57], [.55, .53, .50], [.44, .14, .10], [.20, .30, .42], [.16, .32, .22], [.50, .47, .43]];
    for (const b of all) { const v = new DataView(b.buffer, b.byteOffset), nh = v.getInt16(0, true), nt = v.getInt16(2, true), at = (i: number) => [v.getInt16(4 + i * 4, true), -v.getInt16(6 + i * 4, true)];
      for (let i = 0; i < nh; i++) { const [x, z] = at(i), l = 8 + r() * 8, yaw = .23 + (r() < .5 ? 0 : Math.PI / 2) + (r() - .5) * .16, h = 2.9 + r() * 1.3, w = 6.5 + r() * 2.5, p = plot(x, z), y = this.height(x, z); q.setFromAxisAngle(Y, yaw); M.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(l, h, w)); const red = b[4 + (nh + nt) * 4 + i * 2] / 255, k = roofs[red > .75 && r() < .5 ? 0 : Math.floor(r() * 6)], f = .8 + r() * .4; p.h.push({ m: M.clone(), c: k.map((a) => a * f) });
        const s: [number, number][] = [], ca = Math.cos(yaw), sa = Math.sin(yaw); for (const [a, d, e] of [[-.5, -.5, 0], [.5, -.5, 0], [.5, .5, 0], [-.5, .5, 0], [-.56, -.56, .96], [.56, -.56, .96], [.56, .56, .96], [-.56, .56, .96], [-.56, 0, 1.42], [.56, 0, 1.42]]) s.push([x + a * l * ca + d * w * sa + SX * e * h, z - a * l * sa + d * w * ca + SZ * e * h]); cast(p, s); }
      for (let i = 0; i < nt; i++) { const [x, z] = at(nh + i), t = Math.floor((((x * .137) % 1) + 1) % 1 * 4), h = (t === 0 ? 12 : 6) + r() * 5, w = t === 0 ? h * .32 : h * .95, p = plot(x, z); q.setFromAxisAngle(Y, r() * 3); M.compose(new THREE.Vector3(x, this.height(x, z) - .2, z), q, new THREE.Vector3(w, h, w)); p.t.push({ m: M.clone(), c: [.75 + r() * .4, .8 + r() * .35, .7 + r() * .3] });
        const s: [number, number][] = [[x, z]]; for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283 + i, e = .62 + .30 * Math.sin(a * 1.7); s.push([x + Math.cos(a) * w * .36 + SX * e * h, z + Math.sin(a) * w * .36 + SZ * e * h]); } cast(p, s); } }
    const tt = await tex('tex/trees.webp', { srgb: true }); const tg = new THREE.BufferGeometry(), TP: number[] = [], TU: number[] = []; for (const a of [0, Math.PI / 2]) { const x = Math.cos(a) * .5, z = Math.sin(a) * .5; for (const [s, y] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { TP.push(s * x, y, s * z); TU.push((s + 1) / 2, 1 - y); } } tg.setAttribute('position', new THREE.Float32BufferAttribute(TP, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(TU, 2)); tg.setAttribute('normal', new THREE.Float32BufferAttribute(TP.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
    const tmat = (inAir(new THREE.MeshStandardMaterial({ map: tt, alphaTest: .45, side: THREE.DoubleSide, roughness: 1 }), (s) => { s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x = (vMapUv.x + floor(fract(instanceMatrix[3].x * .137) * 4.)) * .25;'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);'); }, 'tree'));
    const dim = shade(.58); for (const p of plots.values()) {
      const put = (g: THREE.BufferGeometry, m: THREE.Material, l: { m: THREE.Matrix4; c: number[] }[], far: number) => { if (!l.length) return; const o = new THREE.InstancedMesh(g, m, l.length); l.forEach((e, i) => { o.setMatrixAt(i, e.m); const s = this.sunAt(e.m.elements[12], e.m.elements[14]), f = g === tg ? .4 + .6 * s : 1; if (g !== tg) { e.m.elements[4] = (1 - s) * .01; o.setMatrixAt(i, e.m); } o.setColorAt(i, C.setRGB(e.c[0] * f, e.c[1] * f, e.c[2] * f)); }); o.computeBoundingSphere(); this.plots.push({ at: o.boundingSphere!.center, m: o, far }); this.group.add(o); }; put(g, hmat, p.h, PHONE ? 9000 : 12000); put(tg, tmat, p.t, PHONE ? 6000 : 9000);
      if (p.I.length) { const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(p.P, 3)); s.setIndex(p.I); s.computeBoundingSphere(); const o = new THREE.Mesh(s, dim); o.renderOrder = -.5; this.plots.push({ at: s.boundingSphere!.center, m: o, far: PHONE ? 5000 : 7000 }); this.group.add(o); } }
  }
}
