import {
  BackSide, BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry,
  ShaderMaterial, SphereGeometry, Vector3,
} from 'three';
import { FOG_DENSITY, HAZE, SUN_COLOR, SUN_DIR, ZENITH } from './palette';

export function createSky() {
  const material = new ShaderMaterial({
    side: BackSide, depthWrite: false, depthTest: false,
    uniforms: { sun: { value: SUN_DIR }, haze: { value: HAZE }, zenith: { value: ZENITH }, sunCol: { value: SUN_COLOR } },
    vertexShader: `varying vec3 d;
      void main(){ d = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); }`,
    fragmentShader: `varying vec3 d; uniform vec3 sun, haze, zenith, sunCol;
      float h(vec2 p){ return fract(sin(dot(mod(p,289.0), vec2(12.9898,78.233))) * 43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        vec3 v = normalize(d);
        float up = max(v.y, 0.0);
        vec3 c = mix(haze, zenith, 1.0 - exp(-up * 3.6));
        float s = max(dot(v, sun), 0.0);
        c += sunCol * (0.28 * pow(s, 6.0) + 0.5 * pow(s, 90.0)) * (1.0 - 0.4 * up);
        c += vec3(1.0, 0.95, 0.85) * smoothstep(0.99965, 0.9998, s) * 9.0;
        // High thin cirrus
        vec2 p = v.xz / (up + 0.12) * vec2(1.1, 2.6);
        float ci = n(p) * .5 + n(p * 2.3 + 4.) * .28 + n(p * 5.1 + 9.) * .15 + n(p * 11.) * .07;
        c = mix(c, vec3(1.0, 0.97, 0.94), smoothstep(0.52, 0.85, ci) * smoothstep(0.04, 0.3, up) * 0.55);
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

/** Cumulus made of soft camera-facing puffs, drawn in one call. */
export function createClouds() {
  const groups = 110, puffs = 13;
  const count = groups * puffs;
  const offset = new Float32Array(count * 4);
  const look = new Float32Array(count * 2);
  let seed = 77;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const items: number[][] = [];
  for (let g = 0; g < groups; g++) {
    const cx = (rnd() - 0.5) * 52_000, cz = (rnd() - 0.5) * 52_000;
    const base = 2100 + rnd() * 500, size = 260 + rnd() * 520;
    for (let i = 0; i < puffs; i++) {
      const a = rnd() * 6.28, r = Math.sqrt(rnd());
      const lift = (1 - r) * rnd();
      items.push([cx + Math.cos(a) * r * size * 1.9, base + lift * size * 0.8, cz + Math.sin(a) * r * size * 1.4,
        size * (0.55 + 0.6 * (1 - r)), rnd() * 6.28, 0.35 + 0.65 * lift]);
    }
  }
  items.forEach((p, i) => { offset.set(p.slice(0, 4), i * 4); look.set(p.slice(4), i * 2); });

  const quad = new PlaneGeometry(2, 2);
  const g = new InstancedBufferGeometry();
  g.setIndex(quad.index);
  g.setAttribute('position', quad.getAttribute('position') as BufferAttribute);
  g.setAttribute('offset', new InstancedBufferAttribute(offset, 4));
  g.setAttribute('look', new InstancedBufferAttribute(look, 2));
  g.instanceCount = count;

  const material = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { haze: { value: HAZE }, density: { value: FOG_DENSITY }, sun: { value: new Vector3().copy(SUN_DIR) } },
    vertexShader: `attribute vec4 offset; attribute vec2 look;
      varying vec2 q; varying float lit, dist, seed;
      void main(){
        q = position.xy; lit = look.y; seed = look.x;
        vec4 mv = viewMatrix * vec4(offset.xyz, 1.0);
        dist = length(mv.xyz);
        vec3 upV = normalize((viewMatrix * vec4(0.,1.,0.,0.)).xyz);
        vec3 r = normalize(cross(upV, -normalize(mv.xyz)) + vec3(1e-4,0.,0.));
        vec3 u = cross(-normalize(mv.xyz), r);
        mv.xyz += (r * position.x * 1.25 + u * position.y * 0.8) * offset.w;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec2 q; varying float lit, dist, seed; uniform vec3 haze; uniform float density;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        float r = length(q);
        if (r > 1.0) discard;
        vec2 p = q * 2.2 + seed * 7.0;
        float w = n(p) * .55 + n(p * 2.3) * .3 + n(p * 5.0) * .15;
        float a = smoothstep(1.0, 0.25, r + (w - 0.5) * 0.9);
        a *= 0.5 * smoothstep(60.0, 700.0, dist);
        vec3 c = mix(vec3(0.55,0.60,0.70), vec3(1.0,0.96,0.90), clamp(lit * .6 + q.y * .35 + w * .5 - .05, 0., 1.));
        float f = exp(-pow(dist * density, 2.0));
        gl_FragColor = vec4(mix(haze, c, f), a * mix(0.25, 1.0, f));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}
