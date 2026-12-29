import {
  BufferAttribute, BufferGeometry, Color, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh,
  Matrix4, Mesh, MeshLambertMaterial, Quaternion, ShaderMaterial, Vector3,
} from 'three';
import type { Assets } from '../assets';
import { groundHeight } from '../sim/terrain-height';
import { AIR, withAir } from './air';
import town from './town.json';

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
    uniforms: { near: { value: a.near }, mid: { value: a.mid }, far: { value: a.far }, detail: { value: a.detail }, land: { value: a.land }, town: { value: a.town }, field: { value: a.field } },
    vertexShader: `varying vec3 w, nrm;
      void main(){ w = position; nrm = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 w, nrm;
      uniform sampler2D near, mid, far, detail, land, town, field;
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

        // Flying low: the satellite's blur gives way to painted streets and roofs, or to crop rows and tracks.
        float plain = (1.0 - lawn) * (1.0 - smoothstep(22000.0, 24000.0, m));
        vec2 q2 = vec2(${COS.toFixed(6)} * p.x - ${SIN.toFixed(6)} * p.y, ${SIN.toFixed(6)} * p.x + ${COS.toFixed(6)} * p.y);
        float built = smoothstep(0.25, 0.42, texture2D(land, p / ${MID.toFixed(1)} + 0.5).r) * plain;
        float close = exp(-d / 1500.0);
        float light = dot(c, vec3(0.3, 0.6, 0.1));
        vec3 street = texture2D(town, q2 / ${BLOCK.toFixed(1)}).rgb * clamp(0.55 + light * 2.2, 0.6, 1.25);
        // Fields of 200 by 320 m, some sown across the others, with a dirt track between them
        vec2 cell = floor(q2 / vec2(200.0, 320.0)), in2 = q2 - cell * vec2(200.0, 320.0);
        float pick = fract(sin(dot(cell, vec2(12.7, 78.2))) * 437.5);
        // Every strip of a field has one crop: the colour the satellite saw in its middle, with a clean border.
        float strips = 1.0 + floor(pick * 3.99), strip = floor(in2.x / 200.0 * strips);
        vec2 mid2 = (cell + vec2((strip + 0.5) / strips, 0.5)) * vec2(200.0, 320.0);
        vec2 at = vec2(${COS.toFixed(6)} * mid2.x + ${SIN.toFixed(6)} * mid2.y, -${SIN.toFixed(6)} * mid2.x + ${COS.toFixed(6)} * mid2.y);
        vec3 soft = mix(textureLod(near, at / ${NEAR.toFixed(1)} + 0.5, 2.5).rgb, textureLod(mid, at / ${MID.toFixed(1)} + 0.5, 1.5).rgb, step(9800.0, max(abs(at.x), abs(at.y))));
        soft /= 1.0 + 2.2 * max(dot(soft, vec3(0.3, 0.6, 0.1)) - 0.12, 0.0);
        float sown = fract(pick * 31.0 + strip * 0.37);
        vec3 kind = sown < 0.3 ? vec3(0.085, 0.135, 0.035) : sown < 0.5 ? vec3(0.14, 0.17, 0.05) : sown < 0.72 ? vec3(0.20, 0.135, 0.08) : sown < 0.88 ? vec3(0.30, 0.24, 0.13) : vec3(0.045, 0.075, 0.025);
        soft = mix(soft * (0.8 + 0.4 * fract(sown * 9.0)), kind, 0.6);
        vec3 crop = texture2D(field, (pick < 0.5 ? q2 : q2.yx) / 128.0).rgb;
        float rows = (crop.r - 0.45) * (0.25 + 0.5 * fract(pick * 7.0)) * exp(-d / 420.0) + (crop.g - 0.5) * 1.3 + (crop.b - 0.5) * 0.9;
        vec2 rim = min(in2, vec2(200.0, 320.0) - in2);
        float edge = min(rim.x, rim.y) + a2.r * 1.5;
        float track = (1.0 - smoothstep(1.8, 2.6, edge)) * (1.0 - 0.6 * smoothstep(0.45, 0.3, edge)), verge = smoothstep(2.4, 3.2, edge) * (1.0 - smoothstep(4.5, 7.0, edge));
        float flat_ = plain * (1.0 - built) * (1.0 - smoothstep(0.012, 0.05, slope));
        vec3 farm = mix(c, mix(soft, c, 0.18), flat_) * (1.0 + rows * (0.4 + 0.6 * flat_));
        farm = mix(farm, vec3(0.30, 0.245, 0.165) * (0.8 + crop.g * 0.4), track * flat_ * 0.8);
        farm = mix(farm, vec3(0.075, 0.095, 0.035) * (0.6 + crop.g), verge * flat_ * 0.7);
        c = mix(c, farm, (1.0 - built) * plain * smoothstep(0.1, 0.6, exp(-d / 3200.0)));
        c = mix(c, street, built * smoothstep(0.12, 0.5, close));
        float grain = a1.r * 1.3 * f1 + (a1.g * 0.5) * f1 + (a2.g + a2.r) * 0.95 * f2 + a3.b * 0.55 * f3;
        grain += a4.b * 0.5 * smoothstep(0.02, 0.2, slope) + a3.b * 0.8 * smoothstep(0.03, 0.2, slope) * exp(-d / 20000.0);
        c *= clamp(1.0 + grain * (1.0 - 0.75 * built * smoothstep(0.12, 0.5, close)), 0.3, 2.0);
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

/** Lone trees and bushes round the viewer. Flying low, they are what rushes past. */
function bushes(a: Assets, townAt: (x: number, z: number) => number) {
  // Whole numbers of fields fit in the box, so that rows of poplars always stand along a track.
  const count = 2200, reach = 1300, wide = 13 * 200, long = 8 * 320;
  const rnd = random(17), home = Array.from({ length: count }, (_, i) => {
    if (i % 5 > 2) return [rnd() * wide, rnd() * long, 0];
    const row = Math.floor(i / 5 / 13), step = (Math.floor(i / 5) % 13) * 3 + i % 5;
    return row % 2 ? [(row * 5 % 13) * 200 + 5, (row * 3 % 8) * 320 + 20 + step * 7.4, 1] : [(row * 7 % 13) * 200 + 8 + step * 4.9, (row * 5 % 8) * 320 + 5, 1];
  });
  const at = new Float32Array(count * 4).fill(1e6), look = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const k = 0.75 + 0.35 * rnd();
    look.set([k * 0.95, k, k * 0.8, (home[i][2] ? 3 : Math.floor(rnd() * 3)) + (rnd() < 0.5 ? 0 : 10)], i * 4);
  }
  const mesh = plants(a, at, look, reach), places = mesh.geometry.getAttribute('at');
  const spot = new Float64Array(count).fill(NaN);
  return {
    mesh,
    update(eye: Vector3) {
      mesh.visible = eye.y - groundHeight(eye.x, eye.z) < reach;
      if (!mesh.visible) return;
      const [eu, ev] = local(eye.x, eye.z);
      let moved = false;
      for (let i = 0; i < count; i++) {
        const [hu, hv, poplar] = home[i];
        const nu = Math.round((eu - hu) / wide), nv = Math.round((ev - hv) / long), key = nu * 1000 + nv;
        if (spot[i] === key) continue;
        spot[i] = key;
        const [x, z] = world(hu + nu * wide, hv + nv * long);
        const bare = (Math.abs(x) < 460 && Math.abs(z) < 2600) || townAt(x, z) > 0.35 || (poplar && Math.abs(groundHeight(x + 40, z) - groundHeight(x, z)) > 2.5);
        at[i * 4] = x; at[i * 4 + 2] = z; at[i * 4 + 3] = bare ? 0 : (poplar ? 10 : 4) + (i * 7919 % 100) / 100 * 7;
        at[i * 4 + 1] = groundHeight(x, z) - 0.3;
        moved = true;
      }
      if (moved) places.needsUpdate = true;
    },
  };
}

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
  return plants(a, at, look, 5200);
}

/** Every tree is a picture that turns to the viewer; all of them are one draw call. */
function plants(a: Assets, at: Float32Array, look: Float32Array, reach: number) {
  const count = at.length / 4;
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0]), 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  g.setAttribute('at', new InstancedBufferAttribute(at, 4));
  g.setAttribute('look', new InstancedBufferAttribute(look, 4));
  g.instanceCount = count;
  const m = new ShaderMaterial({
    uniforms: { sheet: { value: a.trees }, reach: { value: reach } },
    vertexShader: `attribute vec4 at, look; uniform float reach; varying vec2 u; varying vec3 tint, w;
      void main(){
        vec2 to = normalize(cameraPosition.xz - at.xz);
        float kind = mod(look.w, 10.0), x = look.w >= 10.0 ? -position.x : position.x;
        u = vec2((kind + x + 0.5) * 0.25, 1.0 - position.y);
        tint = look.rgb;
        float away = distance(cameraPosition, at.xyz), size = at.w * (1.0 - smoothstep(reach * 0.8, reach, away));
        w = at.xyz + vec3(to.y, 0.0, -to.x) * position.x * size + vec3(0.0, position.y * size, 0.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        if (away > reach) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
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

/** The houses painted in town.webp, standing on their painted roofs in the blocks round the viewer. */
function houses(townAt: (x: number, z: number) => number) {
  const list = town as number[], each = list.length / 6, reach = 2, count = each * (2 * reach + 2) ** 2;
  const mesh = new InstancedMesh(houseShape(), withAir(new MeshLambertMaterial({ vertexColors: true })), count);
  const m = new Matrix4(), q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), TURN), p = new Vector3(), s = new Vector3(), c = new Color();
  mesh.setColorAt(0, c);
  mesh.frustumCulled = false;
  let last = NaN;
  return {
    mesh,
    update(eye: Vector3) {
      mesh.visible = eye.y - groundHeight(eye.x, eye.z) < 700;
      if (!mesh.visible) return;
      const [u, v] = local(eye.x, eye.z), ci = Math.round(u / BLOCK), cj = Math.round(v / BLOCK);
      if (last === ci * 10_000 + cj) return;
      last = ci * 10_000 + cj;
      let n = 0;
      for (let i = ci - reach - 1; i <= ci + reach; i++) for (let j = cj - reach - 1; j <= cj + reach; j++) {
        const [mx, mz] = world((i + 0.5) * BLOCK, (j + 0.5) * BLOCK);
        if (townAt(mx, mz) + townAt(mx + 90, mz) + townAt(mx - 90, mz) + townAt(mx, mz + 90) + townAt(mx, mz - 90) < 0.3) continue;
        for (let k = 0; k < list.length; k += 6) {
          const [x, z] = world(i * BLOCK + list[k], j * BLOCK + list[k + 1]);
          if (townAt(x, z) < 0.34) continue;
          p.set(x, groundHeight(x, z) - 0.3, z);
          mesh.setMatrixAt(n, m.compose(p, q, s.set(list[k + 2], list[k + 4] + 0.3, list[k + 3])));
          mesh.setColorAt(n++, c.setHex(list[k + 5]).multiplyScalar(1.5));
        }
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
    },
  };
}

/** Streets and field tracks run along the real fields, which lie askew to the runway. */
const TURN = 0.42, BLOCK = 256, COS = Math.cos(TURN), SIN = Math.sin(TURN);
const local = (x: number, z: number) => [COS * x - SIN * z, SIN * x + COS * z] as const;
const world = (u: number, v: number) => [COS * u + SIN * v, -SIN * u + COS * v] as const;

/** Reads the map of towns, so that houses stand where the ground shows streets. */
function townMap(a: Assets) {
  const image = a.land.image as HTMLImageElement, n = image.width;
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(image, 0, 0);
  const data = g.getImageData(0, 0, n, n).data;
  return (x: number, z: number) => {
    const i = Math.floor((x / MID + 0.5) * n), j = Math.floor((z / MID + 0.5) * n);
    return i < 0 || j < 0 || i >= n || j >= n || (Math.abs(x) < 500 && Math.abs(z) < 2100) ? 0 : data[(j * n + i) * 4] / 255;
  };
}

export function createTerrain(a: Assets) {
  const group = new Group();
  const material = groundMaterial(a);
  const townAt = townMap(a), close = bushes(a, townAt), homes = houses(townAt);
  group.add(ground(FAR, 512, 16, NEAR / 2, material), ground(NEAR, 256, 8, 0, material), trees(a), homes.mesh, close.mesh);
  return { group, update(eye: Vector3) { close.update(eye); homes.update(eye); } };
}
