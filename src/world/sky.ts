import { DoubleSide,
  BackSide, BufferAttribute, DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial,
  SphereGeometry, Vector3, type Texture,
} from 'three';
import { AIR, ALOFT, FOG_THICK, FOG_TOP, LID, ROOF, WEATHER } from './air';

/** How wide the map of the ground is, in metres */
export const WIDE = 102_400;

/** `far` is the widest picture of the ground: past the edge of the map it goes on, mirrored, out to the horizon. */
export function createSky(detail: Texture, far: Texture) {
  const material = new ShaderMaterial({
    side: BackSide, depthWrite: false, depthTest: false,
    uniforms: { ...WEATHER, detail: { value: detail }, far: { value: far }, winter: { value: 0 } },
    vertexShader: `varying vec3 d;
      void main(){ d = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); }`,
    fragmentShader: `varying vec3 d; uniform sampler2D detail, far; uniform float winter;
      ${AIR} ${ALOFT}
      void main(){
        vec3 v = normalize(d);
        vec3 c = skyColor(v);
        float mu = max(dot(v, SUN), 0.0);
        // Thin high cloud: whole fields of it with open sky between, combed into long bent fibres by the wind, a faint veil around them
        float thread = 0.0;
        if (uRain < 1.0) { // none of it is seen under the closed cloud
          vec2 p = v.xz / (max(v.y, 0.0) + 0.16);
          p = mat2(0.8, -0.6, 0.6, 0.8) * p;
          vec3 wide = textureLod(detail, p * vec2(0.022, 0.034) + vec2(0.95, 0.15), 4.0).rgb; vec2 bent = p + 2.2 * (wide.rg - 0.5) * vec2(0.3, 1.0);
          float n = texture2D(detail, bent * vec2(0.032, 0.21)).g * 0.57 + texture2D(detail, bent * vec2(0.10, 0.52) + 0.4).b * 0.30 + texture2D(detail, bent * vec2(0.27, 1.25) + 0.7).r * 0.13;
          float cover = smoothstep(0.43, 0.58, wide.b + 0.25 * (n - 0.5)); thread = (cover * (0.15 + 1.5 * smoothstep(0.43, 0.68, n)) + 0.45 * smoothstep(0.56, 0.76, n)) * smoothstep(0.03, 0.3, v.y); thread = min(thread, 1.1);
          c = mix(c, mix(vec3(0.80, 0.83, 0.88) + 0.5 * pow(mu, 6.0), mix(c * 1.25, vec3(1.0, 0.50, 0.32) * (0.45 + 0.8 * pow(mu, 3.0)), exp(-max(v.y, 0.0) * 2.5)), uDawn), thread * 0.5 * (1.0 - uRain) * (1.0 - uNight * 0.97));
        }
        // Under rain the whole sky is one grey cloud with darker folds.
        if (uRain > 0.0) {
          vec2 q = v.xz / (max(v.y, 0.0) + 0.10); float fold = texture2D(detail, q * 0.031 + 0.2).g * 0.60 + texture2D(detail, q.yx * 0.097).r * 0.40;
          c *= 1.0 - 1.5 * uRain * (fold - 0.52 + 0.3 * (texture2D(detail, q * 0.23 + 0.6).b - 0.5)) * smoothstep(0.0, 0.22, v.y);
          // Threads of falling rain in the curtains, blown a little aside
          vec2 h = normalize(v.xz + 1e-5); float side_ = abs(h.x) > abs(h.y) ? h.y / abs(h.x) : 2.0 + h.x / abs(h.y);
          c *= 1.0 - 0.26 * uRain * (texture2D(detail, vec2(side_ * 0.37 + 0.10 * v.y, v.y * 0.03)).r + 0.5 * texture2D(detail, vec2(side_ * 1.1 + 0.30 * v.y, v.y * 0.05 + 0.3)).g - 0.75) * smoothstep(0.0, 0.05, v.y) * exp(-max(v.y, 0.0) * 7.0);
        }
        c += vec3(1.0, 0.94, 0.84) * (smoothstep(0.99985, 0.99995, mu) * 30.0 + 1.2 * pow(mu, 900.0)) * mix(vec3(1.0), vec3(1.0, 0.62, 0.32), uDawn) * (1.0 - uRain) * (1.0 - uNight);
        if (uNight > 0.0) {
          // The half moon, and stars that thin out towards the horizon
          vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), SUN)); float disc = smoothstep(0.99990, 0.99993, mu), half_ = dot(v - SUN, right) / 0.0135;
          c = mix(c, vec3(0.95, 0.96, 0.90) * mix(0.035, 1.0, smoothstep(-0.15, 0.25, half_)), disc);
          vec3 s = v * 150.0, cell = floor(s), at = fract(s) - 0.5; float h = fract(sin(dot(cell, vec3(127.1, 311.7, 74.7))) * 43758.5453);
          c += (1.0 - disc) * step(0.985, h) * smoothstep(0.22, 0.02, length(at)) * mix(vec3(0.6, 0.75, 1.0), vec3(1.0, 0.85, 0.65), fract(h * 977.0)) * (0.12 + 0.8 * pow(fract(h * 331.0), 6.0)) * smoothstep(0.02, 0.3, v.y) * (1.0 - thread * 0.8);
        }
        // Beyond the edge of the map the haze goes on below the horizon; the ground is seen only far down in it.
        c = mix(c, vec3(0.20, 0.19, 0.13) * uLit, smoothstep(-0.08, -0.5, v.y));
        if (cameraPosition.y > 1200.0 && v.y < -0.004 && winter < 0.5 && uDeck + uFog < 0.5) {
          float away = cameraPosition.y / -v.y; vec2 q = cameraPosition.xz + v.xz * away;
          if (max(abs(q.x), abs(q.y)) > ${(WIDE / 2 - 1500).toFixed(1)}) {
            // As the ground's own shader treats the picture from far off
            vec3 g = texture2D(far, abs(mod(q / ${WIDE.toFixed(1)} + 0.5, 2.0) - 1.0) * vec2(-1.0) + 1.0).rgb;
            g /= 1.0 + 1.5 * max(dot(g, vec3(0.3, 0.6, 0.1)) - 0.16, 0.0); g.b = min(g.b, 0.72 * g.g + 0.10 * g.r); g += vec3(0.022, 0.032, 0.010) * smoothstep(0.11, 0.015, dot(g, vec3(0.3, 0.6, 0.1)));
            g = aloft(g, away, cameraPosition.y);
            g *= vec3(1.0, 0.93, 0.82) * 1.09 + vec3(0.060, 0.084, 0.092);
            c = mix(skyColor(v), veil(g * uLit, v * away, cameraPosition.y), smoothstep(0.0, -0.075, v.y));
          }
        }
        float y = cameraPosition.y, open = 1.0;
        if (uFog > 0.0) open = y > ${FOG_TOP.toFixed(1)} ? smoothstep(-0.03, 0.02, v.y) : exp(-(${FOG_TOP.toFixed(1)} - y) / max(v.y, 0.0005) / ${FOG_THICK.toFixed(1)});
        else if (uDeck > 0.0 && y > ${LID.toFixed(1)}) open = exp(-(v.y > 0.0 ? max(${ROOF.toFixed(1)} - y, 0.0) : min(y, ${ROOF.toFixed(1)}) - ${LID.toFixed(1)}) / max(abs(v.y), 0.0005) / 130.0);
        if (open < 1.0) c = mix(shroud(v, y), c, open);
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

const SPREAD = 76_000, BASE = 2050, WIND = [0.8, 0.6];
/** Where the clouds stand */
export const CLOUDS = (() => {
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
      const at = new Vector3(p.x + (rnd() - 0.5) * 5200, p.y, p.z + (rnd() - 0.5) * 3800), small = size * (0.4 + rnd() * 0.5), kind = Math.floor(rnd() * 8);
      // Seen from the airfield one right behind the other would look like two storeys: it stands to the side instead.
      const apart = Math.atan2(at.x, at.z) - Math.atan2(p.x, p.z), off = Math.atan2(Math.sin(apart), Math.cos(apart)), room = 0.42 * (size + small) / Math.hypot(at.x, at.z);
      if (Math.abs(off) < room) { const turn = (off < 0 ? -room : room) - off, c = Math.cos(turn), s = Math.sin(turn), { x, z } = at; at.x = x * c + z * s; at.z = z * c - x * s; }
      // The sky over the airfield stays open.
      if (Math.abs(at.x) < 2600 && Math.abs(at.z) < 12_000) at.x = (at.x < 0 ? -1 : 1) * 2600;
      list.push({ p: at, size: small, kind });
    }
  }
  // The small ones of a fair day: lines of them along the wind, one thinning out where the next begins
  for (let street = 0; street < 26; street++) {
    let x = (rnd() - 0.5) * SPREAD, z = (rnd() - 0.5) * SPREAD;
    for (let i = 4 + Math.floor(rnd() * 7); i > 0; i--) {
      x += WIND[0] * (1300 + rnd() * 1900) + (rnd() - 0.5) * 900; z += WIND[1] * (1300 + rnd() * 1900) + (rnd() - 0.5) * 900;
      const size = 420 + 1000 * rnd() * rnd(), kind = Math.floor(rnd() * 8) + (rnd() < 0.5 ? 0 : 10), y = BASE - 40 + rnd() * 140;
      if ((Math.abs(x) < 2600 && Math.abs(z) < 12_000) || Math.max(Math.abs(x), Math.abs(z)) > SPREAD / 2) continue;
      if (!list.some((c) => Math.hypot(c.p.x - x, c.p.z - z) < (c.size + size) * 0.5)) list.push({ p: new Vector3(x, y, z), size, kind });
    }
  }
  return list;
})();

/** How deep inside a cloud this place is, 0 to 1. Close by the pictures fade, and whoever draws the pilot's view fills in the white. */
export function inCloud(p: Vector3) {
  let most = 0;
  for (const c of CLOUDS) {
    const x = p.x - c.p.x, z = p.z - c.p.z, y = (p.y - c.p.y - c.size * 0.19) * 2;
    if (Math.abs(y) > c.size * 0.5) continue;
    // Its side is ragged: one flies through a few shreds first.
    const torn = 0.016 * (Math.sin(p.x / 83 + p.y / 41) + Math.sin(p.z / 67 - p.y / 53) + Math.sin((p.x - p.z) / 29));
    most = Math.max(most, Math.min(1, Math.max(0, (0.47 + torn - Math.sqrt(x * x + y * y + z * z) / c.size) / 0.08)));
  }
  return most;
}

/** The heaps of every cloud from above, one byte a dot: what hides the sun from the land */
function cloudPlan() {
  const n = 2048, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!, m = n / SPREAD;
  c.width = c.height = n;
  g.fillStyle = '#000'; g.fillRect(0, 0, n, n);
  for (const { p, size, kind } of CLOUDS) {
    // Several heaps in a drawn-out row make one cloud, with smaller ones round its rim.
    const lean = kind * 0.7 + p.x, c0 = Math.cos(lean), s0 = Math.sin(lean);
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4 + kind + p.z, out = i < 5 ? 0.16 : 0.33 + 0.07 * Math.sin(i * 5 + p.x), x = Math.cos(a) * out * 1.15, z = Math.sin(a) * out * 0.72;
      const r = size * (i < 5 ? 0.20 : 0.085 + 0.05 * Math.abs(Math.sin(i * 3 + p.z))) * m, u = (p.x + (x * c0 - z * s0) * size) * m + n / 2, v = (p.z + (x * s0 + z * c0) * size) * m + n / 2;
      const soft = g.createRadialGradient(u, v, r * 0.3, u, v, r * 1.25);
      soft.addColorStop(0, 'rgba(255,0,0,.8)'); soft.addColorStop(1, 'rgba(255,0,0,0)');
      g.fillStyle = soft; g.fillRect(u - r * 1.25, v - r * 1.25, 2.5 * r, 2.5 * r);
    }
  }
  const all = g.getImageData(0, 0, n, n).data, dots = new Uint8Array(n * n);
  for (let k = 0; k < dots.length; k++) dots[k] = all[k * 4];
  c.width = c.height = 0;
  const t = new DataTexture(dots, n, n, RedFormat);
  t.unpackAlignment = 1; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

let plan: DataTexture | undefined;
/** Whatever stands on the land lies in the same shadows: put these uniforms and OVERCAST into its shader. */
export const overcast = () => ({ shade: { value: plan ??= cloudPlan() } });
/** How much cloud stands between the sun and this place, 0 to 1. The airfield, whose buildings and jets know nothing of clouds, stays in the sun. Needs uSun. */
export const OVERCAST = `uniform sampler2D shade;
  float overcast(vec3 w){
    float below = ${(BASE + 130).toFixed(1)} - w.y;
    return texture2D(shade, (w.xz + uSun.xz / max(uSun.y, 0.12) * max(below, 0.0)) / ${SPREAD.toFixed(1)} + 0.5).r * smoothstep(0.0, 300.0, below) * smoothstep(0.7, 1.0, length(w.xz / vec2(1600.0, 4200.0)));
  }`;

/** Fair-weather cumulus: pictures of ray-marched volumes that turn to the viewer. */
export function createClouds(sheet: Texture) {
  const list = [...CLOUDS], count = list.length;
  const at = new InstancedBufferAttribute(new Float32Array(count * 4), 4), kind = new InstancedBufferAttribute(new Float32Array(count), 1);
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0, -1, -1, 1, 1, -1, 1, -1, 1, 1, 1, 1, 1]), 3));
  // The picture that turns to the viewer, and a flat one: the underside from below, the heaps from above
  g.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]);
  g.setAttribute('at', at);
  g.setAttribute('kind', kind);
  g.instanceCount = count;

  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: { ...WEATHER, sheet: { value: sheet } },
    vertexShader: `attribute vec4 at; attribute float kind; varying vec2 u; varying vec3 w, bulge; varying float fade, low; varying vec4 under;
      void main(){
        vec3 to = normalize(cameraPosition - at.xyz);
        vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), to));
        vec3 up = normalize(mix(vec3(0.0, 1.0, 0.0), cross(to, r), 0.75));
        float k = mod(kind, 10.0), x = kind >= 10.0 ? -position.x : position.x;
        low = position.y; u = vec2((mod(k, 4.0) + x * 0.496 + 0.5) * 0.25, (floor(k / 4.0) + 1.0 - (0.006 + position.y * 0.988)) * 0.5);
        w = at.xyz + (r * position.x + up * position.y) * at.w * 0.5;
        bulge = r * position.x * 0.9 + up * (position.y * 1.5 - 0.6);
        // It stays whole until the white of its inside takes over, see inCloud.
vec3 far = cameraPosition - at.xyz - vec3(0.0, at.w * 0.19, 0.0); fade = smoothstep(0.36, 0.47, length(far * vec3(1.0, 2.0, 1.0)) / at.w);
        under = vec4(0.0);
        if (position.z > 0.5) {
          vec3 near = normalize(vec3(to.x, 0.0, to.z) + vec3(1e-4, 0.0, 0.0));
          w = at.xyz + (r * position.x * 0.47 + near * position.y * 0.36) * at.w; w.y += at.w * 0.012;
          under = vec4(position.xy, smoothstep(0.03, 0.16, -to.y), 1.0); u = w.xz / at.w * 5.0 + kind * 7.3; low = 0.0; bulge = r * position.x * 0.8 + near * position.y * 0.6 - vec3(0.0, 0.5, 0.0);
          if (to.y > 0.30) { w.y += at.w * 0.10; w.xz += near.xz * at.w * 0.04; under.zw = vec2(smoothstep(0.30, 0.62, to.y), 2.0); low = 1.0; u = vec2(clamp(at.w / 2000.0, 0.25, 1.0)); }
          else if (to.y > -0.03) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        } else fade *= 1.0 - 0.85 * smoothstep(0.55, 0.85, to.y); // from steeply above its side would stand up like a board
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `varying vec2 u; varying vec3 w, bulge; varying float fade, low; varying vec4 under; uniform sampler2D sheet;
      ${AIR}
      float lump(vec2 p){ vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(dot(i, vec2(12.7, 78.2)), dot(i + vec2(1.0, 0.0), vec2(12.7, 78.2)), dot(i + vec2(0.0, 1.0), vec2(12.7, 78.2)), dot(i + 1.0, vec2(12.7, 78.2)))) * 437.58); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
      void main(){
        vec4 t; float thin = 0.0;
        if (under.w > 1.5) {
          // From above: round heaps, higher towards the middle, each bright on the side of the sun and blue in the hollows
          float h[2]; float thick = 0.0; vec2 on = w.xz / u.x, bend = 210.0 * vec2(heap(on / 330.0), heap(on.yx / 330.0 + 9.0)) + 50.0 * vec2(heap(on.yx / 90.0 + 4.0), heap(on / 90.0)); // a small cloud has small heaps
          for (int i = 0; i < 2; i++) {
            vec2 p = on + float(i) * normalize(SUN.xz) * 70.0; p += bend;
            float heaps_ = 0.50 * puff(p / 760.0) + 0.30 * puff(mat2(0.80, -0.60, 0.60, 0.80) * p / 310.0 + 7.0) + 0.14 * puff(mat2(0.47, 0.88, -0.88, 0.47) * p / 120.0 + 3.0) + 0.06 * heap(p / 42.0);
            h[i] = heaps_; if (i == 0) thick = 1.0 - length(under.xy) + (heaps_ - 0.55) * 1.25;
          }
          t = vec4(clamp(0.34 + 0.34 * h[0] + 2.1 * (h[0] - h[1]) + 0.22 * smoothstep(0.1, 0.8, thick), 0.12, 1.0), 0.62 + 0.3 * h[0], 0.0, smoothstep(0.02, 0.32, thick) * under.z);
        } else if (under.w > 0.5) {
          // Lumps and ragged edges; thin at the rim, where the light of the sides comes through
          float rough = 0.45 * lump(u) + 0.3 * lump(u * 2.3 + 5.0) + 0.16 * lump(u * 5.1) + 0.09 * lump(u * 11.7), thick = 1.0 - length(under.xy) + (rough - 0.5) * 1.3, deep = smoothstep(0.0, 0.7, thick);
          t = vec4(mix(0.75, 0.10, deep) + 0.5 * (rough - 0.5), 0.85 - 0.42 * deep + 0.5 * (rough - 0.5), 0.0, smoothstep(0.0, 0.5, thick) * under.z);
        } else {
          t = texture2D(sheet, u);
          // Light gets through near the edge: a blurred copy of the outline tells how near that is.
          thin = 1.0 - texture2D(sheet, u, 3.5).a; thin *= thin * smoothstep(0.18, 0.45, low);
          // The picture ends in a straight line; the real base is ragged.
          t.a *= smoothstep(0.0, 0.10, low - 0.05 * lump(w.xz / 210.0 + w.y / 70.0) - 0.05 * lump(w.xz / 75.0 + w.y / 25.0));
        }
        if (under.w > 0.5) t.a *= smoothstep(1.0, 0.82, max(abs(under.x), abs(under.y)));
        if (t.a < 0.004) discard;
        vec3 ray = w - cameraPosition;
        float mu = max(dot(normalize(ray), SUN), 0.0);
        // Thick clouds are grey underneath, where the sun reaches last.
        float base = mix(0.56, 1.0, smoothstep(0.02, 0.36, low));
        // The pictures were lit from above. A low sun lights the side turned to it; a cloud before the sun is dark inside and its rim glows.
        vec3 sight = normalize(ray); float lit = smoothstep(-0.75, 0.85, dot(bulge - sight * sqrt(max(1.0 - dot(bulge, bulge), 0.0)), SUN));
        lit = under.w > 1.5 ? 1.0 : mix(1.0, 0.16 + 1.05 * lit, mix(0.45, 1.0, uDawn));
        vec3 c = vec3(1.0, 0.93, 0.84) * mix(vec3(1.0), vec3(1.0, 0.58, 0.36), uDawn) * t.r * 1.35 * base * lit + vec3(0.30, 0.40, 0.56) * mix(vec3(1.0), vec3(0.80, 0.55, 0.55), uDawn) * t.g * 0.8;
        // Under rain they are torn grey rags below the closed cover, darker than it.
        c = mix(c, skyColor(normalize(ray)) * (0.52 + 0.42 * t.r), uRain);
        c = c * mix(1.0, 0.030, uNight) * mix(vec3(1.0), vec3(0.75, 0.9, 1.25), uNight) + uFlash * 0.5 * t.r;
        c += vec3(1.0, 0.9, 0.74) * uLit * (pow(mu, 8.0) * (1.0 - t.a) * 1.4 + (0.25 * pow(mu, 5.0) + 1.1 * pow(mu, 40.0)) * thin) * (1.0 - uRain);
        // From down in the fog nothing of them is seen.
        gl_FragColor = vec4(veil(c, ray, cameraPosition.y), t.a * fade * (1.0 - 0.45 * uRain) * (uFog > 0.0 ? smoothstep(0.02, 0.6, fogged(cameraPosition.y, w.y, length(ray))) : 1.0) * (uDeck > 0.0 && cameraPosition.y < ${ROOF.toFixed(1)} ? smoothstep(0.02, 0.6, decked(cameraPosition.y, w.y, length(ray))) : 1.0));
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
