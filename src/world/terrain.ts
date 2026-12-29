import {
  BufferAttribute, BufferGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial,
  ConeGeometry, BoxGeometry, Color, Quaternion, Vector3,
} from 'three';
import { groundHeight } from '../sim/terrain-height';

function patch(size: number, cells: number, sink: (x: number, z: number) => number) {
  const n = cells + 1;
  const pos = new Float32Array(n * n * 3);
  const nor = new Float32Array(n * n * 3);
  const step = size / cells;
  const e = step * 0.5;
  const v = new Vector3();
  for (let j = 0, k = 0; j < n; j++) {
    for (let i = 0; i < n; i++, k += 3) {
      const x = i * step - size / 2, z = j * step - size / 2;
      pos[k] = x;
      pos[k + 1] = groundHeight(x, z) - sink(x, z);
      pos[k + 2] = z;
      v.set(groundHeight(x - e, z) - groundHeight(x + e, z), 2 * e,
        groundHeight(x, z - e) - groundHeight(x, z + e)).normalize();
      nor[k] = v.x; nor[k + 1] = v.y; nor[k + 2] = v.z;
    }
  }
  const index = new Uint32Array(cells * cells * 6);
  for (let j = 0, k = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const a = j * n + i;
      index.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], k);
      k += 6;
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setIndex(new BufferAttribute(index, 1));
  return g;
}

