import {
  BufferAttribute, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector2, Vector3,
} from 'three';
import { clamp } from '../sim/flight';
import { AIR, FOG_TOP, WEATHER } from './air';
import { groundHeight } from '../sim/terrain-height';

const DUST = 110, MIST = new Vector3(3200, 700, 3200);

function sheet(count: number, corners: number[], seeds: number) {
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  const seed = new Float32Array(count * seeds);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  g.setAttribute('seed', new InstancedBufferAttribute(seed, seeds));
  g.instanceCount = count;
  return g;
}

/** Where the ground is looked at for the height of the mountains round about */
const ROUND = [350, 1100].flatMap((d) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [d * Math.cos(i * Math.PI / 4), d * Math.sin(i * Math.PI / 4)]));

/**
 * High up the ground hardly seems to move, however fast the jet is. The eye needs things close by:
 * specks in the air that streak past, and torn shreds of cloud. Both stand still in the world;
 * those left behind come back in front.
 */
export function createSpeed() {
  const shared = { uRain: WEATHER.uRain, uVel: { value: new Vector3() }, uSize: { value: new Vector2(1, 1) }, uShow: { value: 0 } };
  const dust = new Mesh(sheet(260, [0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3), new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { ...shared, uAt: { value: new Vector3() } },
    vertexShader: `attribute vec3 seed; uniform vec3 uAt, uVel; uniform vec2 uSize; uniform float uShow, uRain; varying float a, side;
      void main(){
        vec3 p = mod(seed * ${DUST.toFixed(1)} - uAt, ${DUST.toFixed(1)}) - ${(DUST / 2).toFixed(1)};
        // As long as the way it goes past during one fiftieth of a second, like a film camera sees it
        vec4 v0 = vec4(mat3(viewMatrix) * p, 1.0), v1 = vec4(mat3(viewMatrix) * (p - uVel * 0.02), 1.0);
        float d = length(p);
        a = uShow * smoothstep(5.0, 16.0, d) * (1.0 - smoothstep(34.0, 54.0, d));
        // In clear air nothing is seen against the sky; only over the darker ground a little dust and chaff catches the sun.
        a *= mix(0.3 * smoothstep(0.0, -0.12, p.y / d), 1.0, uRain);
        side = position.y;
        if (max(v0.z, v1.z) > -3.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec4 c0 = projectionMatrix * v0, c1 = projectionMatrix * v1;
        vec2 along = (c1.xy / c1.w - c0.xy / c0.w) * uSize;
        vec2 n = length(along) > 0.01 ? normalize(vec2(-along.y, along.x)) : vec2(0.0, 1.0);
        gl_Position = mix(c0, c1, position.x);
        gl_Position.xy += n * position.y * clamp(26.0 / d, 0.7, 1.8) * 2.0 / uSize * gl_Position.w;
      }`,
    fragmentShader: `varying float a, side; void main(){ gl_FragColor = vec4(vec3(0.93, 0.96, 1.0), a * (1.0 - side * side)); }`,
  }));
  const mist = new Mesh(sheet(90, [-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 4), new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: { ...WEATHER, uAt: { value: new Vector3() }, uTop: { value: 0 } },
    vertexShader: `attribute vec4 seed; uniform vec3 uAt; uniform float uFog, uRain, uTop; varying vec2 u; varying vec3 ray; varying float a, own;
      const vec3 BOX = vec3(${MIST.x.toFixed(1)}, ${MIST.y.toFixed(1)}, ${MIST.z.toFixed(1)});
      void main(){
        // In fog the shreds are small and close: thicker wisps drift past, the only thing there that shows speed.
        vec3 B = BOX * (uFog > 0.0 ? 0.25 : 1.0), p = mod(seed.xyz * BOX - uAt, B) - B * 0.5;
        float size = (45.0 + 110.0 * seed.w) * (uFog > 0.0 ? 0.8 : 1.0), d = length(p);
        vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), p)), up = normalize(cross(p, r));
        up *= sign(up.y);
        ray = p + r * position.x * size * 1.5 + up * position.y * size * 0.55;
        u = position.xy; own = seed.w * 91.0;
        // Only between the warm air near the ground and the tops of the big clouds; on a dry day not below the height where clouds form
        float y = cameraPosition.y + p.y;
        a = (1.0 - smoothstep(900.0, 1500.0, d)) * smoothstep(size * 0.3, size * 1.3, d) * mix(smoothstep(1100.0, 1700.0, y), smoothstep(350.0, 750.0, y), uRain) * (1.0 - smoothstep(2500.0, 3300.0, y));
        a *= smoothstep(uTop, uTop + 200.0, y - 0.55 * size); // a mountainside would cut it off in a straight line
        if (uFog > 0.0) a = (1.3 * (1.0 - smoothstep(160.0, 390.0, d)) * smoothstep(size * 0.4, size * 1.2, d) * smoothstep(25.0, 70.0, y) * smoothstep(${(FOG_TOP + 25).toFixed(1)}, ${(FOG_TOP - 25).toFixed(1)}, y));
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * ray, 1.0);
      }`,
    fragmentShader: `varying vec2 u; varying vec3 ray; varying float a, own;
      ${AIR}
      float lump(vec2 p){ vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(dot(i, vec2(12.7, 78.2)), dot(i + vec2(1.0, 0.0), vec2(12.7, 78.2)), dot(i + vec2(0.0, 1.0), vec2(12.7, 78.2)), dot(i + 1.0, vec2(12.7, 78.2)))) * 437.58); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
      void main(){
        // A torn wisp: long threads, dense in the middle, without any edge
        vec2 q = u * vec2(1.7, 2.6) + own; float thread = 0.55 * lump(q + lump(q * 1.3 + 7.0) * 1.2) + 0.3 * lump(q * 2.7) + 0.15 * lump(q * 6.1), round_ = max(1.0 - dot(u, u), 0.0);
        float t = smoothstep(0.30, 0.85, thread + 0.22 * round_ - 0.05) * round_ * round_;
        vec3 c = uFog > 0.0 ? FOGGY * mix(0.70, 1.36, fract(own * 1.7)) : air(vec3(0.72, 0.76, 0.82), ray, cameraPosition.y);
        gl_FragColor = vec4(c, t * a * mix(0.55, 0.75, uFog));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const group = new Group();
  for (const m of [mist, dust]) { m.frustumCulled = false; m.renderOrder = 7; group.add(m); }
  const wrap = (x: number, n: number) => ((x % n) + n) % n;
  return {
    group,
    update(eye: Vector3, velocity: Vector3, width: number, height: number, rain = 0) {
      // Small numbers for the graphics chip: only the place within one box matters.
      dust.material.uniforms.uAt.value.set(wrap(eye.x, DUST), wrap(eye.y, DUST), wrap(eye.z, DUST));
      mist.material.uniforms.uAt.value.set(wrap(eye.x, MIST.x), wrap(eye.y, MIST.y), wrap(eye.z, MIST.z));
      let top = groundHeight(eye.x, eye.z);
      for (const [x, z] of ROUND) top = Math.max(top, groundHeight(eye.x + x, eye.z + z));
      // It follows slowly, so that no wisp goes out at once.
      mist.material.uniforms.uTop.value += (top - mist.material.uniforms.uTop.value) * (Math.abs(top - mist.material.uniforms.uTop.value) > 1500 ? 1 : 0.03);
      shared.uVel.value.copy(velocity).negate(); shared.uVel.value.y -= 9 * rain;
      shared.uSize.value.set(width, height);
      // Dust and chaff hang low: from some 300 m up dry air is empty. Nothing lights the specks at night.
      const low = 1 - clamp((eye.y - groundHeight(eye.x, eye.z) - 60) / 240, 0, 1);
      shared.uShow.value = Math.max(0.34 * rain, 0.42 * low * clamp((velocity.length() - 45) / 170, 0, 1)) * (WEATHER.uNight.value ? 0.12 : 1);
      dust.visible = shared.uShow.value > 0.01;
    },
  };
}
