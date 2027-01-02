import { BufferAttribute, DodecahedronGeometry, FrontSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh,  ShaderMaterial, type Vector3 } from 'three';
import { drawnHeight, groundHeight } from '../sim/terrain-height';
import { AIR, WEATHER } from './air';
import { overcast } from './sky';
import { DULL, WALLS } from './village';

/** A boulder: a ball of few faces, pushed in and out so that it gets flat sides and corners */
function boulder() {
  const ball = new DodecahedronGeometry(1, 0), p = ball.getAttribute('position'), out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.92 + 0.17 * Math.sin(x * 5.1 + 1) * Math.cos(z * 4.3 + y) + 0.13 * Math.sin(y * 6.3 + x * 3.9 + 2);
    out.set([x * k, Math.min(y * k, 0.74 + 0.2 * x), z * k], i * 3);
  }
  const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(out, 3));
  return g;
}

/** Where a stone lies: half sunk in the slope, turned and squeezed in its own way. `lie`: the slope's way up, x and z */
const LIES = `attribute vec4 at; attribute vec3 lie;
  float chance(float n){ return fract(sin(n * 91.7 + at.x * 0.31 + at.z * 0.17) * 4375.5); }
  vec3 up_(){ return normalize(vec3(lie.x, 1.0, lie.y)); }
  vec3 laid(float far){
    float a = 6.2831 * chance(1.0), c = cos(a), s = sin(a), away = distance(cameraPosition, at.xyz), grow = at.w * smoothstep(far, far * 0.75, away);
    vec3 q = position * vec3(1.0 + 0.7 * chance(2.0), 0.55 + 0.75 * chance(3.0), 0.8 + 0.3 * chance(4.0)); q.x += 0.45 * q.y * (chance(5.0) - 0.3);
    q = vec3(c * q.x + s * q.z, q.y, c * q.z - s * q.x);
    vec3 n = up_(), t = normalize(vec3(n.y, -n.x, 0.0)), b = cross(t, n);
    return (t * q.x + n * (q.y + 0.18) + b * q.z) * grow;
  }`;

