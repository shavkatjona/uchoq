import { BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type Vector3 } from 'three';
import { groundHeight } from '../sim/terrain-height';
import { AIR, WEATHER } from './air';
import { BLOCK, TURN, local, world } from './village';

/** Middle of the streets painted in town.webp, in metres across a block; the wide street runs the other way at its edge. */
const LANES = [0, 66, 130, 194];
/** Cars live in a square this wide round the viewer; what drives out of it comes in again on the other side. */
const SPAN = 1300;

/** A car of one unit that drives towards +x: a body, a cabin that tapers, and the dark gap under it. `kind`: 0 paint, 1 glass, 2 rubber, 3 lamps in front, 4 behind */
function shape() {
  const p: number[] = [], k: number[] = [];
  const quad = (q: number[][], kind: number) => { for (const i of [0, 1, 2, 0, 2, 3]) { p.push(...q[i]); k.push(kind); } };
  const slab = (x0: number, x1: number, y0: number, y1: number, half: number, kind: number, lean = 0, top = kind, lid = half) => {
    const a = x0 + lean, b = x1 - lean;
    quad([[x0, y0, half], [x1, y0, half], [b, y1, lid], [a, y1, lid]], kind); quad([[x1, y0, -half], [x0, y0, -half], [a, y1, -lid], [b, y1, -lid]], kind);
    quad([[x1, y0, half], [x1, y0, -half], [b, y1, -lid], [b, y1, lid]], kind); quad([[x0, y0, -half], [x0, y0, half], [a, y1, lid], [a, y1, -lid]], kind);
    quad([[a, y1, lid], [b, y1, lid], [b, y1, -lid], [a, y1, -lid]], top);
  };
  slab(-0.42, 0.42, 0, 0.24, 0.44, 2); slab(-0.5, 0.5, 0.2, 0.62, 0.5, 0); slab(-0.36, 0.24, 0.62, 1, 0.46, 1, 0.09, 0, 0.38);
  for (const s of [-1, 1]) for (const e of [1, -1]) quad([[e * 0.503, 0.42, s * 0.46], [e * 0.503, 0.42, s * 0.3], [e * 0.503, 0.54, s * 0.3], [e * 0.503, 0.54, s * 0.46]], e > 0 ? 3 : 4);
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('kind', new BufferAttribute(new Float32Array(k), 1));
  return g;
}

