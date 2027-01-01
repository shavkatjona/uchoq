import { SIGHT } from './nightsight';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, Points, ShaderMaterial, Vector3, type Camera, type WebGLRenderer } from 'three';
import type { Burst } from '../sim/strike';
import { AIR, SUN_DIR as SUNWARD, WEATHER } from './air';

const BITS = 560;
interface Bit {
  at: Vector3; move: Vector3; age: number; life: number;
  /** Metres at first and in the end, and how fast it gets there */
  size: number; full: number; pace: number;
  /** Seconds it glows, brightness of its dust, how dense, how hard the air holds it, how it rises or falls */
  hot: number; tone: Color; dense: number; drag: number; lift: number; own: number;
  /** Throws smaller ones behind it */
  trail?: { every: number; due: number; tone: Color };
}
const SOOT = new Color(0.034, 0.036, 0.042), ASH = new Color(0.17, 0.175, 0.185), SNOW = new Color(0.66, 0.70, 0.76), EARTH = new Color(0.10, 0.095, 0.09), DUST = new Color(0.34, 0.27, 0.19);

/** Clouds of a burst: every puff is a rough ball, lit by the sun on one side and by its place in the cloud as a whole. */
export function createBlast() {
  const at = new Float32Array(BITS * 3), look = new Float32Array(BITS * 4), tone = new Float32Array(BITS * 4), g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('look', new BufferAttribute(look, 4)); g.setAttribute('tone', new BufferAttribute(tone, 4));
  const uniforms = { ...WEATHER, high: { value: 800 }, clock: { value: 0 } };
  // look: size, heat 0..1, how dense, a number of its own; tone: colour and how much light reaches this puff
  const vertexShader = `attribute vec4 look, tone; varying vec4 l, t; varying vec3 sun, ray; uniform float high;
    ${AIR}
    void main(){ l = look; t = tone; ray = position - cameraPosition; vec4 p = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p;
      sun = (viewMatrix * vec4(SUN, 0.0)).xyz;
      gl_PointSize = min(look.x * projectionMatrix[1][1] * high / max(-p.z, 1.0), 900.0); l.z *= smoothstep(4.0, 30.0, -p.z); if (look.z <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`;
  const dust = new Points(g, new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms, vertexShader,
    fragmentShader: `varying vec4 l, t; varying vec3 sun, ray; uniform float clock;
      ${AIR}
      float h2(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec2 c = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) * 2.0 - 1.0; float r = length(c); if (r > 1.0) discard;
        // Billows: soft noise of three sizes that slowly turns over, so the cloud boils instead of standing like clay. It thins every puff out into torn wisps.
        vec2 q = c * 1.35 + l.w * 91.0 + vec2(0.05, -0.16) * clock; q += 0.55 * vec2(ns(q * 1.1 + 3.0 + 0.10 * clock), ns(q * 1.1 + 9.0 - 0.12 * clock)); float e = 0.16;
        #define BROAD(p) (ns(p) * 0.66 + ns((p) * 2.6 + 7.0) * 0.34)
        float a = BROAD(q), k = a * 0.80 + 0.20 * ns(q * 6.5), ax = BROAD(q + vec2(e, 0.0)), ay = BROAD(q + vec2(0.0, e));
        float body = r + 0.95 * (0.56 - k), m = smoothstep(0.98, 0.46, body) * smoothstep(1.0, 0.82, r);
        if (m < 0.01) discard;
        vec3 n = normalize(vec3(c * 0.9 - vec2(ax - a, ay - a) / e * 0.42, sqrt(max(0.0, 1.0 - r * r)) * 0.9 + 0.2));
        float lit = clamp(dot(n, sun) * 0.72 + 0.28, 0.0, 1.0) * t.w, fold = mix(0.42, 1.45, smoothstep(0.28, 0.72, k)) * (0.72 + 0.6 * fract(l.w * 7.0)) * mix(0.75, 1.15, smoothstep(-0.8, 0.7, c.y));
        vec3 col = t.rgb * fold * (vec3(2.7, 2.45, 2.15) * lit + vec3(0.62, 0.72, 0.86) * (0.60 + 0.40 * n.y));
        col = mix(col, mix(vec3(1.0, 0.22, 0.03), vec3(1.0, 0.72, 0.30), k) * 1.4, l.y * smoothstep(0.25, 0.75, k * (1.25 - r * 0.6)));
        gl_FragColor = vec4(air(col, ray, cameraPosition.y), m * l.z);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const glow = new Points(g, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms, vertexShader,
    fragmentShader: 'varying vec4 l, t; varying vec3 sun, ray; void main(){ float r = length(gl_PointCoord * 2.0 - 1.0); if (l.y <= 0.0 || r > 1.0) discard; gl_FragColor = vec4(vec3(1.0, 0.55, 0.2) * pow(1.0 - r, 1.6) * l.y * l.y * 0.8, 1.0);' + SIGHT + '}',
  }));
  dust.frustumCulled = glow.frustumCulled = false; dust.renderOrder = 6; glow.renderOrder = 7;
  const group = new Group(); group.add(dust, glow);
  let foot = 0; // height of the ground under the burst
  const bits: Bit[] = [], eye = new Vector3(), heart = new Vector3(), out = new Vector3(), order: { b: Bit; d: number }[] = [];
  dust.onBeforeRender = (_r: WebGLRenderer, _s: unknown, camera: Camera) => { camera.getWorldPosition(eye); };
  const R = Math.random, add = (b: Partial<Bit> & { at: Vector3; move: Vector3; life: number; size: number; full: number }) => {
    if (bits.length >= BITS) bits.shift();
    bits.push({ age: 0, pace: 0.6, hot: 0, tone: ASH, dense: 0.95, drag: 1, lift: 3, own: R(), ...b, at: b.at.clone() });
  };
  return {
    group,
    clear() { bits.length = 0; },
    burst(from: Vector3, what: Burst | 'wreck' | 'soot' | 'jet') {
      const around = (speed: number, up: number) => { const a = R() * 6.283; return new Vector3(Math.cos(a) * speed, up, Math.sin(a) * speed); };
      if (what === 'air') {
        for (let i = 0; i < 16; i++) add({ at: from, move: around(R() * 26, (R() - 0.5) * 40), life: 3 + R() * 3, size: 3, full: 12 + R() * 10, pace: 1.6, hot: i < 8 ? 0.5 : 0, tone: ASH, drag: 1.6, lift: 0 });
        return;
      }
      if (what === 'jet') {
        for (let i = 0; i < 30; i++) add({ at: from, move: around(R() * 34, (R() - 0.4) * 50), life: 3.5 + R() * 4, size: 4, full: 13 + R() * 13, pace: 1.6, hot: i % 4 ? 0.7 + R() * 0.8 : 0, tone: i % 3 ? SOOT : ASH, drag: 1.5, lift: 2 });
        for (let i = 0; i < 8; i++) add({ at: from, move: around(24 + R() * 40, (R() - 0.3) * 50), life: 3.4, size: 1, full: 1.6, tone: SOOT, drag: 0.2, lift: -9.8, trail: { every: 0.09, due: 0, tone: SOOT } });
        return;
      }
      if (what === 'soot') { add({ at: from, move: around(R() * 5, 9 + R() * 8), life: 6 + R() * 3, size: 5, full: 22 + R() * 12, pace: 0.5, hot: 0.5 + R() * 0.5, tone: SOOT, drag: 0.7, lift: 6 }); return; }
      if (what === 'wreck') {
        // Burning fuel for a second, then a column of soot, and dry earth thrown out low around it
        for (let i = 0; i < 26; i++) add({ at: from, move: around(R() * 24, 8 + R() * 44), life: 6 + R() * 6, size: 5, full: 20 + R() * 16, pace: 1, hot: i % 3 ? 0.6 + R() * 0.9 : 0, tone: SOOT, drag: 1.2, lift: 6 });
        for (let i = 0; i < 18; i++) add({ at: from, move: around(20 + R() * 34, 2 + R() * 7), life: 3 + R() * 3, size: 4, full: 16 + R() * 12, pace: 1, tone: DUST, dense: 0.55, drag: 1.4, lift: 0.6 });
        for (let i = 0; i < 7; i++) add({ at: from, move: around(18 + R() * 26, 22 + R() * 26), life: 3, size: 1.4, full: 3, tone: SOOT, drag: 0.15, lift: -9.8, trail: { every: 0.07, due: 0, tone: SOOT } });
        return;
      }
      if (what === 'open' || what === 'ground') {
        const fire = what === 'open';
        for (let i = 0; i < 12; i++) add({ at: from, move: around(R() * 26, 14 + R() * 46), life: 5 + R() * 4, size: 6, full: 24 + R() * 14, pace: 1.1, hot: fire ? 0.5 + R() * 0.7 : 0, tone: fire ? (i % 3 ? ASH : SOOT) : i % 2 ? SNOW : EARTH, drag: 1.2, lift: 4 });
        for (let i = 0; i < 16; i++) add({ at: from, move: around(30 + R() * 40, 3 + R() * 8), life: 3 + R() * 3, size: 6, full: 24 + R() * 14, pace: 1, tone: SNOW, dense: 0.6, drag: 1.3, lift: 1 });
        for (let i = 0; i < 6; i++) add({ at: from, move: around(24 + R() * 30, 34 + R() * 34), life: 3, size: 2, full: 4, tone: SOOT, drag: 0.15, lift: -9.8, trail: { every: 0.07, due: 0, tone: ASH } });
        return;
      }
      bits.length = 0; foot = from.y;
      // A flash in the hole, then for a moment only the snow jumps; out of it bursts the black cloud.
      for (let i = 0; i < 8; i++) add({ at: from, move: around(R() * 40, 20 + R() * 50), life: 1.4, size: 8, full: 34, pace: 3, hot: 0.55 + R() * 0.3, tone: SOOT, drag: 2 });
      for (let i = 0; i < 74; i++) {
        const a = i / 74 * 6.283 + R() * 0.2, far = 0.35 + 0.65 * R();
        add({ at: from.clone().add(new Vector3(Math.cos(a) * far * 34, 12, Math.sin(a) * far * 34)), move: new Vector3(Math.cos(a) * far * 128, 10 + R() * 26, Math.sin(a) * far * 128), age: -0.1 - R() * 0.35, life: 9 + R() * 7, size: 10, full: 52 + R() * 30, pace: 0.55, tone: SNOW, dense: 0.72, drag: 0.95, lift: 1.6 });
      }
      for (let i = 0; i < 150; i++) {
        // A dome that boils up from the whole field: a dense heart, and a few lobes that shoot ahead of it.
        const lobe = i % 8, free = i % 5 < 3, a = free ? R() * 6.283 : lobe * 2.4 + (R() - 0.5) * 0.5, lean = free ? Math.sqrt(R()) : 0.15 + 0.7 * ((lobe * 0.618) % 1);
        const k = free ? 0.25 + 0.6 * R() : 0.6 + 0.4 * R(), v = (free ? 118 : 118 + 40 * Math.sin(lobe * 2.3 + 1)) * k, up = Math.sqrt(1 - 0.78 * lean * lean), grey = 1 + 1.1 * R() * ((lobe * 0.377) % 1);
        add({
          at: from.clone().add(new Vector3(Math.cos(a) * 38 * lean, 0, Math.sin(a) * 38 * lean)), move: new Vector3(Math.cos(a) * lean * v * 1.05, up * v, Math.sin(a) * lean * v * 1.05),
          age: -0.3 - (1 - k) * 0.6 - R() * 0.2, life: 16 + R() * 7, size: 14, full: 52 + R() * 44, pace: 0.5, hot: i % 11 === 3 ? 0.6 : 0, tone: SOOT.clone().multiplyScalar(grey), dense: 1, drag: 0.62, lift: 8,
        });
      }
      // Jets of snow and stone that outrun the cloud and fall back
      for (let i = 0; i < 24; i++) add({ at: from, move: around(50 + R() * 95, 105 + R() * 85), age: -0.35 - R() * 0.35, life: 4.2, size: 5, full: 8, tone: SOOT, drag: 0.35, lift: -22, trail: { every: 0.085, due: 0, tone: i % 3 ? SNOW : ASH } });
    },
    update(dt: number, high: number) {
      uniforms.high.value = high; uniforms.clock.value = (uniforms.clock.value + dt) % 600;
      heart.set(0, 0, 0); let sum = 0;
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        if ((b.age += dt) > b.life) { bits.splice(i, 1); continue; }
        if (b.age < 0) continue;
        b.move.multiplyScalar(Math.exp(-dt * b.drag)); b.move.y += b.lift * dt * (b.lift < 0 ? 1 : b.drag); b.at.addScaledVector(b.move, dt); b.at.x += dt * (2 + 0.055 * Math.min(Math.max(b.at.y - foot, 0), 260)); // the wind is stronger higher up and leans the cloud over
        if (!b.trail) { heart.add(b.at); sum++; }
      }
      if (sum) heart.divideScalar(sum);
      for (const b of [...bits]) {
        if (!b.trail || b.age < 0 || b.age > 1.3) continue;
        for (b.trail.due += dt; b.trail.due > b.trail.every; b.trail.due -= b.trail.every) if (bits.length < BITS) add({ at: b.at, move: b.move.clone().multiplyScalar(0.25), life: 2.4 + R() * 1.6, size: 7, full: 17, pace: 0.8, tone: b.trail.tone, dense: 0.8, drag: 1.4, lift: -2 });
      }
      // Far ones first, so that near puffs cover them
      order.length = 0;
      for (const b of bits) if (b.age >= 0) order.push({ b, d: b.at.distanceToSquared(eye) });
      order.sort((p, q) => q.d - p.d);
      order.forEach(({ b }, i) => {
        const k = b.age / b.life, size = b.size + (b.full - b.size) * (1 - Math.exp(-b.age * b.pace * 1.6));
        b.at.toArray(at, i * 3);
        look.set([size * 1.25, b.hot ? Math.max(0, 1 - b.age / b.hot) : 0, b.dense * Math.min(1, b.age * 9) * (1 - k * k) ** 1.3, b.own], i * 4);
        // The side of the cloud that looks to the sun is bright, its foot and far side lie in its own shade.
        const day = Math.min(1, Math.max(0.12, 0.50 + 0.75 * out.copy(b.at).sub(heart).multiplyScalar(1 / 95).dot(SUNWARD)));
        const thin = 1 + 1.5 * k; // soot thins out and turns from black to grey brown
        tone.set([b.tone.r * thin * 1.06, b.tone.g * thin, b.tone.b * thin * 0.95, day], i * 4);
      });
      g.setDrawRange(0, order.length);
      for (const name of ['position', 'look', 'tone']) g.getAttribute(name).needsUpdate = true;
    },
  };
}