/** Crags and fallen stones on the high slopes, where the turf is thin. Flying low they show how high and how steep a slope is. */
export function createRocks(free: (x: number, z: number) => boolean) {
  const SIDE = 1900, REACH = 940, COUNT = 1500, home: number[] = [];
  let seed = 41; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  // Heaps: one great rock that has come apart, its pieces strewn round it
  for (let i = 0, u = 0, v = 0, big = 0; i < COUNT; i++) {
    const n = i % 9; if (!n) { u = rnd() * SIDE; v = rnd() * SIDE; big = 3 + 7 * rnd() * rnd(); home.push(u, v, big); continue; }
    const a = rnd() * 6.283, r = big * (0.6 + 4 * rnd() * rnd()); home.push(u + Math.cos(a) * r, v + Math.sin(a) * r, big * (0.10 + 0.6 * rnd() * rnd()));
  }
  const at = new Float32Array(COUNT * 4).fill(1e6), lie = new Float32Array(COUNT * 3), spot = new Float64Array(COUNT).fill(NaN), g = boulder();
  const places = new InstancedBufferAttribute(at, 4), slopes = new InstancedBufferAttribute(lie, 3); g.setAttribute('at', places); g.setAttribute('lie', slopes); g.instanceCount = 0;
  const stone = new Mesh(g, new ShaderMaterial({
    uniforms: { ...WEATHER, ...overcast() },
    vertexShader: `${DULL} ${LIES} varying vec3 w, q; flat varying float own;
      void main(){ vec3 p = laid(${REACH.toFixed(1)}); w = at.xyz + p; q = p; own = chance(6.0); dull = overcast(at.xyz); gl_Position = at.w > 0.0 ? projectionMatrix * viewMatrix * vec4(w, 1.0) : vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: `varying vec3 w, q; flat varying float own; ${AIR}${WALLS}
      void main(){
        vec3 ray = w - cameraPosition, n = normalize(cross(dFdx(ray), dFdy(ray))); if (dot(n, ray) > 0.0) n = -n;
        float px = max(length(dFdx(q)), length(dFdy(q))), fine = smoothstep(0.5, 0.1, px);
        // Cracks and layers, lichen on the upper side, damp and dark where it goes into the earth
        float grain = mix(0.5, puffs(vec2(q.x + q.z, q.y * 2.0) * 1.9 + own * 30.0), fine), crack = mix(0.5, puffs(vec2(q.x - q.z * 0.6, q.y * 0.7) * 5.1 + own * 70.0), smoothstep(0.2, 0.04, px));
        vec3 c = mix(vec3(0.19, 0.172, 0.15), vec3(0.30, 0.265, 0.22), own) * (0.62 + 0.45 * grain + 0.35 * crack);
        c = mix(c, vec3(0.17, 0.175, 0.095), 0.35 * smoothstep(0.55, 0.9, n.y) * smoothstep(0.45, 0.7, grain));
        c *= mix(vec3(1.0), vec3(0.74), uRain);
        gl_FragColor = vec4(air(lit(c, n, 1.0), ray, cameraPosition.y), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  // Their shadows, thrown along the sun on to the slope they lie on
  const shade = new Mesh(g, new ShaderMaterial({
    transparent: true, depthWrite: false, side: FrontSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -200, uniforms: { ...WEATHER },
    vertexShader: `${LIES} uniform vec3 uSun; varying float fade;
      void main(){
        vec3 p = laid(${REACH.toFixed(1)}), n = up_(); float h = max(dot(p, n), 0.0), low = max(dot(uSun, n), 0.14);
        p += n * (h - dot(p, n)) - uSun * h / low; fade = smoothstep(0.02, 0.12, dot(uSun, n));
        gl_Position = at.w > 0.0 ? projectionMatrix * viewMatrix * vec4(at.xyz + p + n * 0.12, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: 'varying float fade; uniform float uRain, uFog, uNight; void main(){ gl_FragColor = vec4(0.012, 0.018, 0.030, 0.5 * fade * (1.0 - uRain) * (1.0 - uFog) * (1.0 - 0.7 * uNight)); }',
  }));
  stone.frustumCulled = shade.frustumCulled = false; shade.renderOrder = 2;
  const group = new Group(); group.add(stone, shade); group.visible = false;
  return {
    group,
    update(eye: Vector3) {
      const ground = groundHeight(eye.x, eye.z);
      group.visible = eye.y - ground < 900 && eye.y > 900;
      if (!group.visible) return;
      let moved = false;
      for (let i = 0; i < COUNT; i++) {
        const nu = Math.round((eye.x - home[i * 3]) / SIDE), nv = Math.round((eye.z - home[i * 3 + 1]) / SIDE), key = nu * 1000 + nv;
        if (spot[i] === key) continue;
        spot[i] = key; moved = true;
        const x = home[i * 3] + nu * SIDE, z = home[i * 3 + 1] + nv * SIDE, y = drawnHeight(x, z), sx = (drawnHeight(x - 12, z) - drawnHeight(x + 12, z)) / 24, sz = (drawnHeight(x, z - 12) - drawnHeight(x, z + 12)) / 24, steep = Math.hypot(sx, sz);
        // The higher and the steeper, the more of them; none on a meadow
        const chance = Math.min(Math.max((y - 1050) / 600, 0), 1) * Math.min(Math.max((steep - 0.1) / 0.25, 0.12), 1);
        at.set([x, y, z, chance > ((Math.floor(i / 9) * 7919) % 100) / 100 && free(x, z) ? home[i * 3 + 2] * (0.6 + 0.6 * chance) : 0], i * 4); lie.set([sx, sz, 0], i * 3);
      }
      if (moved) { places.needsUpdate = slopes.needsUpdate = true; g.instanceCount = COUNT; }
    },
  };
}