/** Cars in the streets of the villages and on the tracks between the fields. One draw call; each stands on its own patch of shade. */
export function createTraffic(townAt: (x: number, z: number) => number) {
  const count = 300, g = shape(), at = new InstancedBufferAttribute(new Float32Array(count * 4), 4), size = new InstancedBufferAttribute(new Float32Array(count * 3), 3), tint = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
  g.setAttribute('at', at); g.setAttribute('size', size); g.setAttribute('tint', tint); g.instanceCount = count;
  let seed = 77; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  // Most cars of the valley are white; some are small vans, a few are lorries (shares by judgement).
  const cars = Array.from({ length: count }, (_, i) => {
    const what = rnd(), van = what > 0.72, lorry = what > 0.92, c = rnd(), grey = c < 0.62 ? 0.62 : c < 0.75 ? 0.30 : c < 0.86 ? 0.05 : 0;
    size.setXYZ(i, lorry ? 7.4 : van ? 3.7 : 4.4, lorry ? 2.9 : van ? 1.85 : 1.45, lorry ? 2.3 : 1.65);
    if (lorry) tint.setXYZ(i, 0.10, 0.17, 0.27); else if (grey) tint.setXYZ(i, grey, grey, grey * 0.97); else tint.setXYZ(i, ...([[0.32, 0.03, 0.02], [0.04, 0.09, 0.22], [0.20, 0.17, 0.12]][i % 3] as [number, number, number]));
    // The first ones keep to the tracks in the fields, the rest to streets, every third of these to the wide one.
    const field = i < 50, wide = !field && i % 3 === 0, way = rnd() < 0.5 ? 1 : -1;
    return { field, along: field ? rnd() < 0.5 : !wide, row: Math.floor(rnd() * 64), way, speed: (field ? 7 + 5 * rnd() : wide ? 11 + 5 * rnd() : 5 + 5 * rnd()) * way, from: rnd() * SPAN, parked: !field && !wide && rnd() < 0.35 };
  });
  const m = new ShaderMaterial({
    side: DoubleSide, uniforms: { ...WEATHER },
    vertexShader: `attribute vec4 at; attribute vec3 size, tint; attribute float kind; uniform float uNight; varying vec3 w, c, q; varying float part;
      void main(){
        q = position; part = kind; c = tint; vec3 p = position * size; p.y += 0.02;
        // At night a lamp dazzles: from far off it looks larger than it is.
        if (kind > 2.5 && uNight > 0.0) { vec3 lamp = vec3(position.x, 0.48, sign(position.z) * 0.38) * size; p = lamp + (p - lamp) * (1.0 + clamp(distance(cameraPosition, at.xyz) / 70.0, 0.0, 7.0)) + vec3(sign(position.x) * 0.1, 0.0, 0.0); } float a = cos(at.w), b = sin(at.w);
        w = at.xyz + vec3(a * p.x + b * p.z, p.y, a * p.z - b * p.x);
        gl_Position = at.y < -900.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `varying vec3 w, c, q; varying float part;
      ${AIR}
      void main(){
        vec3 ray = w - cameraPosition, n = normalize(cross(dFdx(ray), dFdy(ray))); if (dot(n, ray) > 0.0) n = -n;
        vec3 v = normalize(ray), r = reflect(v, n), base = part < 0.5 ? c : part < 1.5 ? vec3(0.02, 0.024, 0.028) : part < 2.5 ? vec3(0.018) : part < 3.5 ? vec3(0.6) : vec3(0.25, 0.02, 0.015);
        float shine = part < 1.5 ? 0.06 + 0.5 * pow(1.0 - max(dot(-v, n), 0.0), 4.0) : 0.0;
        vec3 o = base * (vec3(1.0, 0.92, 0.79) * max(dot(n, SUN), 0.0) * 1.6 * (1.0 - uRain) + vec3(0.42, 0.50, 0.60) * (0.62 + 0.38 * n.y)) + (r.y > 0.0 ? skyColor(r) : vec3(0.12, 0.11, 0.08)) * shine;
        vec3 lamp = part > 3.5 ? vec3(0.55, 0.02, 0.01) : part > 2.5 ? vec3(2.4, 2.1, 1.6) : vec3(0.0);
        gl_FragColor = vec4(air(o, ray, cameraPosition.y) + veil(lamp, ray, cameraPosition.y) * max(uNight, 0.4 * uRain + 0.5 * uFog), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(g, m); mesh.frustumCulled = false;
  const wrap = (a: number, middle: number) => { const d = a - middle; return middle + d - Math.round(d / SPAN) * SPAN; };
  return {
    mesh,
    update(eye: Vector3, time: number) {
      mesh.visible = eye.y - groundHeight(eye.x, eye.z) < 600;
      if (!mesh.visible) return;
      const [eu, ev] = local(eye.x, eye.z);
      cars.forEach((car, i) => {
        const far = car.from + (car.parked ? 0 : car.speed * time), long = wrap(far, car.along ? eu : ev);
        // Which street: those that lie in the square now, taken in turn
        const pitch = car.field ? (car.along ? 320 : 200) : car.along ? BLOCK / 4 : BLOCK, rows = Math.round(SPAN / pitch), centre = Math.round((car.along ? ev : eu) / pitch), row = centre + (((car.row - centre) % rows) + rows) % rows - Math.floor(rows / 2);
        const across = car.field || !car.along ? row * pitch : Math.floor(row / 4) * BLOCK + LANES[((row % 4) + 4) % 4], side = (car.field ? 0 : car.parked ? 2.6 : car.along ? 1.3 : 2) * car.way;
        // Everybody keeps to the right.
        const [u, v] = car.along ? [long, across + side] : [across - side, long], [x, z] = world(u, v), here = townAt(x, z);
        const off = car.field ? here > 0.2 || Math.max(Math.abs(x), Math.abs(z)) > 21_000 || Math.abs(groundHeight(x + 30, z) - groundHeight(x, z)) > 1 || (Math.abs(x) < 800 && Math.abs(z) < 2600) : here < 0.36;
        at.setXYZW(i, x, off ? -1000 : groundHeight(x, z), z, TURN + (car.along ? (car.way > 0 ? 0 : Math.PI) : (car.way > 0 ? -1 : 1) * Math.PI / 2));
      });
      at.needsUpdate = true;
    },
  };
}
