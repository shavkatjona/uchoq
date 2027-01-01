import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvas, clamp, glb, rng, tex } from '../util';
import { inAir } from './sky';
import { A, field, HANGAR, OX, OZ, world } from './field';
import { ROUTES } from '../flow';
export * from './field';

/** From the satellite picture (400 points of 10 m, shown four times as large) to the field. */
const px = (x: number, y: number) => field({ x: x * 2.5 - 2000, z: y * 2.5 - 2000 });

const PAVE: [number, number][][] = [
  [[283, 766], [478, 720], [494, 706], [496, 745], [480, 768], [352, 797], [346, 830], [332, 862], [330, 890], [296, 896], [294, 800], [284, 796]],
  [[487, 690], [618, 600], [634, 625], [508, 712]],
  [[500, 700], [634, 606], [640, 614], [506, 712]],
];
const WAYS: [number, [number, number][]][] = [
  [17, [[492, 708], [512, 745], [539, 832]]], [20, [[625, 612], [778, 522], [800, 522], [900, 545], [1035, 582]]], [15, [[1035, 582], [1039, 640], [1042, 716]]], [15, [[1035, 582], [1130, 562], [1247, 540]]], [18, [[1247, 540], [1262, 600], [1269, 664]]],
  [42, [[355, 992], [1300, 764]]], [34, [[314, 890], [310, 955], [352, 993]]], [34, [[1269, 664], [1305, 728], [1292, 766]]],
];
const MARKS = /* glsl */`
uniform sampler2D digits; varying vec2 vP;
float h31(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n31(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h31(i), h31(i + vec2(1, 0)), f.x), mix(h31(i + vec2(0, 1)), h31(i + vec2(1, 1)), f.x), f.y); }
float band(float x, float a, float b, float w) { return clamp((x - a) / w + .5, 0., 1.) * clamp((b - x) / w + .5, 0., 1.); }`;

