import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CylinderGeometry, Group,
  InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Points,
  Quaternion, RepeatWrapping, SRGBColorSpace, type Texture, ShaderMaterial, Vector3, type Material,
} from 'three';
import { RUNWAY } from '../sim/terrain-height';
import { withAir } from './air';

const L = RUNWAY.halfLength, W = RUNWAY.halfWidth;

/** Flat decals share one height and are pulled forward by polygon offset, so they never flicker. */
let grain: Texture;

/** Paving seen close: stones, patches, cracks, and tyre marks that drift along the runway. */
const PAVING = `#include <color_fragment>
  vec3 at = (vec4(vAir, 0.0) * viewMatrix).xyz + cameraPosition;
  float away = length(vAir);
  vec3 g1 = texture2D(grain, at.xz / 1.7).rgb - 0.5, g2 = texture2D(grain, at.zx / 13.0 + 0.2).rgb - 0.5, g3 = texture2D(grain, at.xz / 97.0).rgb - 0.5;
  float wear = 1.0 + g1.r * 1.5 * exp(-away / 45.0) + g2.g * 0.75 * exp(-away / 300.0) + g3.b * 0.7;
  float crack = smoothstep(0.03, 0.0, abs(texture2D(grain, at.xz / 41.0 + g2.rg * 0.05).g - 0.5)) * smoothstep(0.02, 0.10, g3.r) * exp(-away / 160.0);
  vec3 s1 = texture2D(grain, vec2(at.x / 3.1, at.z / 420.0)).rgb, s2 = texture2D(grain, vec2(at.x / 1.3 + 0.4, at.z / 260.0)).rgb;
  float zone = exp(-pow((abs(at.z) - 1050.0) / 330.0, 2.0)) * exp(-pow(at.x / 7.0, 2.0)) * step(abs(at.x), 25.0);
  float skid = clamp((s1.g + s2.r - 0.78) * 2.2, 0.0, 1.0) * zone;
  diffuseColor.rgb *= 1.25 * clamp(wear, 0.4, 1.7) * (1.0 - 0.45 * crack) * (1.0 - 0.72 * skid);`;

function decal<T extends Material>(m: T, level: number) {
  withAir(m, (s) => {
    s.uniforms.grain = { value: grain };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D grain;')
      .replace('#include <color_fragment>', PAVING);
  });
  m.polygonOffset = true;
  m.polygonOffsetFactor = -level;
  m.polygonOffsetUnits = -level * 40;
  return m;
}

function flat(w: number, l: number, material: Material, x: number, z: number, level: number) {
  const mesh = new Mesh(new PlaneGeometry(w, l).rotateX(-Math.PI / 2), material);
  mesh.position.set(x, 0.02 * level, z);
  mesh.renderOrder = level;
  return mesh;
}

function asphalt(repeatX: number, repeatY: number, tone: number, rubber: boolean) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = `rgb(${tone},${tone},${tone + 3})`;
  g.fillRect(0, 0, 128, 512);
  for (let i = 0; i < 5200; i++) {
    const v = tone - 14 + Math.random() * 28;
    g.fillStyle = `rgba(${v},${v},${v},.5)`;
    g.fillRect(Math.random() * 128, Math.random() * 512, 1 + Math.random() * 1.6, 1 + Math.random() * 3);
  }
  g.strokeStyle = 'rgba(18,18,20,.55)';
  for (let y = 0; y <= 512; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y + 2); g.stroke(); }
  if (rubber) {
    const s = g.createLinearGradient(0, 0, 128, 0);
    s.addColorStop(0.3, 'rgba(12,12,12,0)'); s.addColorStop(0.5, 'rgba(12,12,12,.38)'); s.addColorStop(0.7, 'rgba(12,12,12,0)');
    g.fillStyle = s; g.fillRect(0, 0, 128, 512);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 8;
  return t;
}

function numberTexture(text: string) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e9e9e4';
  g.font = '700 230px "Arial Narrow", Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 140, 230);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function lights(points: number[], colors: number[], size: number) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  g.setAttribute('tint', new BufferAttribute(new Float32Array(colors), 3));
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { size: { value: size }, scale: { value: 1 } },
    vertexShader: `attribute vec3 tint; varying vec3 c; uniform float size, scale; varying float f;
      void main(){ c = tint; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float d = -mv.z; f = exp(-d / 16000.0);
        gl_PointSize = clamp(size * scale * 900.0 / d, 1.6 * scale, 11.0 * scale);
        gl_Position = projectionMatrix * mv; gl_Position.z -= 0.0002 * gl_Position.w; }`,
    fragmentShader: `varying vec3 c; varying float f;
      void main(){ float r = length(gl_PointCoord - .5) * 2.0;
        gl_FragColor = vec4(c * (smoothstep(1., .1, r) * 1.3) * f, 1.0); }`,
  });
  const p = new Points(g, m);
  p.frustumCulled = false;
  p.renderOrder = 8;
  return p;
}

