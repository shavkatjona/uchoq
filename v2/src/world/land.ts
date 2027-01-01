import * as THREE from 'three';
import { bin, clamp, rng, tex, PHONE } from '../util';
import { inAir } from './sky';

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
    const [hm, hf, near, mid, far, grass, grassN, soil, soilN, things] = await Promise.all([bin('land/hm.bin', true), bin('land/hf.bin', true), tex('land/near.webp', { srgb: true }), tex('land/mid.webp', { srgb: true }), tex('land/far.webp', { srgb: true }), tex('tex/grass.webp', { srgb: true, repeat: true }), tex('tex/grass-n.webp', { repeat: true }), tex('tex/soil.webp', { srgb: true, repeat: true }), tex('tex/soil-n.webp', { repeat: true }), bin('land/things.bin', false)]);
    this.hm = un(hm); this.hf = un(hf);
    const ht = (a: Float32Array) => { const t = new THREE.DataTexture(a, NM, NM, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; return t; };
    const normals = (a: Float32Array, R: number) => {
      const d = new Uint8Array(NM * NM * 4), s = (NM - 1) / (4 * R); for (let j = 0; j < NM; j++) for (let i = 0; i < NM; i++) { const k = j * NM + i, gx = (a[j * NM + Math.min(NM - 1, i + 1)] - a[j * NM + Math.max(0, i - 1)]) * s, gz = (a[Math.min(NM - 1, j + 1) * NM + i] - a[Math.max(0, j - 1) * NM + i]) * s, l = 1 / Math.hypot(gx, gz, 1); d[k * 4] = 128 - gx * l * 127; d[k * 4 + 1] = l * 255; d[k * 4 + 2] = 128 - gz * l * 127; d[k * 4 + 3] = 255; }
      const t = new THREE.DataTexture(d, NM, NM); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
    };
    this.u.tM.value = ht(this.hm); this.u.tF.value = ht(this.hf);
    const own = { ...this.u, nM: { value: normals(this.hm, RM) }, nF: { value: normals(this.hf, RF) }, near: { value: near }, mid: { value: mid }, far: { value: far }, grass: { value: grass }, grassN: { value: grassN }, soil: { value: soil }, soilN: { value: soilN } };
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
        varying vec3 vW; uniform sampler2D nM, nF, near, mid, far, grass, grassN, soil, soilN; vec3 gN;
        float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n21(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <map_fragment>', `{
          vec2 p = vW.xz; float D = distance(cameraPosition, vW), m = max(abs(p.x), abs(p.y)); vec2 w = vec2(n21(p * .11) + .5 * n21(p * .27 + 9.), n21(p * .11 + 40.) + .5 * n21(p * .27 + 30.)) - .75;
          float kn = 1. - smoothstep(4700., 5080., m), km = 1. - smoothstep(23500., 25300., m), cl = 1. - smoothstep(600., 3000., D);
          vec3 c = texture2D(far, p / ${(2 * RF).toFixed(1)} + .5).rgb; if (km > 0.) c = mix(c, texture2D(mid, (p + w * 14. * cl) / ${(2 * RM).toFixed(1)} + .5).rgb, km); if (kn > 0.) c = mix(c, texture2D(near, (p + w * 6. * cl) / 10240. + .5).rgb, kn);
          { float red = max(smoothstep(1.6, 2.1, c.r / max(c.g, .004)), smoothstep(1.05, 1.22, c.r / max(c.g, .004)) * smoothstep(.74, .92, c.b / max(c.g, .004))) * kn * (1. - smoothstep(900., 1500., distance(p, vec2(-960., -230.)))); c = mix(c, vec3(.30, .255, .195) * (.5 + 1.4 * dot(c, vec3(.33))), red); }
          float green = smoothstep(-.012, .035, c.g - max(c.r, c.b * 1.25)); vec3 dn = vec3(0., 0., 1.); float det = 1. - smoothstep(250., 1500., D);
          float big = n21(p * .021) * .55 + n21(p * .083) * .3 + n21(p * .33) * .15; c *= mix(1., .74 + .52 * big, .75 * (1. - smoothstep(1500., 9000., D)));
          if (det > 0.) { vec2 q = p / 2.6; vec3 a = mix(texture2D(soil, q).rgb / vec3(.265, .182, .105), texture2D(grass, q * .8).rgb / vec3(.105, .135, .036), green), b = mix(texture2D(soil, q * .137).rgb / vec3(.265, .182, .105), texture2D(grass, q * .11).rgb / vec3(.105, .135, .036), green);
            float l = dot(a, vec3(.33)), l2 = dot(b, vec3(.33)); c *= mix(vec3(1.), mix(vec3(l), a, .5) * mix(1., l2, .6), det * .85); dn = mix(texture2D(soilN, q).xyz, texture2D(grassN, q * .8).xyz, green) * 2. - 1.; dn.xy *= det * .8; }
          diffuseColor.rgb = c; vec3 n = texture2D(nF, p / ${(2 * RF).toFixed(1)} + .5).xyz; if (km > 0.) n = mix(n, texture2D(nM, p / ${(2 * RM).toFixed(1)} + .5).xyz, km); n = vec3(n.x * 2. - 1.004, n.y, n.z * 2. - 1.004); n.xz *= 1.25; gN = normalize(vec3(n.x + dn.x, n.y, n.z + dn.y)); }`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.)).xyz);');
    }, 'land');
    const geo = (hole: boolean, part: number) => { const n = this.cells, h = n / 2, P: number[] = [], I: number[] = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) P.push(i - h, 0, j - h); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = h / 2; if (hole && i >= h - q + 1 && i < h + q - 1 && j >= h - q + 1 && j < h + q - 1) continue; if ((i < h ? 0 : 1) + (j < h ? 0 : 2) !== part) continue; const a = j * (n + 1) + i, b = a + n + 1; if ((i + j) & 1) I.push(a, b, a + 1, a + 1, b, b + 1); else I.push(a, b, b + 1, a, b + 1, a + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g; };
    const full = [0, 1, 2, 3].map((p) => geo(false, p)), ring = [0, 1, 2, 3].map((p) => geo(true, p)); // in quarters, so that what is behind the eye is not drawn
    for (let k = 0; k < (PHONE ? 9 : 8); k++) for (let p = 0; p < 4; p++) { const m = new THREE.Mesh((k ? ring : full)[p], mat); m.frustumCulled = false; this.boxes.push(new THREE.Box3()); m.receiveShadow = k < 3; m.matrixAutoUpdate = false; m.renderOrder = -2; this.rings.push(m); this.group.add(m); }
    await this.stand(things);
    return this;
  }
  private boxes: THREE.Box3[] = []; private was: number[] = []; private seen = new THREE.Frustum(); private vp = new THREE.Matrix4();
  update(eye: THREE.Vector3, cam?: THREE.Camera) {
    // high up the smallest squares are not needed
    const lift = clamp(Math.floor(Math.log2(Math.max(1, eye.y / 900))), 0, 4);
    for (const { m, far } of this.lots) m.visible = eye.distanceTo(m.boundingSphere!.center) < far + m.boundingSphere!.radius;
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
  private lots: { m: THREE.InstancedMesh; far: number }[] = [];
  /** Sorts one large set into squares of 2.5 km, so that only what lies ahead and is large enough to be seen is drawn. */
  private parcel(all: THREE.InstancedMesh, far: number) {
    const M = new THREE.Matrix4(), C = new THREE.Color(), cells = new Map<string, number[]>(); for (let i = 0; i < all.count; i++) { all.getMatrixAt(i, M); const k = `${Math.floor(M.elements[12] / 2500)},${Math.floor(M.elements[14] / 2500)}`; const l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]); }
    for (const l of cells.values()) { const m = new THREE.InstancedMesh(all.geometry, all.material, l.length); l.forEach((i, n) => { all.getMatrixAt(i, M); m.setMatrixAt(n, M); all.getColorAt(i, C); m.setColorAt(n, C); }); m.castShadow = all.castShadow; m.receiveShadow = all.receiveShadow; m.computeBoundingSphere(); this.lots.push({ m, far }); this.group.add(m); }
    all.dispose();
  }
  /** Houses and trees, found on the satellite picture. */
  private async stand(b: Uint8Array) {
    const v = new DataView(b.buffer, b.byteOffset), nh = v.getInt16(0, true), nt = v.getInt16(2, true), r = rng(5), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), at = (i: number) => [v.getInt16(4 + i * 4, true), -v.getInt16(6 + i * 4, true)], C = new THREE.Color();
    const g = new THREE.BufferGeometry(), P: number[] = [], U: number[] = [], K: number[] = [], f = (a: number[][], uv: number[][], k: number) => { for (const i of [0, 1, 2, 0, 2, 3]) { const p = a[i % a.length]; P.push(...p); U.push(...uv[i % a.length]); K.push(k, k, k); } };
    const c = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]; for (let i = 0; i < 4; i++) { const [a, d] = c[i], [e, h] = c[(i + 1) % 4]; f([[e, -.4, h], [a, -.4, d], [a, 1, d], [e, 1, h]], [[1, 0], [0, 0], [0, 1], [1, 1]], .86); }
    f([[-.56, .96, .56], [.56, .96, .56], [.56, 1.42, 0], [-.56, 1.42, 0]], [[0, 2], [1, 2], [1, 3], [0, 3]], 1); f([[.56, .96, -.56], [-.56, .96, -.56], [-.56, 1.42, 0], [.56, 1.42, 0]], [[0, 2], [1, 2], [1, 3], [0, 3]], 1);
    for (const s of [-1, 1]) { const t = [[s * .5, 1, s * .5], [s * .5, 1, -s * .5], [s * .5, 1.38, 0]]; for (const p of t) { P.push(...p); U.push(.5, .99); K.push(.86, .86, .86); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('shade', new THREE.Float32BufferAttribute(K, 3)); g.computeVertexNormals();
    const hm = new THREE.InstancedMesh(g, inAir(new THREE.MeshStandardMaterial({ roughness: .85 }), (s) => {
      s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvH = uv; vS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz), 0.);').replace('#include <common>', '#include <common>\nvarying vec2 vH; varying vec3 vS;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vH; varying vec3 vS;').replace('#include <color_fragment>', `#include <color_fragment>
        if (vH.y < 1.5) { float w = vS.x; diffuseColor.rgb = mix(vec3(.60, .55, .46), diffuseColor.rgb, .25); vec2 p = vec2(vH.x * 4., vH.y); float win = step(abs(fract(p.x) - .5), .17) * step(abs(p.y - .62), .17); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03, .04, .05), win); diffuseColor.rgb *= .8 + .2 * smoothstep(.0, .3, vH.y); } else diffuseColor.rgb *= .92 + .08 * sin(vH.x * 60.);`);
    }, 'house'), nh);
    const roofs = [[.62, .60, .57], [.55, .53, .50], [.44, .14, .10], [.20, .30, .42], [.16, .32, .22], [.50, .47, .43]];
    for (let i = 0; i < nh; i++) { const [x, z] = at(i), l = 8 + r() * 8; q.setFromAxisAngle(Y, .23 + (r() < .5 ? 0 : Math.PI / 2) + (r() - .5) * .16); M.compose(new THREE.Vector3(x, this.height(x, z), z), q, new THREE.Vector3(l, 2.9 + r() * 1.3, 6.5 + r() * 2.5)); hm.setMatrixAt(i, M); const red = b[4 + (nh + nt) * 4 + i * 2] / 255, k = roofs[red > .75 && r() < .5 ? 0 : Math.floor(r() * 6)]; hm.setColorAt(i, C.setRGB(k[0], k[1], k[2]).multiplyScalar(.8 + r() * .4)); }
    const tt = await tex('tex/trees.webp', { srgb: true }); const tg = new THREE.BufferGeometry(), TP: number[] = [], TU: number[] = []; for (const a of [0, Math.PI / 2]) { const x = Math.cos(a) * .5, z = Math.sin(a) * .5; for (const [s, y] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { TP.push(s * x, y, s * z); TU.push((s + 1) / 2, 1 - y); } } tg.setAttribute('position', new THREE.Float32BufferAttribute(TP, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(TU, 2)); tg.setAttribute('normal', new THREE.Float32BufferAttribute(TP.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
    const tm = new THREE.InstancedMesh(tg, inAir(new THREE.MeshStandardMaterial({ map: tt, alphaTest: .45, side: THREE.DoubleSide, roughness: 1 }), (s) => { s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x = (vMapUv.x + floor(fract(instanceMatrix[3].x * .137) * 4.)) * .25;'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);'); }, 'tree'), nt);
    for (let i = 0; i < nt; i++) { const [x, z] = at(nh + i), t = Math.floor((((x * .137) % 1) + 1) % 1 * 4), h = (t === 0 ? 12 : 6) + r() * 5, w = t === 0 ? h * .32 : h * .95; q.setFromAxisAngle(Y, r() * 3); M.compose(new THREE.Vector3(x, this.height(x, z) - .2, z), q, new THREE.Vector3(w, h, w)); tm.setMatrixAt(i, M); tm.setColorAt(i, C.setRGB(.75 + r() * .4, .8 + r() * .35, .7 + r() * .3)); }
    this.parcel(hm, 14000); this.parcel(tm, 7000);
  }
}
