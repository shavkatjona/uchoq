import {
  BackSide, BufferAttribute, CanvasTexture, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial,
  SphereGeometry, Vector3, type Texture,
} from 'three';
import { AIR, SUN_DIR } from './air';

export function createSky(detail: Texture) {
  const material = new ShaderMaterial({
    side: BackSide, depthWrite: false, depthTest: false,
    uniforms: { detail: { value: detail }, winter: { value: 0 } },
    vertexShader: `varying vec3 d;
      void main(){ d = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); }`,
    fragmentShader: `varying vec3 d; uniform sampler2D detail; uniform float winter;
      ${AIR}
      void main(){
        vec3 v = normalize(d);
        vec3 c = skyColor(v);
        float mu = max(dot(v, SUN), 0.0);
        // Thin high cloud, drawn out by the wind
        vec2 p = v.xz / (max(v.y, 0.0) + 0.16);
        p = mat2(0.8, -0.6, 0.6, 0.8) * p;
        float n = texture2D(detail, p * vec2(0.05, 0.17)).g * 0.6 + texture2D(detail, p * vec2(0.19, 0.5) + 0.4).b * 0.4;
        float veil = smoothstep(0.5, 0.78, n) * smoothstep(0.03, 0.3, v.y);
        c = mix(c, vec3(0.80, 0.83, 0.88) + 0.5 * pow(mu, 6.0), veil * 0.5);
        c += vec3(1.0, 0.94, 0.84) * (smoothstep(0.99985, 0.99995, mu) * 30.0 + 1.2 * pow(mu, 900.0));
        c = mix(c, vec3(0.20, 0.19, 0.13), smoothstep(0.0, -0.12, v.y));
        // Over the snow of the mission the sky is paler and colder.
        c = mix(c, dot(c, vec3(0.25, 0.55, 0.20)) * vec3(0.84, 1.10, 1.17) + vec3(0.0, 0.012, 0.014), 0.62 * winter);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new SphereGeometry(1000, 32, 20), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

const SPREAD = 76_000, BASE = 2050;
/** Where the clouds stand */
const CLOUDS = (() => {
  let seed = 41;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const list: { p: Vector3; size: number; kind: number }[] = [];
  while (list.length < 120) {
    const p = new Vector3((rnd() - 0.5) * SPREAD, 0, (rnd() - 0.5) * SPREAD);
    // Leave the sky over the airfield open.
    if (Math.abs(p.x) < 2600 && Math.abs(p.z) < 12_000) continue;
    const size = 1500 + rnd() * 3000;
    p.y = BASE + rnd() * 260;
    list.push({ p, size, kind: Math.floor(rnd() * 8) + (rnd() < 0.5 ? 0 : 10) });
    // Companions make banks instead of evenly scattered single clouds.
    for (let i = 0; i < 2 && rnd() < 0.6; i++) {
      list.push({ p: new Vector3(p.x + (rnd() - 0.5) * 5200, p.y, p.z + (rnd() - 0.5) * 3800), size: size * (0.4 + rnd() * 0.5), kind: Math.floor(rnd() * 8) });
    }
  }
  return list;
})();

/** The clouds' shadows, slid down the sun's rays to the ground: red is how much of the sun is hidden. */
export function cloudShade() {
  const n = 1024, c = document.createElement('canvas'), g = c.getContext('2d')!, m = n / SPREAD;
  c.width = c.height = n;
  g.fillStyle = '#000'; g.fillRect(0, 0, n, n);
  for (const { p, size, kind } of CLOUDS) {
    const x = p.x - SUN_DIR.x / SUN_DIR.y * p.y, z = p.z - SUN_DIR.z / SUN_DIR.y * p.y;
    // Several heaps make one cloud, so its shadow is lumpy as well.
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + kind + p.x + Math.sin(p.z + i * 5), far = size * (0.17 + 0.07 * Math.sin(p.x + i * 3)) * Math.sqrt(i / 6), r = size * (0.24 - 0.018 * i) * m, u = (x + Math.cos(a) * far * 1.3) * m + n / 2, v = (z + Math.sin(a) * far) * m + n / 2;
      const soft = g.createRadialGradient(u, v, r * 0.35, u, v, r);
      soft.addColorStop(0, 'rgba(255,0,0,.5)'); soft.addColorStop(1, 'rgba(255,0,0,0)');
      g.fillStyle = soft; g.fillRect(u - r, v - r, 2 * r, 2 * r);
    }
  }
  // The airfield, whose buildings and jets know nothing of clouds, stays in the sun.
  g.translate(n / 2, n / 2); g.scale(1600 * m, 4200 * m);
  const open = g.createRadialGradient(0, 0, 0.6, 0, 0, 1); open.addColorStop(0, '#000'); open.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = open; g.fillRect(-1, -1, 2, 2);
  const t = new CanvasTexture(c);
  t.flipY = false; t.anisotropy = 4;
  return t;
}

/** Fair-weather cumulus: pictures of ray-marched volumes that turn to the viewer. */
export function createClouds(sheet: Texture) {
  const list = [...CLOUDS], count = list.length;
  const at = new InstancedBufferAttribute(new Float32Array(count * 4), 4), kind = new InstancedBufferAttribute(new Float32Array(count), 1);
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  g.setAttribute('at', at);
  g.setAttribute('kind', kind);
  g.instanceCount = count;

  const material = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { sheet: { value: sheet } },
    vertexShader: `attribute vec4 at; attribute float kind; varying vec2 u; varying vec3 w; varying float fade, low;
      void main(){
        vec3 to = normalize(cameraPosition - at.xyz);
        vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), to));
        vec3 up = normalize(mix(vec3(0.0, 1.0, 0.0), cross(to, r), 0.75));
        float k = mod(kind, 10.0), x = kind >= 10.0 ? -position.x : position.x;
        low = position.y; u = vec2((mod(k, 4.0) + x * 0.496 + 0.5) * 0.25, (floor(k / 4.0) + 1.0 - (0.006 + position.y * 0.988)) * 0.5);
        w = at.xyz + (r * position.x + up * position.y) * at.w * 0.5;
        fade = smoothstep(0.25, 0.9, distance(cameraPosition, at.xyz + vec3(0.0, at.w * 0.15, 0.0)) / at.w);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `varying vec2 u; varying vec3 w; varying float fade, low; uniform sampler2D sheet;
      ${AIR}
      void main(){
        vec4 t = texture2D(sheet, u);
        if (t.a < 0.004) discard;
        vec3 ray = w - cameraPosition;
        float mu = max(dot(normalize(ray), SUN), 0.0);
        // Thick clouds are grey underneath, where the sun reaches last.
        float base = mix(0.62, 1.0, smoothstep(0.0, 0.34, low));
        vec3 c = vec3(1.0, 0.93, 0.84) * t.r * 1.35 * base + vec3(0.30, 0.40, 0.56) * t.g * 0.8;
        c += vec3(1.0, 0.9, 0.74) * pow(mu, 8.0) * (1.0 - t.a) * 1.4;
        gl_FragColor = vec4(air(c, ray, cameraPosition.y), t.a * fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  let next = 0;
  return {
    mesh,
    /** Far clouds are drawn first. */
    sort(eye: Vector3, now: number, must = false) {
      if (now < next && !must) return;
      next = now + 500;
      list.sort((a, b) => b.p.distanceToSquared(eye) - a.p.distanceToSquared(eye));
      list.forEach((c, i) => { at.setXYZW(i, c.p.x, c.p.y, c.p.z, c.size); kind.setX(i, c.kind); });
      at.needsUpdate = kind.needsUpdate = true;
    },
  };
}
