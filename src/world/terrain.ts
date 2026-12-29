import {
  BufferAttribute, BufferGeometry, Color, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh,
  Matrix4, Mesh, MeshLambertMaterial, Quaternion, ShaderMaterial, Vector3,
} from 'three';
import type { Assets } from '../assets';
import { groundHeight } from '../sim/terrain-height';
import { AIR, withAir } from './air';

const NEAR = 20_480, MID = 49_152, FAR = 102_400;

/** One square of ground, cut into blocks so that the ones behind the pilot are skipped. */
function ground(span: number, cells: number, blocks: number, hole: number, material: ShaderMaterial) {
  const group = new Group();
  const size = cells / blocks, n = size + 1, step = span / cells;
  const index = new Uint16Array(size * size * 6);
  for (let j = 0, k = 0; j < size; j++) {
    for (let i = 0; i < size; i++, k += 6) {
      const a = j * n + i;
      index.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], k);
    }
  }
  const shared = new BufferAttribute(index, 1);
  const v = new Vector3();
  for (let bj = 0; bj < blocks; bj++) {
    for (let bi = 0; bi < blocks; bi++) {
      const x0 = bi * size * step - span / 2, z0 = bj * size * step - span / 2;
      const inside = Math.max(Math.abs(x0), Math.abs(z0), Math.abs(x0 + size * step), Math.abs(z0 + size * step));
      if (inside <= hole - 400) continue;
      const pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3);
      for (let j = 0, k = 0; j < n; j++) {
        for (let i = 0; i < n; i++, k += 3) {
          const x = x0 + i * step, z = z0 + j * step;
          // Under the finer square this one dips away, so the two never fight for a pixel.
          const dip = Math.max(Math.abs(x), Math.abs(z)) < hole - 250 ? 90 : 0;
          pos[k] = x; pos[k + 1] = groundHeight(x, z) - dip; pos[k + 2] = z;
          v.set(groundHeight(x - step, z) - groundHeight(x + step, z), 2 * step,
            groundHeight(x, z - step) - groundHeight(x, z + step)).normalize();
          nor[k] = v.x; nor[k + 1] = v.y; nor[k + 2] = v.z;
        }
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(pos, 3));
      g.setAttribute('normal', new BufferAttribute(nor, 3));
      g.setIndex(shared);
      g.computeBoundingSphere();
      const mesh = new Mesh(g, material);
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
  }
  return group;
}