/** Far away the depth of the picture is too coarse to tell a lamp from the ground under it: lamps are tested as if they were nearer to the eye. */
const near = <M extends THREE.Material>(m: M) => { m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <fog_vertex>', '{ vec4 q = projectionMatrix * vec4(mvPosition.xyz * .35, 1.); gl_Position.z = q.z / q.w * gl_Position.w; }'); }; m.customProgramCacheKey = () => 'lamp'; return m; };
export class Base {
  /** Where the air goes, metres a second east and south. */ wind = { x: 0, z: 2 };
  group = new THREE.Group(); hangar!: THREE.Group; probe: THREE.Texture | null = null; papi: { at: THREE.Vector3; dir: THREE.Vector3; m: THREE.MeshBasicMaterial[] }[] = []; private sock!: THREE.Object3D; private lampMat!: THREE.MeshBasicMaterial;
  async load() {
    const g = this.group; g.position.set(OX, 0, OZ); g.rotation.y = A;
    const [con, conN, floor, floorR, sheet, sheetN, light, hg] = await Promise.all([tex('tex/concrete.webp', { srgb: true, repeat: true }), tex('tex/concrete-n.webp', { repeat: true }), tex('tex/floor.webp', { srgb: true, repeat: true }), tex('tex/floor-r.webp', { repeat: true }), tex('tex/sheet.webp', { srgb: true, repeat: true }), tex('tex/sheet-n.webp', { repeat: true }), tex('land/hangar-light.webp'), glb('land/hangar.glb')]);
    // ---- paving: slabs of 6 m, tar in the joints, stains; the runway draws its own paint
    const [c, d] = canvas(512, 256); d.fillStyle = '#fff'; d.font = '700 250px "Arial Narrow", Arial, sans-serif'; d.textAlign = 'center'; d.textBaseline = 'middle'; for (const [i, t] of ['07', '25'].entries()) { d.save(); d.translate(128 + i * 256, 134); d.scale(.82, 1); d.fillText(t, 0, 0); d.restore(); }
    const digits = new THREE.CanvasTexture(c); digits.anisotropy = 8;
    const slab = (runway: boolean, tone: number) => inAir(new THREE.MeshStandardMaterial({ map: con, normalMap: conN, roughness: .9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }), (s) => {
      s.uniforms.digits = { value: digits };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvP = vec2(position.x, -position.z); { float far_ = distance(cameraPosition, (modelMatrix * vec4(position, 1.)).xyz); transformed.y += far_ * .0011; }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${MARKS}`).replace('#include <map_fragment>', `
        vec2 cell = floor(vP / 6.), f6 = abs(fract(vP / 6.) - .5) * 6.; float fw = max(fwidth(vP.x), fwidth(vP.y)), tone = h31(cell), joint = 1. - clamp((3. - max(f6.x, f6.y) - .02) / max(.03, fw), 0., 1.); joint *= min(1., .05 / max(fw, .05) * 1.6);
        vec3 t1 = texture2D(map, vP / 4.1 + h31(cell + 7.) * 9.).rgb; vec3 c = t1 * ${tone.toFixed(2)} * (.84 + .2 * tone) * (.82 + .36 * n31(vP * .045) * n31(vP * .21 + 5.) * 1.6); float rep = step(.955, h31(cell + 3.3)); c = mix(c, c * vec3(.62, .62, .64), rep * .8);
        c = mix(c, vec3(.028), joint * .75); float oil = smoothstep(.72, .95, n31(vP * .33)) * smoothstep(.5, .9, n31(vP * 1.7)); c *= 1. - .35 * oil; float wet = 0.;
        ${runway ? `float U = abs(vP.x), V = abs(vP.y), e = 1240. - U, w = max(fw * 1.2, .06); // e: metres from the near end
          float rub = exp(-pow((e - 330.) / 260., 2.)) * (exp(-pow((V - 3.) / 2.6, 2.)) + .5 * exp(-pow(V / 6., 2.))) * (.55 + .7 * n31(vec2(vP.x * .03, vP.y * 2.4))); c *= 1. - .68 * clamp(rub, 0., 1.);
          float p = band(mod(vP.x + 15., 50.), 0., 30., w) * band(V, -1., .45, w) * step(95., e); // middle line
          p = max(p, band(V, 18.6, 19.5, w)); p = max(p, band(e, 6., 36., w) * band(mod(V - 1.8, 3.6), .0, 1.8, w) * band(V, 1.8, 17.9, w));
          p = max(p, band(e, 300., 345., w) * band(V, 5., 11., w)); p = max(p, band(mod(e, 150.), 0., 22.5, w) * step(140., e) * step(e, 480.) * (1. - step(290., e) * step(e, 340.)) * band(mod(V - 5., 3.), 0., 1.8, w) * band(V, 5., e < 200. ? 13.8 : 10.8, w));
          vec2 q = vec2(vP.y * (vP.x < 0. ? -1. : 1.), e - 48.); if (abs(q.x) < 9. && q.y > 0. && q.y < 18.) p = max(p, texture2D(digits, vec2((q.x / 18. + .5 + (vP.x < 0. ? 0. : 1.)) * .5, q.y / 18.)).a);
          p *= .55 + .5 * n31(vP * 2.3) * n31(vP * .7 + 3.) + .25 * n31(vP * 9.); p *= 1. - .55 * clamp(rub, 0., 1.); c = mix(c, vec3(.74, .73, .69), clamp(p, 0., .93));` : ''}
        diffuseColor.rgb = c;`);
    }, `slab${runway}${tone}`);
    const rw = new THREE.PlaneGeometry(2480, 40, 62, 1).rotateX(-Math.PI / 2), rm = new THREE.Mesh(rw, slab(true, .62)); rm.receiveShadow = true; rm.renderOrder = 0; g.add(rm);
    const old = slab(false, .74), fresh = slab(false, 1.02), lay = (pts: (readonly [number, number])[], m: THREE.Material) => { const s = new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v))); const q = new THREE.Mesh(this.fine(new THREE.ShapeGeometry(s)).rotateX(-Math.PI / 2), m); q.receiveShadow = true; q.renderOrder = -1; g.add(q); };
    for (const p of PAVE) lay(p.map(([x, y]) => px(x, y)), old);
    for (const [w, p] of WAYS) { const q = new THREE.Mesh(this.ribbon(p.map(([x, y]) => px(x, y)), w), w > 30 ? fresh : old); q.receiveShadow = true; q.renderOrder = -1; g.add(q); }
    // the hangar's own forecourt and the yellow line to the runway
    lay([[-945, 300], [-855, 300], [-855, 430], [-945, 430]], old);
    lay([[-857, 326], [-812, 326], [-812, 413], [-857, 413]], old);
    const yellow = inAir(new THREE.MeshStandardMaterial({ color: 0xf2b210, roughness: .7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16 }), (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += distance(cameraPosition, (modelMatrix * vec4(position, 1.)).xyz) * .0015;'); }, 'line');
    for (const r of ROUTES) { const q = new THREE.CatmullRomCurve3(r.map(([u, v]) => new THREE.Vector3(u, v, 0)), false, 'centripetal').getSpacedPoints(190), l = new THREE.Mesh(this.ribbon(q.map((p) => [p.x, p.y] as const), .42), yellow); l.receiveShadow = true; g.add(l); }
    { const [hu, hv] = [-1230, 52]; for (const o of [0, .6, 1.5, 2.1]) { const dash = o > 1; const l: THREE.BufferGeometry[] = []; for (let i = -8; i < 8; i++) { const q = new THREE.PlaneGeometry(dash ? .55 : 1.02, .22).rotateX(-Math.PI / 2); q.translate(hu + i + .5, 0, -(hv - o)); l.push(q); } for (const q of l) g.add(new THREE.Mesh(q, yellow)); } }
    this.lights(g); await this.buildings(g, sheet, sheetN);
    // ---- hangar
    this.hangar = hg; hg.position.set(HANGAR.u, .0, -HANGAR.v); hg.rotation.y = Math.PI; g.add(hg);
    const lm = THREE.ShaderChunk.lights_fragment_maps.replace('vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );', 'vec4 lightMapTexel = texture2D( lightMap, vLightMapUv ); lightMapTexel.rgb *= lightMapTexel.rgb;');
    light.channel = 1; const mats: Record<string, THREE.MeshStandardMaterial> = {
      floor: new THREE.MeshStandardMaterial({ map: floor, roughnessMap: floorR, roughness: 1, envMapIntensity: 1 }), wall: new THREE.MeshStandardMaterial({ map: con, color: 0xc9cec8, roughness: .8, envMapIntensity: 0, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }), sheet: new THREE.MeshStandardMaterial({ map: sheet, normalMap: sheetN, color: 0xb9c0c2, roughness: .6, envMapIntensity: 0, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }),
      steel: new THREE.MeshStandardMaterial({ color: 0x7f8a8e, roughness: .55, envMapIntensity: 0 }), yellow: new THREE.MeshStandardMaterial({ color: 0xd8a010, roughness: .6, envMapIntensity: 0 }), red: new THREE.MeshStandardMaterial({ color: 0xa31612, roughness: .4, envMapIntensity: 0 }), door: new THREE.MeshStandardMaterial({ color: 0x6f8088, roughness: .55, envMapIntensity: 0 }), lamp: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4de, emissiveIntensity: 7 }) };
    for (const t of [floor, floorR]) { t.repeat.set(1 / 13, 1 / 13); } sheet.repeat.set(.5, .5); sheetN.repeat.set(1, 1);
    hg.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const k = (m.material as THREE.Material).name, q = mats[k]; if (k !== 'lamp') { q.lightMap = light; q.lightMapIntensity = 4 * 2.5 * Math.PI * .86; q.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', lm); if (k === 'floor') s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n{ vec2 f = abs(fract(vMapUv * 13. / 6.) - .5); float j = smoothstep(.494, .4985, max(f.x, f.y)); diffuseColor.rgb *= 1. - .5 * j; float d = abs(abs(mod(vMapUv.x * 13. + 13., 26.) - 13.)); float y = step(abs(d), .11); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .36, .02), y * .8); }'); }; q.customProgramCacheKey = () => 'hg' + k; } m.material = q; m.castShadow = k === 'sheet' || k === 'door' || k === 'wall'; m.receiveShadow = true; });
    this.join(g); return this;
  }
  /** Hundreds of small boxes that never move are drawn at once, one picture for each material: a phone counts the calls. */
  private join(g: THREE.Group) {
    const sets = new Map<string, THREE.Mesh[]>(); for (const o of g.children) { const m = o as THREE.Mesh; if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || m === this.sock || m.children.length || Array.isArray(m.material)) continue; const k = [(m.material as THREE.Material).uuid, m.castShadow, m.receiveShadow, m.renderOrder, Object.keys(m.geometry.attributes).sort()].join(); sets.set(k, [...(sets.get(k) ?? []), m]); }
    for (const l of sets.values()) { if (l.length < 3) continue; const q = mergeGeometries(l.map((m) => { m.updateMatrix(); return (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix); })); if (!q) continue; const a = l[0], n = new THREE.Mesh(q, a.material); n.castShadow = a.castShadow; n.receiveShadow = a.receiveShadow; n.renderOrder = a.renderOrder; for (const m of l) { g.remove(m); m.geometry.dispose(); } g.add(n); }
  }
  /** What shiny things inside the hangar see round them. */
  look(gl: THREE.WebGLRenderer, scene: THREE.Scene) {
    const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cam = new THREE.CubeCamera(.3, 6000, rt); cam.position.copy(world(HANGAR.u + 8, HANGAR.v - 4, 2.2)); scene.add(cam); const tm = gl.toneMapping; gl.toneMapping = THREE.NoToneMapping; gl.shadowMap.needsUpdate = true; cam.update(gl, scene); gl.toneMapping = tm; scene.remove(cam);
    const g = new THREE.PMREMGenerator(gl); this.probe = g.fromCubemap(rt.texture).texture; rt.dispose(); g.dispose(); this.hangar.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m?.map && m.roughnessMap) { m.envMap = this.probe; m.needsUpdate = true; } }); return this.probe;
  }
  private fine(g: THREE.BufferGeometry) { return g; }
  private ribbon(p: (readonly [number, number])[], w: number) {
    const P: number[] = [], I: number[] = []; let n = 0; const q: (readonly [number, number])[] = []; p.forEach((a, i) => { if (i) { const b = p[i - 1], k = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 60); for (let j = 1; j < k; j++) q.push([b[0] + (a[0] - b[0]) * j / k, b[1] + (a[1] - b[1]) * j / k]); } q.push(a); });
    for (let i = 0; i < q.length; i++) { const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); P.push(q[i][0] - dy / l * w / 2, 0, -(q[i][1] + dx / l * w / 2), q[i][0] + dy / l * w / 2, 0, -(q[i][1] - dx / l * w / 2)); if (i) { I.push(n - 2, n - 1, n, n, n - 1, n + 1); } n += 2; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.flatMap((_, i) => i % 3 === 2 ? [P[i - 2], P[i]] : []), 2)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  private lights(g: THREE.Group) {
    const P: number[] = [], C: number[] = [], add = (u: number, v: number, y: number, c: [number, number, number]) => { P.push(u, y, -v); C.push(...c); };
    for (let u = -1240; u <= 1240; u += 60) for (const s of [-1, 1]) add(u, s * 21.5, .35, [1, .95, .8]); for (let v = -18; v <= 18; v += 3) { for (const s of [-1, 1]) add(s * 1243, v, .3, [2, 2, 2]); } // green for the one who comes, red for the one who leaves
    for (const s of [-1, 1]) for (let d = 60; d <= 720; d += 60) for (const v of d === 300 ? [-12, -9, -6, -3, 0, 3, 6, 9, 12] : [-1.5, 0, 1.5]) add(s * (1240 + d), v, 1, [1, .96, .85]);
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.add(new THREE.Points(q, near(new THREE.ShaderMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 c; void main() { c = color; if (c.r > 1.5) c = ((inverse(modelMatrix) * vec4(cameraPosition, 1.)).x - position.x) * position.x > 0. ? vec3(.1, 1., .35) : vec3(1., .12, .08); vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; vec4 mvPosition = p;\n#include <fog_vertex>\n gl_PointSize = clamp(900. / -p.z, 1.6, 9.); }', fragmentShader: 'varying vec3 c; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c * 1.2, .75 * smoothstep(1., .1, r)); }' }))));
    const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(.07, .12, .34, 8), inAir(new THREE.MeshStandardMaterial({ color: 0xc98f1c, roughness: .6 })), 84); const M = new THREE.Matrix4(); let i = 0; for (let u = -1240; u <= 1240; u += 60) for (const s of [-1, 1]) post.setMatrixAt(i++, M.makeTranslation(u, .17, -s * 21.5)); post.count = i; post.frustumCulled = false; g.add(post);
    // slope lamps: red below the path of 3 degrees, white above
    for (const s of [1, -1]) { const m: THREE.MeshBasicMaterial[] = []; for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.9, .45, 1.1), new THREE.MeshStandardMaterial({ color: 0xc06a14 })); const u = -s * (1240 - 330), v = s * (35 + k * 9); b.position.set(u, .55, -v); g.add(b); const a = new THREE.MeshBasicMaterial({ color: 0xff2010, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, map: this.glow(), toneMapped: false }); const l = new THREE.Sprite(a as unknown as THREE.SpriteMaterial); (l as THREE.Object3D & { material: unknown }).material = new THREE.SpriteMaterial({ map: this.glow(), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, sizeAttenuation: false }); near(l.material as THREE.Material); l.scale.setScalar(.0085); l.position.set(u - s * .7, .6, -v); g.add(l); m.push((l as THREE.Sprite).material as unknown as THREE.MeshBasicMaterial); } this.papi.push({ at: world(-s * (1240 - 330), 0, .6), dir: new THREE.Vector3(-s * Math.cos(A), 0, s * Math.sin(A)), m }); }
  }
  private glowT: THREE.Texture | null = null;
  glow() { if (this.glowT) return this.glowT; const [c, d] = canvas(64, 64), r = d.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.25, 'rgba(255,255,255,.75)'); r.addColorStop(1, 'rgba(255,255,255,0)'); d.fillStyle = r; d.fillRect(0, 0, 64, 64); return this.glowT = new THREE.CanvasTexture(c); }
  private async buildings(g: THREE.Group, sheet: THREE.Texture, sheetN: THREE.Texture) {
    const mat = (c: number, r = .8, more: THREE.MeshStandardMaterialParameters = {}) => inAir(new THREE.MeshStandardMaterial({ color: c, roughness: r, ...more })), box = (u: number, v: number, y: number, a: number, b: number, h: number, m: THREE.Material, rot = 0) => { const q = new THREE.Mesh(new THREE.BoxGeometry(a, h, b), m); q.position.set(u, y + h / 2, -v); q.rotation.y = rot; q.castShadow = q.receiveShadow = true; g.add(q); return q; };
    const white = mat(0xd9d5ca), grey = mat(0x8d9092), glass = mat(0x1a2a33, .08, { metalness: .6 }), dark = mat(0x3c4146);
    // control tower north of the middle of the runway
    { const u = -40, v = 215; box(u, v, 0, 7, 7, 17, white); box(u, v, 17, 9.5, 9.5, .6, grey); const c = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 4.4, 3.4, 8), glass); c.position.set(u, 19.3, -v); g.add(c); const r = new THREE.Mesh(new THREE.CylinderGeometry(5.7, 5.7, .5, 8), white); r.position.set(u, 21.2, -v); g.add(r); box(u, v, 21.4, .25, .25, 6, dark); box(u + 14, v + 4, 0, 20, 11, 4.2, white); for (let i = 0; i < 5; i++) for (let k = 0; k < 4; k++) box(u, v - 3.55, 2 + k * 3.8, 1.2, .1, 1.5, glass).position.x += (i - 2) * 1.3; }
    // squadron buildings behind the apron
    for (const [u, v, a, b, h] of [[-800, 420, 46, 13, 7.5], [-745, 470, 32, 12, 4.2], [-1010, 440, 40, 14, 7.5], [-1060, 470, 30, 12, 4]]) { box(u, v, 0, a, b, h, white); box(u, v, h, a + .8, b + .8, .35, grey); for (let f = 0; f < Math.round(h / 3.6); f++) for (let i = 0; i < a / 3.4 - 1; i++) box(u - a / 2 + 2.6 + i * 3.4, v - b / 2, 1.1 + f * 3.5, 1.5, .12, 1.5, glass); }
    // arched shelters along the taxiway in the north, at their real places
    const pts = [[826, 503], [848, 510], [830, 548], [865, 560], [893, 566], [915, 572], [938, 578], [968, 545], [995, 553], [985, 590], [1060, 548], [1110, 552], [1150, 530], [1205, 528], [1070, 600], [1115, 610]]; const ag = new THREE.CylinderGeometry(9, 9, 24, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).rotateX(0), am = inAir(new THREE.MeshStandardMaterial({ color: 0xa7877c, roughness: .85, side: THREE.DoubleSide }));
    const sg = new THREE.ExtrudeGeometry((() => { const s = new THREE.Shape(); s.absarc(0, 0, 9.5, 0, Math.PI, false); s.lineTo(9.5, 0); return s; })(), { depth: 24, bevelEnabled: false, curveSegments: 20 }); void ag; const im = new THREE.InstancedMesh(sg, am, pts.length), fm = new THREE.InstancedMesh(new THREE.BoxGeometry(13, 5.6, .5), dark, pts.length), M = new THREE.Matrix4(); pts.forEach(([x, y], i) => { const [u, v] = px(x, y), s = y < 540 || (x > 1000 && y < 580) || x === 968 || x === 995; M.makeRotationY(s ? Math.PI : 0).setPosition(u, 0, -v); im.setMatrixAt(i, M); M.setPosition(u, 2.8, -v + (s ? .1 : -.1)); fm.setMatrixAt(i, M); }); im.frustumCulled = fm.frustumCulled = false; im.castShadow = true; g.add(im, fm);
    // lamp masts, fence, wind sock
    for (const u of [-1100, -1030, -820, -740]) { box(u, 352, 0, .5, .5, 20, grey); box(u, 351.6, 19.4, 4, .5, 1.1, dark); }
    const pole = box(-1060, -60, 0, .18, .18, 6.5, white); void pole; const so = new THREE.Mesh(new THREE.CylinderGeometry(.26, .48, 3, 14, 5, true).translate(0, 1.6, 0), mat(0xe8641a, .9, { side: THREE.DoubleSide })); so.position.set(-1060, 6.3, 60); so.rotation.set(0, .5, -1.25); this.sock = so; g.add(so);
    void sheet; void sheetN; void rng;
  }
  update(eye: THREE.Vector3, t: number) {
    for (const p of this.papi) { const d = eye.clone().sub(p.at), on = d.x * p.dir.x + d.z * p.dir.z, e = Math.atan2(d.y - 3.2, Math.hypot(d.x, d.z)) * 57.3; p.m.forEach((m, k) => { m.visible = on > 0; const w = clamp((e - (3.5 - k * .33)) / .06 + .5); m.color.setRGB(1.4, .12 + w * 1.25, .06 + w * 1.15); }); }
    // it hangs in still air and stands straight out from about 8 m/s
    if (this.sock) { const { x, z } = this.wind, k = clamp(Math.hypot(x, z) / 8); this.sock.rotation.set(0, Math.atan2(-z, x) - A + Math.sin(t * .9) * .09, -Math.PI + k * Math.PI / 2 + (Math.sin(t * 2.1) * .07 + Math.sin(t * 3.7) * .04) * (.4 + k)); }
  }
}