/** Fields, steppe, rock and snow are painted per pixel, so the mesh can stay coarse. */
function groundMaterial() {
  const m = new MeshLambertMaterial();
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vGN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vGN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vW; varying vec3 vGN;
        float h2(vec2 p){ p = mod(p, 289.0); return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }`)
      .replace('#include <color_fragment>', `
        vec2 p = vW.xz;
        float dist = length(vW - cameraPosition);
        float near = exp(-dist / 1400.0);
        float n1 = vn(p / 700.0), n2 = vn(p / 130.0), n3 = vn(p / 23.0);
        float n4 = mix(0.5, vn(p / 2.7), near);
        float detail = 0.84 + 0.18 * n2 + 0.12 * n3 + 0.12 * n4 - 0.05;

        vec3 steppe = mix(vec3(0.30,0.27,0.15), vec3(0.20,0.24,0.10), n1);
        // A quilt of fields: skewed rows of strips with their own colour.
        vec2 q = mat2(0.97,-0.24,0.24,0.97) * p + 60.0 * vec2(n1, n1);
        float row = floor(q.y / 420.0);
        float w = 170.0 + 190.0 * h2(vec2(row, 3.0));
        vec2 cell = vec2(floor(q.x / w), row);
        vec2 f = vec2(fract(q.x / w) * w, fract(q.y / 420.0) * 420.0);
        float edge = min(min(f.x, w - f.x), min(f.y, 420.0 - f.y));
        float k = h2(cell);
        vec3 crop = k < .3 ? vec3(0.13,0.21,0.06) : k < .55 ? vec3(0.36,0.30,0.13)
                  : k < .75 ? vec3(0.20,0.26,0.09) : k < .9 ? vec3(0.27,0.19,0.12) : vec3(0.45,0.38,0.19);
        crop *= 0.94 + 0.12 * step(0.5, fract(q.x / 14.0)) * near;
        crop = mix(vec3(0.17,0.17,0.09), crop, smoothstep(3.0, 9.0 + dist * 0.004, edge));
        float farm = smoothstep(260.0, 60.0, vW.y) * smoothstep(0.35, 0.5, vn(p / 3600.0 + 9.0))
                   * smoothstep(320.0, 520.0, abs(p.x)) ;
        vec3 col = mix(steppe, crop, farm);
        col = mix(col, vec3(0.19,0.25,0.10), smoothstep(330.0, 200.0, abs(p.x)) * smoothstep(2100.0, 1900.0, abs(p.y)));

        float slope = 1.0 - normalize(vGN).y;
        vec3 rock = mix(vec3(0.27,0.23,0.20), vec3(0.40,0.36,0.32), n2);
        rock *= 0.8 + 0.4 * vn(vec2(vW.y / 38.0, n1 * 9.0));
        float h = vW.y + 260.0 * (n1 - 0.5) + 160.0 * (n2 - 0.5);
        col = mix(col, vec3(0.12,0.16,0.08), smoothstep(250.0, 520.0, h) * (0.4 + 0.6 * n2));
        col = mix(col, rock, max(smoothstep(0.13, 0.3, slope + 0.1 * (n3 - 0.5)), smoothstep(800.0, 1350.0, h)));
        col = mix(col, vec3(0.86,0.90,0.96), smoothstep(1500.0, 1850.0, h) * smoothstep(0.5, 0.26, slope));
        diffuseColor.rgb = col * detail;`);
  };
  return m;
}

function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function trees() {
  const count = 2600;
  const mesh = new InstancedMesh(new ConeGeometry(1, 1, 5), new MeshLambertMaterial(), count);
  const rnd = random(11);
  const m = new Matrix4(), q = new Quaternion(), s = new Vector3(), p = new Vector3(), c = new Color();
  for (let i = 0; i < count; i++) {
    let x = 0, z = 0;
    if (i < 900) {
      // Poplar rows beside the airfield
      const side = i % 2 ? 1 : -1;
      x = side * (420 + (i % 5) * 160) + rnd() * 6;
      z = -4500 + (i / 900) * 9000 + rnd() * 10;
    } else {
      const a = rnd() * Math.PI * 2, r = 600 + 5200 * rnd();
      x = Math.cos(a) * r * 0.8;
      z = Math.sin(a) * r * 1.6;
      if (Math.abs(x) < 380) x += Math.sign(x || 1) * 420;
    }
    const h = 9 + rnd() * 12;
    p.set(x, groundHeight(x, z) + h * 0.48, z);
    s.set(h * 0.24, h, h * 0.24);
    mesh.setMatrixAt(i, m.compose(p, q, s));
    mesh.setColorAt(i, c.setRGB(0.07 + rnd() * 0.05, 0.13 + rnd() * 0.07, 0.05));
  }
  return mesh;
}

function town(cx: number, cz: number, radius: number, count: number, seed: number) {
  const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshLambertMaterial(), count);
  const rnd = random(seed);
  const m = new Matrix4(), q = new Quaternion(), s = new Vector3(), p = new Vector3(), c = new Color();
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2, r = radius * Math.sqrt(rnd());
    const x = cx + Math.round(Math.cos(a) * r / 42) * 42, z = cz + Math.round(Math.sin(a) * r / 36) * 36;
    const tall = rnd() < 0.16 * (1 - r / radius);
    const h = tall ? 18 + rnd() * 22 : 4 + rnd() * 5;
    p.set(x, groundHeight(x, z) + h / 2 - 0.5, z);
    s.set(tall ? 16 : 12 + rnd() * 12, h, tall ? 34 : 11 + rnd() * 10);
    mesh.setMatrixAt(i, m.compose(p, q, s));
    const w = 0.42 + rnd() * 0.3;
    mesh.setColorAt(i, rnd() < 0.25 ? c.setRGB(0.36, 0.2, 0.14) : c.setRGB(w, w * 0.93, w * 0.82));
  }
  return mesh;
}

export function createTerrain() {
  const group = new Group();
  const material = groundMaterial();
  const inner = 22_000;
  // The far mesh dips under the near one, so the two never fight for the same pixels.
  const far = patch(120_000, 260, (x, z) => (Math.max(Math.abs(x), Math.abs(z)) < inner / 2 - 900 ? 120 : 0));
  const near = patch(inner, 240, () => 0);
  group.add(new Mesh(far, material), new Mesh(near, material));
  group.add(trees(), town(-3300, -2600, 1100, 700, 5), town(2900, 4300, 700, 320, 8));
  for (const o of group.children) {
    o.matrixAutoUpdate = false;
    o.frustumCulled = false;
  }
  return group;
}