export function createAirport(detail: Texture) {
  grain = detail;
  const group = new Group();
  const lambert = (color: number) => withAir(new MeshLambertMaterial({ color }));

  const base = decal(new MeshLambertMaterial({ map: asphalt(3, 44, 118, true) }), 2);
  const taxi = decal(new MeshLambertMaterial({ map: asphalt(2, 30, 128, false) }), 1);
  const apron = decal(new MeshLambertMaterial({ map: asphalt(8, 5, 150, false) }), 1);
  group.add(flat(W * 2 + 6, L * 2 + 120, base, 0, 0, 2));
  group.add(flat(20, L * 2 - 100, taxi, 150, 0, 1));
  for (const z of [-L + 70, -420, 420, L - 70]) group.add(flat(150, 22, taxi, 85, z, 1));
  group.add(flat(220, 700, apron, 265, 0, 1));

  // Painted markings
  const marks: [number, number, number, number][] = [];
  for (let z = -L + 230; z <= L - 230; z += 50) marks.push([0, z, 0.9, 30]);
  for (const end of [1, -1]) {
    for (let i = 0; i < 6; i++) for (const s of [1, -1]) marks.push([s * (3 + i * 3.4), end * (L - 24), 1.8, 32]);
    for (const s of [1, -1]) {
      marks.push([s * 9, end * RUNWAY.aimZ, 7, 48]);
      for (const [off, n] of [[-150, 3], [150, 2], [300, 1]]) {
        for (let i = 0; i < n; i++) marks.push([s * (7 + i * 3), end * (RUNWAY.aimZ - off), 1.8, 22]);
      }
    }
  }
  for (const s of [1, -1]) marks.push([s * (W - 0.6), 0, 0.9, L * 2]);
  const paint = new InstancedMesh(
    new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    decal(new MeshLambertMaterial({ color: 0xdedcd2 }), 4), marks.length);
  const m = new Matrix4(), q = new Quaternion();
  marks.forEach(([x, z, w, l], i) => paint.setMatrixAt(i, m.compose(new Vector3(x, 0.08, z), q, new Vector3(w, 1, l))));
  paint.frustumCulled = false;
  paint.renderOrder = 4;
  group.add(paint);
  for (const [text, end] of [['12', 1], ['30', -1]] as const) {
    const n = flat(15, 20, decal(new MeshLambertMaterial({ map: numberTexture(text), transparent: true }), 4), 0, end * (L - 66), 4);
    if (end < 0) n.rotation.y = Math.PI;
    group.add(n);
  }

  // Hangars, tower and terminal
  const roof = lambert(0x8d9499), wall = lambert(0xb9b4a6), dark = lambert(0x2c3136);
  for (let i = 0; i < 5; i++) {
    const z = -270 + i * 95;
    const arch = new Mesh(new CylinderGeometry(24, 24, 62, 20, 1, false, 0, Math.PI), roof);
    arch.rotation.z = Math.PI / 2; arch.rotation.y = 0;
    arch.scale.set(0.62, 1, 1);
    arch.position.set(420, 0, z);
    const door = new Mesh(new BoxGeometry(1, 11, 34), dark);
    door.position.set(389, 5.5, z);
    group.add(arch, door);
  }
  const shaft = new Mesh(new CylinderGeometry(3.4, 4.4, 30, 12), wall);
  shaft.position.set(395, 15, 235);
  const cab = new Mesh(new CylinderGeometry(7.4, 5.6, 5.5, 12), dark);
  cab.position.set(395, 32.5, 235);
  const cap = new Mesh(new CylinderGeometry(7.8, 7.8, 0.9, 12), wall);
  cap.position.set(395, 35.6, 235);
  const terminal = new Mesh(new BoxGeometry(30, 11, 110), wall);
  terminal.position.set(420, 5.5, 320);
  const glass = new Mesh(new BoxGeometry(1, 5, 104), withAir(new MeshBasicMaterial({ color: 0x33485a })));
  glass.position.set(404.6, 6, 320);
  group.add(shaft, cab, cap, terminal, glass);

  // Edge, threshold and approach lights
  const p: number[] = [], c: number[] = [];
  const add = (x: number, z: number, r: number, g: number, b: number, y = 0.5) => { p.push(x, y, z); c.push(r, g, b); };
  for (let z = -L; z <= L; z += 60) for (const s of [1, -1]) add(s * (W + 2), z, 1, 0.85, 0.55);
  for (let x = -W; x <= W; x += 4) { add(x, L + 3, 0.1, 1, 0.35); add(x, -L - 3, 1, 0.12, 0.08); }
  for (let i = 1; i <= 24; i++) for (let k = -2; k <= 2; k++) add(k * 1.4, L + 30 * i, 1, 0.95, 0.85, 1.2);
  for (let x = -15; x <= 15; x += 2.5) add(x, L + 300, 1, 0.95, 0.85, 1.2);
  const lamps = lights(p, c, 1.7);
  group.add(lamps);

  // PAPI: four lamps left of the runway that turn from white to red below the 3 degree slope.
  const papi = lights([-46, -40, -34, -28].flatMap((x) => [x, 1, RUNWAY.aimZ]), new Array(12).fill(1), 3.4);
  group.add(papi);
  const papiTint = papi.geometry.getAttribute('tint') as BufferAttribute;
  const slopes = [3.5, 3.17, 2.83, 2.5];

  return {
    group,
    update(eye: Vector3, pixelRatio: number) {
      const angle = Math.atan2(eye.y, Math.max(eye.z - RUNWAY.aimZ, 1)) * 180 / Math.PI;
      slopes.forEach((s, i) => (angle > s ? papiTint.setXYZ(i, 1, 0.97, 0.9) : papiTint.setXYZ(i, 1, 0.06, 0.03)));
      papiTint.needsUpdate = true;
      for (const l of [lamps, papi]) (l.material as ShaderMaterial).uniforms.scale.value = pixelRatio;
    },
  };
}