function groundMaterial(a: Assets) {
  return new ShaderMaterial({
    uniforms: { near: { value: a.near }, mid: { value: a.mid }, far: { value: a.far }, detail: { value: a.detail } },
    vertexShader: `varying vec3 w, nrm;
      void main(){ w = position; nrm = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 w, nrm;
      uniform sampler2D near, mid, far, detail;
      ${AIR}
      void main(){
        vec2 p = w.xz;
        vec3 ray = w - cameraPosition;
        float d = length(ray), m = max(abs(p.x), abs(p.y));
        vec3 c = texture2D(far, p / ${FAR.toFixed(1)} + 0.5).rgb;
        c = mix(texture2D(mid, p / ${MID.toFixed(1)} + 0.5).rgb, c, smoothstep(20500.0, 24000.0, m));
        c = mix(texture2D(near, p / ${NEAR.toFixed(1)} + 0.5).rgb, c, smoothstep(8600.0, 10100.0, m));

        // The satellite sees 10 m per pixel. Closer than that, grain, clumps and soil are added at three scales.
        vec3 a1 = texture2D(detail, p / 7.0).rgb - 0.5;
        vec3 a2 = texture2D(detail, p.yx / 53.0 + 0.3).rgb - 0.5;
        vec3 a3 = texture2D(detail, p / 390.0).rgb - 0.5;
        vec3 a4 = texture2D(detail, p.yx / 3100.0).rgb - 0.5;
        float f1 = exp(-d / 160.0), f2 = exp(-d / 2400.0), f3 = exp(-d / 7000.0);

        // Sunlit roofs and bare soil come out of the satellite picture too white.
        c /= 1.0 + 1.5 * max(dot(c, vec3(0.3, 0.6, 0.1)) - 0.16, 0.0);

        // Mown grass around the runway
        vec2 q = max(abs(p) - vec2(330.0, 1750.0), 0.0);
        float lawn = 1.0 - smoothstep(0.0, 140.0, length(q) + 190.0 * a3.g + 90.0 * a2.g);
        vec3 grass = mix(vec3(0.105,0.125,0.036), vec3(0.19,0.165,0.075), clamp(0.42 + 1.5 * a3.g + 1.0 * a2.b, 0.0, 1.0));
        c = mix(c, grass, lawn * 0.92);

        float slope = 1.0 - normalize(nrm).y;
        float grain = a1.r * 1.3 * f1 + (a1.g * 0.5) * f1 + (a2.g + a2.r) * 0.95 * f2 + a3.b * 0.55 * f3;
        grain += a4.b * 0.5 * smoothstep(0.02, 0.2, slope) + a3.b * 0.8 * smoothstep(0.03, 0.2, slope) * exp(-d / 20000.0);
        c *= clamp(1.0 + grain, 0.3, 2.0);
        c = mix(c, c * vec3(0.93, 1.05, 0.86), clamp(a2.b * 2.0 * f2, -0.5, 0.5));

        // Most of the shading is in the picture already, so the sun only adds a little shape.
        float sunny = clamp(dot(normalize(nrm), SUN), 0.0, 1.0);
        c *= vec3(1.0,0.93,0.82) * 0.98 * mix(0.6, 1.34, sunny * 1.05) + vec3(0.07,0.10,0.15);
        c *= 1.0 - 0.22 * smoothstep(0.02, 0.16, a4.g) * step(m, 30000.0);
        gl_FragColor = vec4(air(c, ray, cameraPosition.y), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function random(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Every tree is a picture that turns to the viewer; all of them are one draw call. */
function trees(a: Assets) {
  const list = a.world.trees, count = list.length / 3;
  const at = new Float32Array(count * 4), look = new Float32Array(count * 4);
  const rnd = random(3);
  const c = new Color();
  for (let i = 0; i < count; i++) {
    const [x, z, rgb] = [list[i * 3], list[i * 3 + 1], list[i * 3 + 2]];
    const kind = Math.floor(rnd() * 4);
    const h = kind === 3 ? 14 + rnd() * 9 : 7 + rnd() * 7;
    at.set([x, groundHeight(x, z) - 0.3, z, h], i * 4);
    c.setHex(rgb);
    const lum = (c.r + c.g + c.b) / 3 + 0.004;
    const k = (0.75 + 0.45 * rnd()) / lum;
    look.set([0.6 + 0.4 * c.r * k, 0.62 + 0.38 * c.g * k, 0.6 + 0.4 * c.b * k, kind + (rnd() < 0.5 ? 0 : 10)], i * 4);
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0]), 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  g.setAttribute('at', new InstancedBufferAttribute(at, 4));
  g.setAttribute('look', new InstancedBufferAttribute(look, 4));
  g.instanceCount = count;
  const m = new ShaderMaterial({
    uniforms: { sheet: { value: a.trees } },
    vertexShader: `attribute vec4 at, look; varying vec2 u; varying vec3 tint, w;
      void main(){
        vec2 to = normalize(cameraPosition.xz - at.xz);
        float kind = mod(look.w, 10.0), x = look.w >= 10.0 ? -position.x : position.x;
        u = vec2((kind + x + 0.5) * 0.25, 1.0 - position.y);
        tint = look.rgb;
        w = at.xyz + vec3(to.y, 0.0, -to.x) * position.x * at.w + vec3(0.0, position.y * at.w, 0.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        if (distance(cameraPosition, at.xyz) > 5200.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `varying vec2 u; varying vec3 tint, w; uniform sampler2D sheet;
      ${AIR}
      void main(){
        vec4 t = texture2D(sheet, u);
        if (t.a < 0.42) discard;
        vec3 c = t.rgb * tint * 0.95 * vec3(1.0, 1.02, 0.9);
        c = mix(c, vec3(0.075, 0.095, 0.045), smoothstep(1500.0, 4500.0, distance(w, cameraPosition)) * 0.8);
        gl_FragColor = vec4(air(c, w - cameraPosition, cameraPosition.y), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}

/** Walls with a pitched roof, one unit in size. */
function houseShape() {
  const p: number[] = [], c: number[] = [];
  const quad = (q: number[][], tone: number[]) => {
    for (const i of [0, 1, 2, 0, 2, 3]) { p.push(...q[i]); c.push(...tone); }
  };
  const wall = [1, 0.97, 0.9], roof = [0.62, 0.58, 0.55];
  const h = 0.62, s = 0.5, o = 0.56;
  quad([[-s, 0, s], [s, 0, s], [s, h, s], [-s, h, s]], wall);
  quad([[s, 0, -s], [-s, 0, -s], [-s, h, -s], [s, h, -s]], wall);
  quad([[s, 0, s], [s, 0, -s], [s, h, -s], [s, h, s]], wall);
  quad([[-s, 0, -s], [-s, 0, s], [-s, h, s], [-s, h, -s]], wall);
  quad([[-s, h, s], [s, h, s], [s, 1, 0], [-s, 1, 0]], wall);
  quad([[-o, h - 0.04, o], [o, h - 0.04, o], [o, 1, 0], [-o, 1, 0]], roof);
  quad([[o, h - 0.04, -o], [-o, h - 0.04, -o], [-o, 1, 0], [o, 1, 0]], roof);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
  g.computeVertexNormals();
  return g;
}

function houses(a: Assets) {
  const list = a.world.houses, count = list.length / 3;
  const mesh = new InstancedMesh(houseShape(), withAir(new MeshLambertMaterial({ vertexColors: true })), count);
  const rnd = random(9);
  const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), p = new Vector3(), s = new Vector3(), c = new Color();
  for (let i = 0; i < count; i++) {
    const [x, z] = [list[i * 3], list[i * 3 + 1]];
    q.setFromAxisAngle(up, 0.42 + (rnd() < 0.5 ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.12);
    p.set(x, groundHeight(x, z) - 0.4, z);
    s.set(9 + rnd() * 9, 4.6 + rnd() * 2.6, 7 + rnd() * 4);
    mesh.setMatrixAt(i, m.compose(p, q, s));
    c.setHex(list[i * 3 + 2]);
    const k = 0.42 / ((c.r + c.g + c.b) / 3 + 0.05);
    mesh.setColorAt(i, c.multiplyScalar(k * (0.7 + 0.5 * rnd())));
  }
  mesh.frustumCulled = false;
  return mesh;
}

export function createTerrain(a: Assets) {
  const group = new Group();
  const material = groundMaterial(a);
  group.add(ground(FAR, 512, 16, NEAR / 2, material), ground(NEAR, 256, 8, 0, material), trees(a), houses(a));
  return group;
}
