import { SIGHT } from './nightsight';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, Points, ShaderMaterial, Vector3 } from 'three';
import { BURN, LIT, type Flare } from '../sim/flares';
import { AIR, WEATHER } from './air';

/** Wisps of smoke, burning bodies at once, and points that make up the fire of one: a head and the flame behind it */
const WISPS = 9000, BODIES = 40, FIRE = 6;
/** Metres between two wisps, and how long one lasts */
const GAP = 2, LAST = 6.5;

/**
 * Burning magnesium: a white point too bright to look at, a short flame torn back by the wind, sparks that drip from it, and a dense
 * white ribbon of smoke that is thin at the flare, swells, and drifts apart. The smoke is reckoned by the graphics chip from the
 * moment each wisp was born, so a sky full of it costs the game nothing.
 */
export function createFlareScene() {
  const group = new Group(), uniforms = { ...WEATHER, high: { value: 800 }, now: { value: 0 } };
  const at = new Float32Array(WISPS * 3), born = new Float32Array(WISPS * 4).fill(-1e3), drift = new Float32Array(WISPS * 3), g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('born', new BufferAttribute(born, 4)); g.setAttribute('drift', new BufferAttribute(drift, 3));
  const smoke = new Points(g, new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms,
    // born: moment, lifetime, a number of its own, and 1 for a spark, 0.7 for a small one off dragged metal, -1 for the black smoke of a burning jet, 0.3 for the thread of damp air behind a wing's tip
    vertexShader: `attribute vec4 born; attribute vec3 drift; uniform float high, now; varying vec4 l; varying vec3 ray, sun; varying float hot, clump;
      ${AIR}
      void main(){ float t = now - born.x, k = t / born.y; vec3 p = position;
        float slow = 1.0 - exp(-t * 2.2);
        p += drift * slow / 2.2; float spark = step(0.5, born.w), thin = step(0.2, born.w) - spark, soot = max(-born.w, 0.0); p.y -= spark * 4.9 * t * t;
        p += vec3(sin(position.y * 0.31 + t * 0.7), sin(position.x * 0.23 + t * 0.6), cos(position.z * 0.27 + t * 0.8)) * t * (0.22 + 0.5 * soot) * (1.0 - spark);
        ray = p - cameraPosition; vec4 q = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * q; sun = (viewMatrix * vec4(SUN, 0.0)).xyz;
        float size = born.w > 0.9 ? 0.22 : born.w > 0.5 ? 0.07 : (1.2 + 2.3 * sqrt(max(t, 0.0)) * (0.75 + 0.5 * born.z) * (1.0 + 3.4 * soot)) * (1.0 - 0.55 * thin);
        float px = size * projectionMatrix[1][1] * high / max(-q.z, 0.1);
        gl_PointSize = clamp(px, 1.5, 300.0);
        float away = smoothstep(1.5, 7.0, -q.z) * min(1.0, px / 1.5);
        // White smoke is thin: close to the eye one looks through it into the gaps. Without this the trail of one's own missile stood before
        // the jet like a white wall for seconds. How thin is by judgement.
        away *= 1.0 - 0.93 * (1.0 - spark) * (1.0 - step(0.5, soot)) * smoothstep(0.10, 0.36, px / high);
        // Burning fuel gives smoke in billows, not in a smooth band: once the puffs have grown into each other, only some of them stay dense, and
        // whole stretches are lighter or darker. All equally dense, they lay on each other as one flat black shape. Measures by judgement.
        float grown = soot * smoothstep(0.25, 1.1, t); away *= 1.0 - grown * (0.9 - 0.9 * smoothstep(0.5, 0.75, fract(born.z * 7.31)));
        away *= 1.0 - 0.45 * step(0.5, soot) * smoothstep(0.10, 0.5, px / high);
        clump = 0.5 + 0.5 * sin(position.x * 0.13 + position.z * 0.17 + 1.7 * sin(position.y * 0.11 + position.x * 0.07));
        l = vec4(k, born.z, born.w, away * (1.0 - smoothstep(0.35, 1.0, k)) * min(1.0, t * 14.0)); hot = exp(-t * mix(9.0, 14.0, soot)) * (1.0 + 1.4 * soot) * (1.0 - thin);
        if (k < 0.0 || k > 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: `varying vec4 l; varying vec3 ray, sun; varying float hot, clump;
      ${AIR}
      void main(){ vec2 c = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) * 2.0 - 1.0; float r = length(c); if (r > 1.0) discard;
        if (l.z > 0.5) { gl_FragColor = vec4(mix(vec3(1.0, 0.85, 0.55), vec3(1.0, 0.35, 0.08), l.z > 0.9 ? l.x : 0.3 + 0.7 * l.x), (1.0 - r * r) * l.w);
        } else {
          float a = atan(c.y, c.x); r *= 1.0 + 0.13 * sin(a * 3.0 + l.y * 40.0) + 0.08 * sin(a * 7.0 - l.y * 90.0);
          float m = smoothstep(1.0, 0.25, r), lit = 0.62 + 0.38 * clamp(dot(vec3(c, sqrt(max(0.0, 1.0 - dot(c, c)))), sun), -0.4, 1.0);
          vec3 col = mix(vec3(0.56, 0.60, 0.68), vec3(1.0, 0.985, 0.95), lit) * 1.05 + vec3(1.0, 0.62, 0.28) * hot * 0.9;
          if (l.z < -0.5) col = vec3(0.075, 0.07, 0.068) * (0.4 + 1.9 * lit * lit) * (0.55 + 0.45 * clump + 0.55 * l.y) + vec3(1.5, 0.5, 0.08) * hot * hot * smoothstep(0.55, 1.0, l.y);
          gl_FragColor = vec4(air(col, ray, cameraPosition.y), m * l.w * mix(l.z < -0.5 ? 0.95 : 0.78, l.z < -0.5 ? 0.5 : 0.26, smoothstep(0.0, 0.8, l.x)));
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const fireAt = new Float32Array(BODIES * FIRE * 3), look = new Float32Array(BODIES * FIRE * 2), fg = new BufferGeometry();
  fg.setAttribute('position', new BufferAttribute(fireAt, 3)); fg.setAttribute('look', new BufferAttribute(look, 2));
  // look: size of the burning part in metres, brightness
  const vertexShader = (glow: boolean) => `attribute vec2 look; uniform float high; varying float b;
    void main(){ vec4 p = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; b = look.y;
      float px = look.x * projectionMatrix[1][1] * high / max(-p.z, 0.1);
      b *= ${glow ? 'mix(0.16, 1.0, smoothstep(0.1, 1.0, px * 5.0 / (high * 0.045)))' : '1.0'}; // far away the glares of a whole volley lie on top of each other: faint enough to stay a handful of sparkling points and not a white disc
      gl_PointSize = ${glow ? 'clamp(px * 5.0, high * 0.017, 420.0) * step(0.62, look.x)' : 'clamp(px, 3.2 * min(1.0, look.x * 1.4), 200.0)'}; if (look.y <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`;
  const flame = new Points(fg, new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms, vertexShader: vertexShader(false),
    // White where it burns, a rim of yellow
    fragmentShader: `varying float b; void main(){ float r = length(gl_PointCoord * 2.0 - 1.0); if (r > 1.0) discard;
      gl_FragColor = vec4(mix(vec3(1.0, 0.98, 0.92), vec3(1.0, 0.74, 0.32), smoothstep(0.45, 1.0, r)), smoothstep(1.0, 0.55, r) * min(1.0, b * 1.3)); ${SIGHT}
      #include <colorspace_fragment>
    }`,
  }));
  const glow = new Points(fg, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms, vertexShader: vertexShader(true),
    // The glare in the eye: a tight halo and faint thin rays
    fragmentShader: `varying float b; void main(){ vec2 c = gl_PointCoord * 2.0 - 1.0; float r = length(c); if (r > 1.0) discard;
      float ray = exp(-abs(c.x) * 38.0) + exp(-abs(c.y) * 38.0) + 0.5 * (exp(-abs(c.x + c.y) * 34.0) + exp(-abs(c.x - c.y) * 34.0));
      float m = pow(1.0 - r, 3.6) * 0.7 + ray * pow(1.0 - r, 2.0) * 0.22;
      gl_FragColor = vec4(vec3(1.0, 0.86, 0.60) * m * b, 1.0); ${SIGHT}
      #include <colorspace_fragment>
    }`,
  }));
  smoke.frustumCulled = flame.frustumCulled = glow.frustumCulled = false; smoke.renderOrder = 6; flame.renderOrder = 8; glow.renderOrder = 8.1;
  group.add(smoke, flame, glow);
  const from = new WeakMap<Flare, Vector3>(), p = new Vector3(), way = new Vector3(), R = Math.random;
  const tails = new WeakMap<object, Vector3>();
  let next = 0, clock = 0, fresh = false;
  const wisp = (place: Vector3, move: Vector3, age: number, life: number, spark: number) => {
    place.toArray(at, next * 3); move.toArray(drift, next * 3); born.set([clock - age, life, R(), spark], next * 4);
    next = (next + 1) % WISPS;
  };
  return {
    group,
    clear() { born.fill(-1e3); g.getAttribute('born').needsUpdate = true; fg.setDrawRange(0, 0); },
    /** The ribbon behind something that flies, `what`, now at `now`: white from a missile's motor, black from a jet that burns. Every `step` metres one wisp that lasts `life` seconds. */
    ribbon(what: object, now: Vector3, dt: number, step: number, life: number, black = false, thin = false) {
      const start = tails.get(what); if (!start) { tails.set(what, now.clone()); return; }
      const gap = start.distanceTo(now), count = Math.min(150, Math.floor(gap / step));
      for (let i = 1; i <= count; i++) {
        const k = i * step / gap;
        wisp(p.lerpVectors(start, now, k), way.set(R() - 0.5, R() - 0.4, R() - 0.5).multiplyScalar(black ? 7 : thin ? 0.7 : 2.4), (1 - k) * dt, life * (0.65 + 0.5 * R()), black ? -1 : thin ? 0.3 : 0);
      }
      if (count) { start.lerp(now, count * step / gap); fresh = true; }
    },
    /** Metal that drags along the concrete at `speed`: a fan of sparks behind it, low over the ground */
    sparks(place: Vector3, speed: Vector3, count: number) {
      for (let i = 0; i < count; i++) wisp(p.set(R() - 0.5, 0, R() - 0.5).multiplyScalar(1.6).add(place), way.copy(speed).multiplyScalar(0.25 + 0.6 * R()).add(p.clone().sub(place).multiplyScalar(4)).setY(0.6 + 3.6 * R() * R()), 0, 0.25 + R() * 0.5, 0.7);
      fresh = true;
    },
    /** Whatever is drawn next behind `what` begins anew, not where its last ribbon ended */
    cut(what: object) { tails.delete(what); },
    /** `lists`: the flares of every jet that throws them. `high`: the picture's height in pixels, halved */
    update(dt: number, lists: Flare[][], high: number) {
      clock += dt; uniforms.now.value = clock; uniforms.high.value = high;
      let n = 0;
      for (const list of lists) for (const a of list) {
        if (n >= BODIES * FIRE) break;
        const fire = Math.min(1, a.age / LIT) * Math.min(1, (BURN - a.age) / 0.9), v = a.way.length(), start = from.get(a);
        if (!start) from.set(a, a.at.clone());
        else if (a.age > 0.05 && dt > 0) {
          const gap = start.distanceTo(a.at), count = Math.min(150, Math.floor(gap / GAP));
          for (let i = 1; i <= count; i++) {
            const k = i * GAP / gap, age = (1 - k) * dt;
            // Torn along at first, and rolled outwards by the wind
            wisp(p.lerpVectors(start, a.at, k), way.set(R() - 0.5, R() - 0.4, R() - 0.5).multiplyScalar(2.6 + v * 0.012).addScaledVector(a.way, 0.035), age, LAST * (0.65 + 0.5 * R()) * (0.5 + 0.5 * fire), 0);
          }
          if (count) { start.lerp(a.at, count * GAP / gap); fresh = true; }
          if (R() < dt * 26 * fire) { wisp(a.at, way.set(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(16).addScaledVector(a.way, 0.55), 0, 0.35 + R() * 0.5, 1); fresh = true; }
        }
        // It flickers, and flares up once as it catches fire.
        const shine = fire * (0.86 + 0.14 * Math.sin(clock * 47 + a.own * 60) * Math.sin(clock * 31 + a.own * 9)) * (1 + 0.7 * Math.exp(-(((a.age - 0.2) / 0.1) ** 2)));
        for (let i = 0; i < FIRE; i++, n++) {
          // The flame lies along the wind and is as long as the speed makes it.
          p.copy(a.at).addScaledVector(a.way, -i * 0.0032 * (1 + 0.3 * R()));
          p.toArray(fireAt, n * 3); look[n * 2] = 0.95 * shine * (1 - i / FIRE * 0.82); look[n * 2 + 1] = shine * (1 - i / FIRE * 0.55);
        }
      }
      fg.setDrawRange(0, n);
      fg.getAttribute('position').needsUpdate = fg.getAttribute('look').needsUpdate = true;
      if (fresh) for (const k of ['position', 'born', 'drift']) g.getAttribute(k).needsUpdate = true;
      fresh = false;
    },
  };
}
