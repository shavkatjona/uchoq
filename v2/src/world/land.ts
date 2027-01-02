import { QUARTERS, quarterAt } from './quarter';
import * as THREE from 'three';
import { GROUND } from './order';
import { bin, canvas, clamp, rng, tex, PHONE } from '../util';
import { overcast } from './clouds';
import { Laid, POPLAR, card, tall, treeMat, treeShade } from './trees';
import { inAir } from './sky';
import { hull, shade, SX, SZ } from './kit';
import { Life } from './life';
import { Lamps } from './lamps';
import { Homes, WALLS } from './homes';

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
    const [hm, hf, near, mid, far, grass, grassN, soil, way, kinds, things, more, roads, rows] = await Promise.all([bin('land/hm.bin', true), bin('land/hf.bin', true), tex('land/near.webp', { srgb: true }), tex('land/mid.webp', { srgb: true }), tex('land/far.webp', { srgb: true }), tex('tex/grass.webp', { srgb: true, repeat: true }), tex('tex/grass-n.webp', { repeat: true }), tex('tex/soil.webp', { srgb: true, repeat: true }), tex('land/way.webp', { srgb: true }), tex('land/kinds.webp'), bin('land/things.bin', false), bin('land/things-way.bin', false), bin('land/roads.json', false), bin('land/rows.bin', false)]);
    this.hm = un(hm); this.hf = un(hf);
    const ht = (a: Float32Array) => { const t = new THREE.DataTexture(a, NM, NM, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; return t; };
    const normals = (a: Float32Array, R: number) => { // and in its fourth number the shadows of the clouds
      const o = overcast(NM, R); if (R === RF) this.dull = o; const d = new Uint8Array(NM * NM * 4), s = (NM - 1) / (4 * R); for (let j = 0; j < NM; j++) for (let i = 0; i < NM; i++) { const k = j * NM + i, gx = (a[j * NM + Math.min(NM - 1, i + 1)] - a[j * NM + Math.max(0, i - 1)]) * s, gz = (a[Math.min(NM - 1, j + 1) * NM + i] - a[Math.max(0, j - 1) * NM + i]) * s, l = 1 / Math.hypot(gx, gz, 1); d[k * 4] = 128 - gx * l * 127; d[k * 4 + 1] = l * 255; d[k * 4 + 2] = 128 - gz * l * 127; d[k * 4 + 3] = o[k]; }
      const t = new THREE.DataTexture(d, NM, NM); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
    };
    this.u.tM.value = ht(this.hm); this.u.tF.value = ht(this.hf);
    const own = { ...this.u, nM: { value: normals(this.hm, RM) }, nF: { value: normals(this.hf, RF) }, near: { value: near }, mid: { value: mid }, far: { value: far }, grass: { value: grass }, grassN: { value: grassN }, soil: { value: soil }, way: { value: way }, kinds: { value: kinds }, time: this.time };
    const mat = inAir(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 16, ...GROUND }), (s) => {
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
        varying vec3 vW; uniform sampler2D nM, nF, near, mid, far, grass, grassN, soil, way, kinds; uniform float time; vec3 gN; float gWet, gSun = 1., gSea = .34;
        float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        // The satellite's dots are 10 m wide, so borders of fields melt away close by. Where two sides differ, this finds them and draws the border sharp, with a strip of weeds on it.
        float n21(vec2 p); /* p: place, fp: size of a dot of the picture on the ground */
        vec3 border(sampler2D t, vec2 uv, vec2 m, vec3 c, float k, float keep, vec2 p, float fp) {
          const vec3 L = vec3(.5, 1.2, .2); vec2 g = vec2(dot(textureLod(t, uv + vec2(8., 0.) * m, 0.).rgb - textureLod(t, uv - vec2(8., 0.) * m, 0.).rgb, L), dot(textureLod(t, uv + vec2(0., 8.) * m, 0.).rgb - textureLod(t, uv - vec2(0., 8.) * m, 0.).rgb, L)); float l = length(g); if (l < .02) return c;
          g *= 13. / l; vec3 a = textureLod(t, uv + g * m, 0.).rgb, b = textureLod(t, uv - g * m, 0.).rgb, d = a - b; float q = dot(d, d), f = clamp(dot(c - b, d) / max(q, 1e-5), 0., 1.), s = k * smoothstep(.02, .085, l), crop = smoothstep(.01, .05, max(a.g - max(a.r, a.b * 1.25), b.g - max(b.r, b.b * 1.25)));
          // grass gives way to bare ground in tongues, then in clumps, then in single tufts; a sown field ends along a line
          float n = (n21(p * .13 + 50.) - .5) * .5 + (n21(p * .43 + 9.) - .5) * .62 * (1. - smoothstep(.8, 2., fp)) + (n21(p * 1.5) - .5) * .6 * (1. - smoothstep(.22, .6, fp)) + (n21(p * 5.3) - .5) * .42 * (1. - smoothstep(.06, .17, fp)); vec3 pale = a.r > b.r ? a : b; float slab = smoothstep(.62, .74, pale.b / max(pale.r, .01)) * smoothstep(.16, .24, pale.r); /* concrete in the picture: its rim keeps straight */ if (crop > 0.) { vec2 e = vec2(-g.y, g.x) * m; /* the picture's dots make steps of a slanting border: a plough goes straight, so look along it both ways */ vec3 z = textureLod(t, uv + e, 0.).rgb + textureLod(t, uv - e, 0.).rgb + textureLod(t, uv + e * 2.1, 0.).rgb + textureLod(t, uv - e * 2.1, 0.).rgb; f = mix(f, clamp(dot((c + z) * .2 - b, d) / max(q, 1e-5), 0., 1.), crop); } f = clamp(f + n * mix(1.05, mix(.10, .3, slab), max(crop, slab)), 0., 1.); keep = max(keep, mix(.16, .05, crop)); vec3 o = mix(b, a, smoothstep(.5 - keep, .5 + keep, f));
          o = mix(o, vec3(.085, .088, .04), (1. - smoothstep(.06, .06 + keep, abs(f - .5))) * mix(.14, .42, crop) * smoothstep(.04, .1, l)); return mix(c, o, s); }
        float n21(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
        // Hills outside the sharp middle: the heights are 215 m apart, so gullies and ridges between them are made up. Gives a slope in xy and the height of the crease in z.
        // Bushes and crowns seen from the air: one in each square of side s, with its shade beside it. fill: how many squares have one. x: crown, y: shade, z: its sunny side.
${QUARTERS}
        vec3 tufts(vec2 p, float s, float fill, vec2 away, float fp) { vec2 g = p / s, i = floor(g), f = g - i; i = mod(i, 311.); float a = h21(i + 3.), b = h21(i + 71.), q = h21(i + 137.); if (q > fill) return vec3(0.); float R = .09 + .18 * b * b, e = max(fp / s, .03); vec2 d = f - vec2(.34 + .32 * a, .34 + .32 * fract(a * 17.)); d += .05 * (n21(p / s * 7.) - .5); float l = length(d); return vec3(1. - smoothstep(R - e, R + e, l), 1. - smoothstep(R * 1.05 - e, R * 1.05 + e, length(d - away * R * 1.1)), clamp(.5 - dot(d, away) / R * .5, 0., 1.)) * min(1., R * 2.2 / e); }
        vec3 waveN(vec2 p) { vec2 i = floor(p), f = p - i, u = f * f * (3. - 2. * f), d = 6. * f * (1. - f); i = mod(i, 289.); float a = h21(i), b = h21(mod(i + vec2(1., 0.), 289.)), c = h21(mod(i + vec2(0., 1.), 289.)), e = h21(mod(i + 1., 289.)); return vec3((b - a + (a - b - c + e) * u.y) * d.x, (c - a + (a - b - c + e) * u.x) * d.y, a + (b - a) * u.x + (c - a) * u.y + (a - b - c + e) * u.x * u.y); }
        vec3 gully(vec2 p, vec2 down, float fp) {
          vec3 o = vec3(0.); float k = 1. / 700., amp = 1.; p = mat2(.8, .6, -.6, .8) * p; down = mat2(.8, .6, -.6, .8) * down;
          for (int j = 0; j < 4; j++) { float on = 1. - smoothstep(.25, .8, fp * k); if (on <= 0.) break; vec3 w = waveN(p * k + o.xy * .35 + float(j) * 17.3); float r = w.z * 2. - 1., sg = r < 0. ? -1. : 1.; o += vec3(-sg * w.xy * 2., 1. - abs(r) - .5) * amp * on; k *= 2.03; amp *= .62; }
          o.xy = o.xy * mat2(.8, -.6, .6, .8); return o; }
        // Far out a dot of the picture is 107 m wide. Where the land is flat and sown, each field takes one colour from the picture and gets straight edges.
        vec3 parcels(vec2 p, vec3 c) {
          float fp = max(fwidth(p.x), fwidth(p.y)), on = (1. - smoothstep(45., 190., fp)) * (1. - smoothstep(520., 760., vW.y)) * smoothstep(.9994, .9998, texture2D(nF, p / ${(2 * RF).toFixed(1)} + .5).y * 1.0039) * (1. - smoothstep(1.05, 1.5, c.b / max(c.r, .004))); if (on < .01) return c;
          float a = floor(n21(p / 9000. + 5.) * 5.) * .31; vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * p + 300. * vec2(n21(p / 3100.), n21(p / 2700. + 8.)); float row = floor(q.y / 380.), w = 190. + 620. * h21(vec2(mod(row, 97.), 3.)), x = q.x / w + h21(vec2(mod(row, 89.), 5.)) * 7.; vec2 id = vec2(floor(x), row), f = vec2(fract(x) * w, mod(q.y, 380.)); float split = h21(mod(id, 101.) + 11.), hh = 380.; if (split > .55) { hh = 190.; id.y += f.y > 190. ? .5 : 0.; f.y = mod(f.y, 190.); }
          float k = h21(mod(id * 2., 103.) + 2.), e = min(min(f.x, w - f.x), min(f.y, hh - f.y)); vec3 lod = textureLod(far, (p + (vec2(w, hh) * .5 - f) * mat2(cos(a), sin(a), -sin(a), cos(a))) / ${(2 * RF).toFixed(1)} + .5, 0.).rgb; vec3 o = mix(lod, k < .38 ? vec3(.075, .105, .045) : k < .8 ? vec3(.25, .205, .15) : vec3(.16, .15, .085), .42) * (.74 + .5 * h21(mod(id, 107.) + 31.)); o *= 1. - .3 * (1. - smoothstep(4., 7. + fp, e)) * min(1., 14. / max(fp, 1.));
          return mix(c, o, on * .85); }`)
        .replace('#include <map_fragment>', `{
          vec2 p = vW.xz; float D = distance(cameraPosition, vW), m = max(abs(p.x), abs(p.y)); vec2 w = vec2(0.); if (D < 3000.) w = vec2(n21(p * .11) + .5 * n21(p * .27 + 9.), n21(p * .11 + 40.) + .5 * n21(p * .27 + 30.)) - .75;
          vec2 st = vec2(p.x * .95053 - p.y * .31066, -p.x * .31066 - p.y * .95053); // along the way to the reservoir, and to its left
          float kn = 1. - smoothstep(4700., 5080., m), km = 1. - smoothstep(23500., 25300., m), kw = smoothstep(500., 2500., st.x) * (1. - smoothstep(49000., 51100., st.x)) * (1. - smoothstep(6900., 7950., abs(st.y))), cl = 1. - smoothstep(600., 3000., D), crisp = 1. - smoothstep(2500., 9000., D);
          vec2 un = (p + w * .9 * cl) / 10240. + .5, uw = vec2(st.x + w.x * 2.6 * cl, 8000. - st.y + w.y * 2.6 * cl) / vec2(51200., 16000.);
          bool sub = kn >= 1. || kw >= 1.; vec3 c = vec3(0.); float dim = 0.; if (!sub && km < 1.) { c = texture2D(far, p / ${(2 * RF).toFixed(1)} + .5).rgb; c = parcels(p, c); } if (!sub && km > 0.) c = mix(c, texture2D(mid, (p + w * 14. * cl) / ${(2 * RM).toFixed(1)} + .5).rgb, km);
          // the picture is soft close by: pull each dot away from the mean of those round it
          float fw = max(fwidth(p.x), fwidth(p.y)), sh = 1. - smoothstep(1000., 2000., D), ke = clamp(D / 5200., .05, .45);
          if (kw > 0. && kn < 1.) { vec3 q = texture2D(way, uw).rgb; if (sh > 0.) q = border(way, uw, vec2(1.) / vec2(51200., 16000.), q, sh, ke, p, fw); if (D < 9000.) { vec3 b = textureLod(way, uw, 3.).rgb; dim = (1. - dot(q, vec3(.4, .5, .1)) / max(dot(b, vec3(.4, .5, .1)), .01)) * kw; } if (crisp > 0.) q = max(q + (q - textureLod(way, uw, 1.8).rgb) * .8 * crisp * (1. - .7 * sh), q * .6); c = mix(c, q, kw); }
          if (kn > 0.) { vec3 q = texture2D(near, un).rgb; if (sh > 0.) q = border(near, un, vec2(1. / 10240.), q, sh, ke, p, fw); if (crisp > 0.) q = max(q + (q - textureLod(near, un, 2.3).rgb) * .8 * crisp * (1. - .7 * sh), q * .6); c = mix(c, q, kn); }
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
          if (kw * (1. - kn) > .01 && D < 7000. && wet < .5 && green < .9) { // land that nobody ploughs: paths of sheep and carts, camel thorn, and where the picture has a dark spot, a stand of bushes or young trees
            float wild = kw * (1. - kn) * (1. - wet) * (1. - smoothstep(.3, .9, green)) * (1. - smoothstep(.1, .4, town)) * (1. - smoothstep(4500., 7000., D)); vec2 away = -uSun.xz / max(length(uSun.xz), .01); float t1 = abs(n21(p * .0071 + 20.) + .12 * n21(p * .031) - .55), t2 = abs(n21(p * .0113 + 60.) + .1 * n21(p * .043) - .52);
            float path = max(1. - smoothstep(.0, .008 + fp * .010, t1), .7 * (1. - smoothstep(0., .008 + fp * .014, t2))) * min(1., 1.8 / max(fp, 1.)); c = mix(c, c * 1.25 + vec3(.05, .04, .025), path * .5 * wild);
            if (fp < 2.5) { vec3 b = tufts(p + 3. * vec2(n21(p * .09), n21(p * .09 + 7.)), 4.1, .8 * smoothstep(.42, .8, n21(p * .013 + 4.) * .6 + n21(p * .061 + 9.) * .5), away, fp) * (1. - smoothstep(1.2, 2.5, fp)) * wild; c *= 1. - .30 * b.y; c = mix(c, vec3(.135, .130, .066) * (.65 + .6 * b.z), b.x * .62); }
            float thick = smoothstep(.10, .28, dim); if (thick > .01) { float n = n21(p * .05 + 30.), on = thick * wild * (1. - smoothstep(4., 9., fp)); vec3 b = max(tufts(p, 11., .25 + .6 * n, away, fp), tufts(p.yx + 5., 8., .2 + .5 * n, away.yx, fp) * .9); c = mix(c, c * 1.22, on * .7); c *= 1. - .55 * b.y * on; c = mix(c, vec3(.062, .080, .030) * (.55 + .9 * b.z), b.x * on * .9); } }
          if (town > .05 && D < 6000.) { // yards behind walls of clay, beds, sheds, lanes of earth
            vec2 cell; vec4 k = quarter(p, cell); float co = cos(k.w), si = sin(k.w); vec2 g = vec2(k.x * co - k.y * si, k.x * si + k.y * co), size = vec2(21., 34.); float block = floor(g.y / 73.); g.y = mod(g.y, 73.); float along = g.x + setOff(block, k.w), run = mod(along, 196.), soft = max(.5, fp); float road = max(1. - smoothstep(2.6, 2.6 + soft, abs(g.y - 36.5 - 33.9)), max(smoothstep(189. - soft, 189., run), 1. - smoothstep(4.6, 4.6 + soft, k.z))), main_ = (1. - smoothstep(2.9, 2.9 + soft, k.z)) * min(1., 2.9 / soft); vec2 f = vec2(mod(run, 21.), mod(g.y, 34.)); if (g.y < 34.) f.y = 34. - f.y; /* the house stands at its lane, the beds behind it */ vec2 id = vec2(floor(along / 21.) + cell.x * 7., block * 2. + floor(g.y / 34.) + cell.y * 5.); float h = h21(id + .5), t_ = town * (1. - smoothstep(3500., 6000., D)); vec2 e = min(f, size - f);
            vec3 y = mix(vec3(.235, .19, .135), vec3(.33, .285, .22), h21(id + 7.)) * (.75 + .5 * big); float bed = step(.3, h) * step(f.y, 8. + h * 20.); vec3 green_ = mix(vec3(.05, .075, .022), vec3(.10, .12, .04), n21(p * .6)) * (1. + .35 * sin(f.x * 4.2) * (1. - smoothstep(.1, .5, fp))); y = mix(y, green_, bed * .8);
            float wall = (1. - smoothstep(.16, .16 + max(fp, .08), min(e.x, e.y))) * min(1., .4 / max(fp, .1)); y = mix(y, vec3(.40, .335, .25), wall); y = mix(y, vec3(.27, .235, .19) * (.8 + .4 * n21(p * .5)), road); y = mix(y, vec3(.125, .122, .116) * (.85 + .3 * n21(p * .23)), main_ * .85); /* the wider roads are paved */
            c = mix(c, mix(c, y, .55 + .3 * main_), smoothstep(.15, .6, t_)); }
          if (kn > 0. && fp < 4. && wet < .5) { float bare = smoothstep(.12, .19, c.r) * (1. - green) * (1. - smoothstep(.1, .35, town)); // on bare ground some grass stands: thin in the hollows, in clumps elsewhere
            if (bare > .01) { float m0 = n21(p * .047 + 60.), m1 = mix(.5, n21(p * .55 + 2.), 1. - smoothstep(.7, 1.8, fp)), m2 = mix(.5, n21(p * 2.6 + 8.), 1. - smoothstep(.12, .4, fp)), t_ = smoothstep(.46, .68, m0 * .5 + m1 * .28 + m2 * .30); c = mix(c * (.90 + .2 * m1), vec3(.135, .125, .055) * (.75 + .5 * m2), t_ * .75 * bare * kn * (1. - smoothstep(2., 4., fp))); }
            float vv = -(p.x + 6.) * .2315 - (p.y + 49.) * .973; if (o.x > 1290. && o.x < 2010. && abs(vv) < 16.) { // the way of those who look after the approach lamps: two ruts, grass between them
              float q = abs(vv - 6.5 + 4. * (n21(vec2(o.x * .011, 2.)) - .5)), rut = (1. - smoothstep(.16, .30 + max(fp, .12), abs(q - .85))) * min(1., .5 / max(fp, .25)) * (.55 + .6 * n21(p * .31)) * smoothstep(1290., 1310., o.x) * (1. - smoothstep(1960., 2010., o.x)); c = mix(c, vec3(.27, .225, .155) * (.8 + .4 * n21(p * 3.)), clamp(rut, 0., 1.) * .75); } }
          if (base < 1.) { float l = dot(c, vec3(.3, .6, .1)); c = mix(c, vec3(.140, .130, .066) * (.8 + .4 * big), (1. - smoothstep(.045, .12, l)) * .72 * (1. - base) * (1. - wet)); } // mown grass has no black spots: what was dark in the picture were weeds and wet earth, mostly
          if (base < 1. && fp < 3.) { // the field's own grass: clumps, dry stalks, bare spots
            float a = (1. - base) * (1. - smoothstep(1., 3., fp)), c1 = n21(p * .42), c2 = mix(.5, n21(p * 1.7 + 3.), 1. - smoothstep(.15, .5, fp)), dry = smoothstep(.55, .85, n21(p * .09 + 11.) * .6 + c1 * .4); c *= mix(1., .62 + .46 * c1 + .34 * c2, a * (.35 + .65 * green)); c = mix(c, vec3(.20, .165, .075) * (.7 + .6 * c2), dry * .5 * a * green); }
          if (det > 0.) { // five pictures of soil and grass were the dearest part of all: each is read only where it shows. Beyond a footprint of half a tile the fine ones are their own mean
            vec2 q = p / 2.6, dx = dFdx(q), dy = dFdy(q); float fine = 1. - smoothstep(.22, .5, abs(dx.x * dy.y - dx.y * dy.x) / max(max(length(dx), length(dy)), 1e-6)); bool so = green < .97, gr = green > .03; vec3 a1 = vec3(1.21, 1.234, 1.245), a2 = vec3(.965, 1.026, 1.008), b1 = a1, b2 = a2;
            if (so) { b1 = texture2D(soil, q * .137).rgb / vec3(.265, .182, .105); if (fine > 0.) a1 = mix(a1, texture2D(soil, q).rgb / vec3(.265, .182, .105), fine); } if (gr) { b2 = texture2D(grass, q * .11).rgb / vec3(.105, .135, .036); if (fine > 0.) a2 = mix(a2, texture2D(grass, q * .8).rgb / vec3(.105, .135, .036), fine); }
            float g_ = so ? gr ? green : 0. : 1.; vec3 a = mix(a1, a2, g_), b = mix(b1, b2, g_); float l = dot(a, vec3(.33)), l2 = dot(b, vec3(.33)); c *= mix(vec3(1.), mix(vec3(l), a, .5) * mix(1., l2, .6), det * .85); if (fine > 0.) { dn = texture2D(grassN, q * .8).xyz * 2. - 1.; dn.xy *= det * .8 * fine; } }
          if (wet > 0.) { c = mix(c, mix(c, vec3(dot(c, vec3(.3, .6, .1))), .3) * .45, wet); vec2 v = vec2(0.); // wind of some 3 m/s on a small lake: short chop from ten metres down to a hand's breadth, its crests lying across the wind and never in straight rows
            float gust = n21(p * .006 - time * .03) * .6 + n21(p * .023 + vec2(time * .05, 3.)) * .4, h = .8 + .5 * gust, k = .13;
            for (int i = 0; i < 7; i++) { float on = 1. - smoothstep(.16, .6, fp * k); if (on <= 0.) break; float a = .5 + .42 * sin(float(i) * 2.4 + 1.), w_ = k * 6.28; vec2 e = vec2(cos(a), sin(a)); mat2 M = mat2(e.x, -e.y, e.y, e.x); vec2 q = (M * p) * vec2(1., .42) * k - vec2(time * sqrt(9.8 / w_) * k, 0.) + float(i) * 31.7; vec3 g1 = waveN(q), g2 = waveN(q * 1.13 + vec2(time * k * .5, 7.3 * time * k * .08) + 13.); v += ((g1.xy + g2.xy) * vec2(1., .5) * M) * (i == 0 ? .022 : i == 1 ? .05 : i == 2 ? .09 : .13) * h * on; k *= 1.93; }
            v += (vec2(n21(p * .008 + time * .01), n21(p * .008 + 5.)) + .6 * vec2(n21(p * .031 - time * .03), n21(p * .027 + 9.)) - .8) * .034; gSea = mix(.11, .33, smoothstep(.0, 1., log(1. + fp * 2.) * .36)) + .03 * (gust - .5); dn.xy = mix(dn.xy, v, wet); }
          c *= 1. - .2 * uDay.y * (1. - wet); diffuseColor.rgb = c; vec3 n = vec3(0.); if (km < 1.) { vec4 q = texture2D(nF, p / ${(2 * RF).toFixed(1)} + .5); n = q.xyz; gSun = q.a; } if (km > 0.) { vec4 q = texture2D(nM, p / ${(2 * RM).toFixed(1)} + .5); n = mix(n, q.xyz, km); gSun = mix(gSun, q.a, km); } n = vec3(n.x * 2. - 1.004, n.y, n.z * 2. - 1.004); n.xz *= 1.25 * (1. - wet); if (km < 1. && wet < 1.) { float hg = smoothstep(1200., 1600., vW.y), hl = max(smoothstep(.0012, .022, 1. - n.y), hg * .8) * (1. - km) * (1. - wet); if (hl > .04) {
            vec3 q = gully(p, n.xz, fp); float st = smoothstep(.01, .12, 1. - n.y); n.xz += q.xy * (.10 + .22 * st) * hl; float L_ = dot(c, vec3(.3, .6, .1)), sn = smoothstep(.17, .34, L_) * hg * smoothstep(.55, .8, c.b / max(c.r, .004)), cr = smoothstep(.42, .58, sn + q.z * .34 - (1. - normalize(n).y) * .5) * step(.02, sn);
            vec3 e = L_ > .17 && hg > 0. ? c * (.17 / L_) : c; e = mix(e, vec3(.135, .118, .098), .45 * st * smoothstep(-.1, .5, q.z)); e *= 1. + .5 * q.z * hl; diffuseColor.rgb = c = mix(c, mix(e, vec3(.72, .75, .79), cr), hl); } } gN = normalize(vec3(n.x + dn.x, n.y, n.z + dn.y)); }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(1., gSea, gWet);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.)).xyz);')
        .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('getIBLRadiance( geometryViewDir, geometryNormal, material.roughness )', 'gWet > 0. ? getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) : irradiance / PI')) // dry ground mirrors nothing
        .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(/\? getShadow\(/g, '? .09 + .91 * getShadow(')) // grass and earth all round throw some light into a shadow
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= gSun; reflectedLight.directSpecular *= gSun;');
    }, 'land');
    const geo = (hole: boolean, part: number) => { const n = this.cells, h = n / 2, P: number[] = [], I: number[] = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) P.push(i - h, 0, j - h); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = h / 2; if (hole && i >= h - q + 1 && i < h + q - 1 && j >= h - q + 1 && j < h + q - 1) continue; if ((i < h ? 0 : 1) + (j < h ? 0 : 2) !== part) continue; const a = j * (n + 1) + i, b = a + n + 1; if ((i + j) & 1) I.push(a, b, a + 1, a + 1, b, b + 1); else I.push(a, b, b + 1, a, b + 1, a + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g; };
    const full = [0, 1, 2, 3].map((p) => geo(false, p)), ring = [0, 1, 2, 3].map((p) => geo(true, p)); // in quarters, so that what is behind the eye is not drawn
    for (let k = 0; k < (PHONE ? 9 : 8); k++) for (let p = 0; p < 4; p++) { const m = new THREE.Mesh((k ? ring : full)[p], mat); m.frustumCulled = false; this.boxes.push(new THREE.Box3()); m.receiveShadow = k < 3; m.matrixAutoUpdate = false; m.renderOrder = -2; this.rings.push(m); this.group.add(m); }
    await this.stand([things, more], roads, rows);
    return this;
  }
  private boxes: THREE.Box3[] = []; private was: number[] = []; private seen = new THREE.Frustum(); private vp = new THREE.Matrix4();
  private time = { value: 0 }; private plots: { at: THREE.Vector3; m: THREE.Object3D; far: number }[] = [];
  update(eye: THREE.Vector3, cam?: THREE.Camera) {
    this.time.value = performance.now() / 1000 % 3600; for (const c of this.plots) c.m.visible = c.at.distanceTo(eye) < c.far; this.life.update(this.time.value, eye, cam); this.lamps.update();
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
  /** For another eye at the same place, a mirror: the squares of ground that it sees. Gives back how to undo it. */
  aside(cam: THREE.Camera) { const old = this.rings.map((m) => m.visible); this.seen.setFromProjectionMatrix(this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); this.rings.forEach((m, i) => { m.visible = this.seen.intersectsBox(this.boxes[i]); }); return () => this.rings.forEach((m, i) => { m.visible = old[i]; }); }
  private lamps!: Lamps; private lit: number[] = [];
  life!: Life; private nearHomes = { value: new THREE.Vector3() }; private homes = new Homes(); get homesReady() { return this.homes.done; } private dull!: Uint8Array;
  /** 1 in the sun, less under a cloud. */
  private sunAt(x: number, z: number) { const k = (NM - 1) / (2 * RF); return this.dull[Math.round(clamp((z + RF) * k, 0, NM - 1)) * NM + Math.round(clamp((x + RF) * k, 0, NM - 1))] / 255; }
  /** Houses and trees, found on the satellite picture. */
  private async stand(all: Uint8Array[], roads: Uint8Array, rows: Uint8Array) {
    await this.homes.load();
    const r = rng(5), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), C = new THREE.Color(), SIDE = 2500;
    // everything is kept in squares of 2.5 km, so that what lies behind the eye or far away is not drawn
    interface Plot { h: { m: THREE.Matrix4; c: number[] }[]; t: { m: THREE.Matrix4; c: number[] }[]; P: number[]; I: number[]; leaf: Laid } const plots = new Map<string, Plot>(), plot = (x: number, z: number) => { const k = Math.floor(x / SIDE) + ',' + Math.floor(z / SIDE); let p = plots.get(k); if (!p) plots.set(k, p = { h: [], t: [], P: [], I: [], leaf: new Laid() }); return p; };
    const cast = (p: { P: number[]; I: number[] }, pts: [number, number][]) => { const h = hull(pts), i = p.P.length / 3; for (const [x, z] of h) p.P.push(x, this.height(x, z) + .1, z); for (let k = 1; k + 1 < h.length; k++) p.I.push(i, i + k + 1, i + k); };
    const throws = (p: { P: number[]; I: number[] }, x: number, z: number, yaw: number, l: number, h: number, w: number) => { const s: [number, number][] = [], ca = Math.cos(yaw), sa = Math.sin(yaw); for (const [a, d, e] of [[-.5, -.5, 0], [.5, -.5, 0], [.5, .5, 0], [-.5, .5, 0], [-.56, -.56, .96], [.56, -.56, .96], [.56, .56, .96], [-.56, .56, .96], [-.56, 0, 1.42], [.56, 0, 1.42]]) s.push([x + a * l * ca + d * w * sa + SX * e * h, z - a * l * sa + d * w * ca + SZ * e * h]);cast(p, s); };
    const g = new THREE.BufferGeometry(), P: number[] = [], U: number[] = [], K: number[] = [], f = (a: number[][], uv: number[][], k: number) => { for (const i of [0, 1, 2, 0, 2, 3]) { const p = a[i % a.length]; P.push(...p); U.push(...uv[i % a.length]); K.push(k, k, k); } };
    const c = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]; for (let i = 0; i < 4; i++) { const [a, d] = c[i], [e, h] = c[(i + 1) % 4]; f([[e, -.4, h], [a, -.4, d], [a, 1, d], [e, 1, h]], [[1, 0], [0, 0], [0, 1], [1, 1]], .86); }
    f([[-.56, .96, .56], [.56, .96, .56], [.56, 1.42, 0], [-.56, 1.42, 0]], [[0, 2], [1, 2], [1, 3], [0, 3]], 1); f([[.56, .96, -.56], [-.56, .96, -.56], [-.56, 1.42, 0], [.56, 1.42, 0]], [[0, 2], [1, 2], [1, 3], [0, 3]], 1);
    for (const s of [-1, 1]) { const t = [[s * .5, 1, s * .5], [s * .5, 1, -s * .5], [s * .5, 1.38, 0]]; for (const p of t) { P.push(...p); U.push(.5, .99); K.push(.86, .86, .86); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('shade', new THREE.Float32BufferAttribute(K, 3)); g.computeVertexNormals();
    const hmat = (inAir(new THREE.MeshStandardMaterial({ roughness: .85 }), (s) => {
      s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvH = uv; vS = vec4(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz), instanceMatrix[1].x * 100. * uDay.x, instanceMatrix[1].y); vI = fract(instanceMatrix[3].x * .0137 + instanceMatrix[3].z * .0071); vL = position; vO = normal; // the third: how much sun a cloud takes').replace('#include <common>', '#include <common>\nuniform vec4 uDay; varying vec2 vH; varying vec4 vS; varying vec3 vL; flat varying vec3 vO; flat varying float vI; uniform vec3 uNear;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= step(uNear.z, distance((floor(instanceMatrix[3].xz / 1000.) + .5) * 1000., uNear.xy)); // near the eye life.ts puts whole houses in their place'); s.uniforms.uNear = this.nearHomes;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vH; varying vec4 vS; varying vec3 vL; flat varying vec3 vO; flat varying float vI; float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float bnd(float x, float a, float b, float w) { return clamp((x - a) / w + .5, 0., 1.) * clamp((b - x) / w + .5, 0., 1.); } ${WALLS}`).replace('#include <color_fragment>', `#include <color_fragment>
        { bool end = abs(vO.x) > .5; float W = end ? vS.y : vS.x, x = ((end ? vL.z : vL.x) + .5) * W, y = vL.y * vS.w, fw = max(fwidth(x), .004), fy = max(fwidth(y), .004); vec3 c = diffuseColor.rgb;
        if (vH.y < 1.5) { // plaster, a darker foot, windows in frames, a door; metres all through
          c = wallTone(vI) * .95; c *= .86 + .14 * smoothstep(0., 1.2, y) + .05 * (h21(floor(vec2(x, y) * 3.)) - .5); c = mix(c, vec3(.24, .22, .20), bnd(y, -9., .45, fy));
          float n = max(1., floor(W / 2.7)), q = x / W * n, i = floor(q), m = (fract(q) - .5) * W / n, r = h21(vec2(i, vI * 91. + vO.x + vO.z * 2.)); bool door = !end && vO.z > .5 && i == floor(n * .5); float o, g;
          if (door) { o = bnd(m, -.55, .55, fw) * bnd(y, .1, 2.15, fy); c = mix(c, vI < .5 ? vec3(.20, .11, .06) : vec3(.08, .17, .24), o); }
          else if (r > .18) { float f = bnd(m, -.72, .72, fw) * bnd(y, .85, 2.2, fy); g = bnd(m, -.64, .64, fw) * bnd(y, .93, 2.12, fy) * (1. - bnd(m, -.03, .03, fw)); c *= 1. - .3 * bnd(m, -.8, .8, fw) * bnd(y, .7, .85, fy); c = mix(c, vI < .6 ? vec3(.74) : vec3(.20, .32, .40), f); c = mix(c, mix(vec3(.03, .04, .05), vec3(.28, .26, .22), step(.6, r) * .6), g); }
          c *= 1. - .35 * smoothstep(vS.w - .5, vS.w - .05, y); } // under the eaves
        else { float e = (vL.x + .56) * vS.x, rib = 1. - smoothstep(.05, .3, fwidth(e)); c *= 1. + .16 * sin(e * 31.4 / 1.6) * rib; c *= .84 + .3 * h21(vec2(floor(e / 1.1), vI * 37.)) * 1. ; c = mix(c, vec3(.20, .10, .06), smoothstep(.72, 1., h21(vec2(floor(e / 2.2), floor(vI * 53.)))) * step(.55, vI) * .55); }
        c *= 1. - .6 * vS.z; c *= 1. - .35 * uDay.y; diffuseColor.rgb = c; }`);
    }, 'house'));
    this.life = new Life((x, z) => this.height(x, z), JSON.parse(new TextDecoder().decode(roads))); this.life.rows = new Int16Array(rows.slice().buffer);
    for (const b of all) { const v = new DataView(b.buffer, b.byteOffset), nh = v.getInt16(0, true), nt = v.getInt16(2, true), at = (i: number) => [v.getInt16(4 + i * 4, true), -v.getInt16(6 + i * 4, true)];
      const seen = new Map<string, [number, number][]>(), cell = (v: number) => Math.floor(v / 60); for (let i = 0; i < nh; i++) { const e = at(i) as [number, number], k = cell(e[0]) + ',' + cell(e[1]); (seen.get(k) ?? seen.set(k, []).get(k)!).push(e); } const room = (x: number, z: number) => { let m = 60; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) for (const [p, q] of seen.get((cell(x) + a) + ',' + (cell(z) + b)) ?? []) { const d = Math.hypot(p - x, q - z); if (d > .5) m = Math.min(m, d); } return m; };
      for (let i = 0; i < nh; i++) { const [X, Z] = at(i), near = room(X, Z), lot = this.life.plot(X, Z), a1 = r(), a2 = r(), a3 = r(), turned = lot ? a2 < .2 : near < 17, { h: kind, s: size, c } = this.homes.pick(X, Z, turned), l = kind.dim[0] * size, w = kind.dim[1] * size, h = kind.dim[2] * size; const here = lot ? null : quarterAt(X, Z); if (here && (near < 30 || here.edge < 12)) continue; // its plot is taken by the neighbour
        let x = X, z = Z, yaw = (here?.turn ?? 0) + (a2 < .5 ? Math.PI / 2 : 0) + (a1 - .5) * .16; if (lot) { const back = 2.4 + a3 * 3 + (turned ? l : w) / 2, out = lot.row ? 17 - back : back - 17, su = (r() - .5) * Math.max(0, 17 - (turned ? w : l)); x = lot.x + lot.c * su + lot.s * out; z = lot.z - lot.s * su + lot.c * out; yaw = lot.face + (turned ? Math.PI / 2 * (a1 < .5 ? 1 : -1) : 0) + (a1 - .5) * .07; } // the house stands at its street, the beds behind it
        const p = plot(x, z), y = this.height(x, z); q.setFromAxisAngle(Y, yaw); M.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(l, h, w)); p.h.push({ m: M.clone(), c }); this.life.taken(lot?.x ?? x, lot?.z ?? z); this.life.give(x, z, yaw, lot, turned, X, Z);
        throws(p, x, z, yaw, l, h, w); this.lit.push(x, y, z); }
      for (let i = 0; i < nt; i++) { let [x, z] = at(nh + i); if (room(x, z) >= 60) { const e = this.life.edge(x, z); if (e) { x = e[0] + (r() - .5) * 5; z = e[1] + (r() - .5) * 5; } else if (r() < .7) continue; } if (this.life.onRoad(x, z, 7)) continue; const t = tall(x), h = (t ? 12 : 6) + r() * 5, w = t ? h * POPLAR : h * .95, p = plot(x, z); q.setFromAxisAngle(Y, r() * 3); M.compose(new THREE.Vector3(x, this.height(x, z) - .2, z), q, new THREE.Vector3(w, h, w)); p.t.push({ m: M.clone(), c: [.75 + r() * .4, .8 + r() * .35, .7 + r() * .3] });
        p.leaf.add(x, z, w, h, (a, b) => this.height(a, b)); } }
    const tg = card(), tmat = await treeMat(), leafy = await treeShade(true);
    const dim = shade(.58); for (const p of plots.values()) {
      const put = (g: THREE.BufferGeometry, m: THREE.Material, l: { m: THREE.Matrix4; c: number[] }[], far: number) => { if (!l.length) return; const o = new THREE.InstancedMesh(g, m, l.length); l.forEach((e, i) => { o.setMatrixAt(i, e.m); const s = this.sunAt(e.m.elements[12], e.m.elements[14]), f = g === tg ? .4 + .6 * s : 1; if (g !== tg) { e.m.elements[4] = (1 - s) * .01; o.setMatrixAt(i, e.m); } o.setColorAt(i, C.setRGB(e.c[0] * f, e.c[1] * f, e.c[2] * f)); }); o.computeBoundingSphere(); this.plots.push({ at: o.boundingSphere!.center, m: o, far }); this.group.add(o); }; put(g, hmat, p.h, PHONE ? 9000 : 12000); put(tg, tmat, p.t, PHONE ? 6000 : 9000); { const o = p.leaf.mesh(leafy); if (o) { this.plots.push({ at: o.geometry.boundingSphere!.center, m: o, far: PHONE ? 3500 : 5500 }); this.group.add(o); } }
      if (p.I.length) { const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(p.P, 3)); s.setIndex(p.I); s.computeBoundingSphere(); const o = new THREE.Mesh(s, dim); o.renderOrder = -.5; this.plots.push({ at: s.boundingSphere!.center, m: o, far: PHONE ? 5000 : 7000 }); this.group.add(o); } }
    // further on, round the eye only
    const k = (await tex('land/kinds.webp')).image as ImageBitmap, [, c2] = canvas(2048, 640); c2.drawImage(k, 0, -1024); const d = c2.getImageData(0, 0, 2048, 640).data, town = new Uint8ClampedArray(2048 * 640); for (let i = 0; i < town.length; i++) town[i] = d[i * 4 + 1];
    this.life.start({ height: (x, z) => this.height(x, z), sunAt: (x, z) => this.sunAt(x, z), homes: this.homes, near: this.nearHomes.value, tree: tg, treeM: tmat, dim, leafy, cast: throws }, town); this.group.add(this.life.group);
    const S = Math.hypot(.95053, .31066), wide = () => { const o: number[] = [], e = rng(78); for (let j = 0; j < 640; j++) for (let i = 0; i < 2048; i++) { if (town[j * 2048 + i] < 110 || e() > .30) continue; const sx = (i + e()) * 25, sy = 8000 - (j + e()) * 25, x = (.95053 * sx - .31066 * sy) / S, z = (-.31066 * sx - .95053 * sy) / S; if (Math.max(Math.abs(x), Math.abs(z)) < 5100) continue; o.push(x, this.height(x, z), z); } return o; }; this.lamps = new Lamps(this.lit, wide); this.group.add(this.lamps.group);
  }
}
