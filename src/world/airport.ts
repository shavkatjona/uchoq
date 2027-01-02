import { createMirror } from './mirror';
import { SIGHT } from './nightsight';
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Group, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry,
  Points, Quaternion, RGFormat, Scene, ShaderMaterial, UnsignedByteType, Vector2, Vector3, Vector4, WebGLRenderTarget, type Camera, type Object3D, type WebGLRenderer,
} from 'three';
import type { Assets, ParkedJet } from '../assets';
import { columns, corners, summed } from '../pack';
import type { PlaneId } from '../planes';
import { EXITS, LINED, PAVED, SHELTERS, STANDS, TAXI, along, type Path, type Route, type Strip } from '../sim/field';
import { RUNWAY } from '../sim/terrain-height';
import { AIR, SPILL, FOG_THICK, FOG_TOP, LID, SUN_DIR, WEATHER } from './air';
import { createBustle } from './bustle';
import { grit } from './grit';
import { HALL, Builder, M, TALL, solidMaterial, type Skin } from './solid';

/** The lamps in the runway's middle line lie beside the seam, this far from it */
const INSET = 0.6;
const L = RUNWAY.halfLength, W = RUNWAY.halfWidth;

/** Where wind socks hang */
const SOCKS = [[60, 960], [-60, -960]];

// ---------------------------------------------------------------- paving

function paving(a: Assets, mirror: ReturnType<typeof createMirror>['uniforms']) {
  const p: number[] = [], side: number[] = [], size: number[] = [], index: number[] = [];
  const corner = (x: number, z: number, dx: number, dz: number, w: number, l: number, kind: number, soft: number) => { p.push(x + dx, 0.02, z + dz); side.push(dx, dz, kind); size.push(w / 2, l / 2, soft); return p.length / 3 - 1; };
  const lay = ({ x, z, w, l, kind, soft }: Strip) => {
    // Cut lengthwise, so that no triangle is thinner than the depth buffer can hold.
    const cuts = Math.max(1, Math.round(l / 200));
    for (let i = 0; i < cuts; i++) {
      const z0 = -l / 2 + l * i / cuts, z1 = -l / 2 + l * (i + 1) / cuts;
      const [q0, q1, q2, q3] = [[-w / 2, z1], [w / 2, z1], [w / 2, z0], [-w / 2, z0]].map(([dx, dz]) => corner(x, z, dx, dz, w, l, kind, soft ?? 0));
      index.push(q0, q1, q2, q0, q2, q3);
    }
  };
  PAVED.forEach(lay);
  // Rounded inside corners where strips meet
  const fillet = (x: number, z: number, sx: number, sz: number, r: number, kind = TAXI) => {
    const c = corner(x, z, 0, 0, 1e4, 1e4, kind, 0.1), arc = Array.from({ length: 9 }, (_, i) => { const t = i / 8 * Math.PI / 2; return corner(x + sx * r * (1 - Math.sin(t)), z + sz * r * (1 - Math.cos(t)), 0, 0, 1e4, 1e4, kind, 0.1); });
    for (let i = 0; i < 8; i++) index.push(...(sx * sz > 0 ? [c, arc[i], arc[i + 1]] : [c, arc[i + 1], arc[i]]));
  };
  for (const z of EXITS) for (const s of [1, -1]) { fillet(W + 2, z + s * 10.5, 1, s, 26); fillet(140.5, z + s * 10.5, -1, s, 22); }
  for (const s of [1, -1]) { fillet(159.5, 1030 + s * 9.5, 1, s, 20); }
  fillet(249.5, 1020.5, -1, -1, 20);
  const g = new BufferGeometry(), f = (q: number[]) => new BufferAttribute(new Float32Array(q), 3);
  g.setAttribute('position', f(p)); g.setAttribute('side', f(side)); g.setAttribute('size', f(size)); g.setIndex(index);
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -80,
    uniforms: { ...WEATHER, sheet: { value: a.materials }, grain: { value: a.detail }, stones: { value: grit() }, ...mirror, jet: { value: new Vector4() }, wheel: { value: new Vector3() } },
    vertexShader: `attribute vec3 side, size; varying vec3 w, vSide, vSize;
      void main(){ w = position; vSide = side; vSize = size; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `precision highp sampler2DArray;
      varying vec3 w, vSide, vSize; uniform sampler2DArray sheet; uniform sampler2D grain, stones; uniform vec4 jet; uniform vec3 wheel; uniform sampler2D glass; uniform float show; uniform vec2 across;
      ${AIR} ${SPILL}
      /** What stands on the paving, mirrored: its colour before the film's curve was laid over it, and how much of it there is */
      vec4 stood(vec4 m){
        if (m.a < 0.01) return vec4(0.0);
        vec3 y = min(pow(m.rgb / m.a, vec3(2.2)), 0.97), a = 2.51 - 2.43 * y, b = 0.59 * y - 0.03;
        return vec4((b + sqrt(b * b + 0.56 * y * a)) / (2.0 * a) / toneMappingExposure, m.a);
      }
      vec3 photo(float layer, vec2 p){ return texture(sheet, vec3(p, layer)).rgb; }
      /** The same picture at two sizes and turns, so the eye finds no repeat. */
      vec3 broken(float layer, vec2 p, float size, float n){
        vec2 q = mat2(0.80, -0.60, 0.60, 0.80) * p;
        return mix(photo(layer, p / size), photo(layer, q / (size * 1.37) + 0.37), smoothstep(0.35, 0.65, n));
      }
      /** A thin line of true width: from afar it fades instead of growing to a whole pixel. */
      float seam(float away, float half_, float pixel){ return smoothstep(half_ + 0.6 * pixel + 0.004, max(half_ - 0.6 * pixel, 0.0), away) * min(1.0, 2.0 * half_ / pixel); }
      void main(){
        vec3 ray = w - cameraPosition; float d = length(ray); vec2 p = w.xz;
        vec3 g1 = texture2D(grain, p / 1.7).rgb - 0.5, g2 = texture2D(grain, p.yx / 13.0 + 0.2).rgb - 0.5, g3 = texture2D(grain, p / 97.0).rgb - 0.5, g4 = texture2D(grain, p.yx / 410.0).rgb - 0.5;
        float kind = floor(vSide.z + 0.5), rim = min(vSize.x - abs(vSide.x), vSize.y - abs(vSide.y));
        float n = clamp(0.5 + 1.8 * g3.g, 0.0, 1.0);
        vec2 px = fwidth(p) + 1e-4;
        // Stones at their true size, 5 to 15 mm, and once more four times larger and turned for the roughness seen from further off
        vec3 s1 = texture2D(stones, p / 1.7).rgb - vec3(0.5, 0.5, 0.72), s2 = texture2D(stones, mat2(0.80, -0.60, 0.60, 0.80) * p / 7.3).rgb - vec3(0.5, 0.5, 0.72);
        float rough = s1.r * 0.75 + s1.g * 0.55 + s1.b * 0.45 + s2.r * 0.26 + s2.g * 0.16 + s2.b * 0.10;
        vec3 c;
        if (kind == 0.0 || kind == 1.0 || kind == 3.0) {
          c = kind == 0.0 ? vec3(0.150, 0.146, 0.139) : kind == 1.0 ? vec3(0.176, 0.170, 0.158) : vec3(0.138, 0.133, 0.124);
          // Laid in lanes 7.5 m wide, each of its own batch, with a thin tar seam between them; a few squares were cut out and laid anew
          vec2 lane = floor(p / vec2(7.5, 233.0)), cut = floor(p / vec2(7.5, 22.0)); float batch = fract(sin(dot(lane, vec2(12.9, 78.2))) * 4375.5), pick = fract(sin(dot(cut, vec2(12.9, 78.2))) * 4375.5);
          vec2 to = abs(fract(p / vec2(7.5, 45.0) + 0.5) - 0.5) * vec2(7.5, 45.0) + vec2(g1.g, g1.r) * 0.02;
          // Cracks right across, run along and filled with tar: they wander, and each ends where a lane was laid better
          float band = floor(p.y / 19.0), which = fract(sin(band * 12.9 + kind) * 4375.5), laid = fract(sin(dot(vec2(band, floor(p.x / 7.5)), vec2(39.3, 11.7))) * 917.3);
          float crack = abs(p.y - (band + 0.3 + 0.4 * which) * 19.0 + 0.55 * sin(p.x * 0.43 + which * 40.0) + 0.17 * sin(p.x * 1.55 + which * 90.0) + 0.05 * sin(p.x * 4.7 + which * 11.0) + 0.02 * s2.r);
          c *= 1.0 - 0.55 * step(0.42, which) * step(0.3, laid) * seam(crack, 0.022 + 0.022 * laid, max(px.y, px.x)) * exp(-d / 220.0);
          if (kind == 0.0) {
            // Steel rings of the lamps in the middle
            vec2 ring = vec2(p.x - ${INSET.toFixed(2)}, (fract((p.y - ${L.toFixed(1)}) / 15.0 + 0.5) - 0.5) * 15.0);
            if (d < 120.0) { float o = length(ring); c = mix(c, vec3(0.055) + 0.20 * smoothstep(0.03, 0.0, abs(o - 0.10)), smoothstep(0.15 + px.y, 0.13, o) * min(1.0, 0.2 / px.y)); }
            float fresh = step(0.972, pick); vec2 in_ = abs(fract(p / vec2(7.5, 22.0)) - 0.5) * vec2(7.5, 22.0), hem = vec2(3.75, 11.0) - in_;
            c *= 1.0 + (batch - 0.5) * 0.13 - 0.20 * fresh;
            c *= 1.0 - 0.55 * max(seam(to.x, 0.018, px.x), seam(to.y, 0.014, px.y) * 0.8) - 0.4 * fresh * seam(hem.y, 0.03, px.y);
            // Hair cracks, only here and there, mended with tar
            float worn = smoothstep(0.60, 0.85, n + 0.35 * g2.b);
            if (worn > 0.0 && d < 160.0) c *= 1.0 - worn * 0.55 * smoothstep(0.085, 0.045, dot(photo(9.0, p / 3.3), vec3(0.333))) * exp(-d / 60.0);
            // Rubber from thousands of landings, thickest where the wheels first touch; two tracks, not one
            vec3 t1 = texture2D(grain, vec2(p.x / 2.3, p.y / 390.0)).rgb, t2 = texture2D(grain, vec2(p.x / 0.9 + 0.4, p.y / 210.0)).rgb;
            float wheels = exp(-pow((abs(p.x) - 2.0) / 2.0, 2.0)) + 0.35 * exp(-pow(p.x / 6.5, 2.0));
            float zone = exp(-pow((abs(p.y) - 990.0) / 175.0, 2.0)) + 0.13;
            c *= 1.0 - 0.80 * clamp((t1.g + 0.55 * t2.r + 0.45 * t2.g - 0.62) * 1.5, 0.0, 1.0) * min(wheels * zone, 1.0);
          } else {
            // Taxiways: laid in strips of five metres, mended square by square, dusty along the edge where no wheel rolls
            float across = abs(fract(vSide.x / 5.0) - 0.5) * 5.0, mend = step(0.955, pick); vec2 hem = vec2(3.75, 11.0) - abs(fract(p / vec2(7.5, 22.0)) - 0.5) * vec2(7.5, 22.0);
            float edge = max(px.x, px.y); c *= 1.0 - 0.38 * seam(2.5 - across, 0.016, edge) - mend * (0.17 + 0.35 * max(seam(hem.x, 0.03, px.x), seam(hem.y, 0.03, px.y)));
            float worn = smoothstep(0.52, 0.80, n + 0.35 * g2.b); if (worn > 0.0 && d < 160.0) c *= 1.0 - worn * 0.5 * smoothstep(0.085, 0.045, dot(photo(9.0, p / 3.9), vec3(0.333))) * exp(-d / 60.0);
            c = mix(c, vec3(0.215, 0.190, 0.145), 0.5 * smoothstep(3.2, 0.2, rim + 2.2 * g2.g + 1.6 * g3.r));
          }
          if (kind != 0.0) c *= (1.0 + (batch - 0.5) * 0.08 - 0.4 * seam(to.y, 0.014, px.y)) * (1.0 - 0.16 * exp(-pow(vSide.x / 2.5, 2.0)) * step(kind, 1.5));
          c *= 1.0 + rough * 1.15;
          // Old drips of oil and scuffs, a few in every lane
          vec2 spot = floor(p / 3.1); float chance = fract(sin(dot(spot, vec2(41.3, 289.1))) * 733.1); vec2 off = (fract(p / 3.1) - 0.5 - (vec2(fract(chance * 91.7), fract(chance * 371.3)) - 0.5) * 0.7) * 3.1;
          c *= 1.0 - 0.32 * step(chance, 0.22) * smoothstep(0.10 + 1.6 * chance, 0.0, length(off + g1.rg * 0.35)) * exp(-d / 140.0);
        } else if (kind == 2.0) {
          // Concrete poured in 5 m squares, each a little different, four to a picture; stains shift from square to square
          vec2 cell = floor(p / 10.0); float pick = fract(sin(dot(cell, vec2(12.7, 311.7))) * 437.5), turn = floor(pick * 4.0);
          vec2 q = fract(p / 10.0) - 0.5;
          q = turn < 1.0 ? q : turn < 2.0 ? vec2(-q.y, q.x) : turn < 3.0 ? -q : vec2(q.y, -q.x);
          c = textureGrad(sheet, vec3(q + 0.5, 8.0), dFdx(p / 10.0), dFdy(p / 10.0)).rgb;
          float plain = dot(c, vec3(0.333));
          vec2 slab = floor(p / 5.0); float tone = fract(sin(dot(slab, vec2(41.3, 17.9))) * 917.3);
          // Most squares are clean: heavy stains only on some
          vec3 bare = vec3(0.40, 0.380, 0.342) * (0.90 + 0.22 * plain);
          c = mix(c, bare, 0.45 + 0.55 * step(0.12, fract(pick * 7.0)) * smoothstep(0.42, 0.26, plain));
          c *= 0.70 * (0.90 + 0.20 * tone);
          vec2 gap = abs(fract(p / 5.0 + 0.5) - 0.5) * 5.0;
          c *= 1.0 - 0.62 * max(seam(gap.x, 0.022, px.x), seam(gap.y, 0.022, px.y));
          c *= 1.0 + rough * 0.55;
        } else {
          c = mix(broken(11.0, p, 3.4, n) * vec3(1.02, 0.95, 0.82), vec3(0.20, 0.17, 0.12), 0.45) * (1.0 + s2.r * 0.5 + s2.g * 0.5);
        }
        c *= clamp(1.0 + g2.g * 0.16 * exp(-d / 300.0) + g3.b * 0.26 + g4.r * 0.24, 0.45, 1.6);
        // The sky mirrored in worn stone, seen only at a flat angle
        vec3 back = kind < 3.5 ? skyColor(normalize(vec3(ray.x, mix(0.25 * d, abs(ray.y) + 0.04 * d + g1.r * 0.03 * d, uRain), ray.z))) : vec3(0.0);
        vec2 here = vec2(1.0 - gl_FragCoord.x / across.x, gl_FragCoord.y / across.y);
        if (show > 0.0 && kind < 3.5) {
          // A wet rough floor draws everything out downwards
          float long_ = min(6.0 / d, 0.10); vec4 m = vec4(0.0); if (textureLod(glass, here, 4.0).a > 0.0) {
            for (int i = 0; i < 3; i++) m += textureLod(glass, here + vec2(0.10 * g1.g, (float(i) - 1.0 + g1.r) * 0.2) * long_, 1.0);
            m = stood(m / 3.0); back = mix(back, m.rgb, show * m.a);
          }
          c = mix(c, back, 0.50 * show * pow(1.0 - min(abs(ray.y) / d, 1.0), 3.0)); // a film of water everywhere, thinner than in the puddles
        }
        if (kind < 3.5) c += back * mix(0.055, 0.62, uRain) * pow(1.0 - min(abs(ray.y) / d, 1.0), 6.0 - 2.5 * uRain); // wet, it mirrors much more
        // Wet stone is darker, and concrete, which drinks water, still darker in patches.
        c *= 1.0 - uRain * (kind == 2.0 ? 0.40 + 0.16 * clamp(0.5 + 2.2 * g3.b + g2.r, 0.0, 1.0) : 0.3);
        if (uRain > 0.0 && kind < 3.5) {
          // Water stands in the hollows, a film that mirrors like glass; drops keep it from being quite smooth
          vec2 lie = texture2D(grain, p / (kind == 2.0 ? vec2(53.0, 71.0) : vec2(37.0, 260.0)) + 0.1, kind == 2.0 ? 1.7 : 0.0).rg;
          float pool = smoothstep(0.50, 0.78, 0.6 * lie.x + 0.4 * lie.y + 0.35 * g3.r + 0.12 * g2.r) * (1.0 - 0.3 * smoothstep(0.1, 0.4, s1.r)), flat2 = 1.0 - min(abs(ray.y) / d, 1.0);
          if (kind == 2.0) {
            // On the level concrete it stands in flat puddles with a clear edge, that show the folds of the cloud.
            pool = smoothstep(0.580, 0.630, 0.6 * lie.x + 0.4 * lie.y + 0.30 * g3.r + 0.07 * g2.r + 0.03 * g1.g); c *= mix(vec3(1.0), vec3(0.90, 0.97, 1.08), uRain);
            vec3 v = vec3(ray.x, abs(ray.y), ray.z) / d; v.xz += 0.03 * g1.rb * exp(-d / 30.0); vec2 q = v.xz / (v.y + 0.10);
            back = skyColor(v) * (1.0 - 1.5 * (texture2D(grain, q * 0.031 + 0.2).g * 0.60 + texture2D(grain, q.yx * 0.097).r * 0.40 - 0.52) * smoothstep(0.0, 0.22, v.y));
            if (show > 0.0) { vec4 m = stood(textureLod(glass, here + 0.02 * g1.rb * exp(-d / 30.0), 0.0)); back = mix(back, m.rgb, m.a * show); }
          }
          c = mix(c, c * 0.62 + back * (0.03 + 0.92 * pow(flat2, 4.0)), pool * (kind == 2.0 ? 0.96 : 0.85) * uRain);
        }
        // Fog lays dew on it: darker, without the sun's warm tone, and at a flat angle a dull sheen of the white air
        if (uFog > 0.0) { c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))) * vec3(0.94, 1.0, 1.06), 0.55) * (0.66 - 0.14 * clamp(0.5 + 2.2 * g3.b + g2.r, 0.0, 1.0)); if (kind < 3.5) c += FOGGY * 0.30 * pow(1.0 - min(abs(ray.y) / d, 1.0), 4.0) * (0.7 + 1.5 * g3.r + 0.8 * g2.g); }
        // Under the jet little of the sky is seen: a soft shade below the body and wings, a dark one where each tyre stands
        if (jet.w > 0.0) {
          vec2 off = p - jet.xy, q = vec2(dot(off, vec2(cos(jet.z), -sin(jet.z))), dot(off, vec2(sin(jet.z), cos(jet.z))));
          float under = 0.42 * exp(-pow(q.x / 1.5, 2.0) - pow(q.y / 5.2, 4.0)) + 0.26 * exp(-pow(q.x / 4.2, 2.0) - pow((q.y - 1.0) / 2.6, 2.0));
          float tyres = 0.0; for (int i = 0; i < 3; i++) { vec2 t = q - (i == 0 ? vec2(0.0, wheel.z) : vec2(i == 1 ? wheel.x : -wheel.x, wheel.y)); tyres += exp(-dot(t * vec2(1.35, 1.0), t * vec2(1.35, 1.0)) / 0.16) ; }
          c *= (1.0 - under * jet.w) * (1.0 - 0.72 * min(tyres, 1.0) * jet.w * jet.w);
        }
        float soft = vSize.z, alpha = smoothstep(0.0, soft, rim + (kind == 4.0 ? (g2.g * 7.0 + g3.g * 6.0) : g1.g * 0.5) * min(soft, 1.0));
        if (kind == 4.0) alpha *= 0.85;
        // The same sun as on the grass around it
        c *= vec3(1.0, 0.93, 0.82) * 1.18;
        vec3 near = uNight > 0.0 && d < 6000.0 ? veil(c * spill(p), ray, cameraPosition.y) * uNight : vec3(0.0);
        gl_FragColor = vec4(air(c, ray, cameraPosition.y) + near, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(g, m);
  mesh.renderOrder = 1;
  return mesh;
}

// ---------------------------------------------------------------- paint on the paving

const WHITE: [number, number, number] = [0.72, 0.71, 0.66], YELLOW: [number, number, number] = [0.72, 0.47, 0.05], RED: [number, number, number] = [0.5, 0.05, 0.03];

function markings(a: Assets) {
  const p: number[] = [], tint: number[] = [], index: number[] = [];
  const quad = (pts: [number, number][], c: number[]) => { const i = p.length / 3; for (const [x, z] of pts) { p.push(x, 0.03, z); tint.push(...c); } index.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const bar = (x: number, z: number, w: number, l: number, c: number[]) => quad([[x - w / 2, z + l / 2], [x + w / 2, z + l / 2], [x + w / 2, z - l / 2], [x - w / 2, z - l / 2]], c);
  /** A painted line through points, of constant width. */
  const line = (q: [number, number][], w: number, c: number[]) => {
    for (let i = 0; i + 1 < q.length; i++) {
      const [x0, z0] = q[i], [x1, z1] = q[i + 1], l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / l * w / 2, nz = (x1 - x0) / l * w / 2;
      quad([[x0 + nx, z0 + nz], [x1 + nx, z1 + nz], [x1 - nx, z1 - nz], [x0 - nx, z0 - nz]], c);
    }
  };
  /** Quarter turn from (x, z), leaving along one axis and arriving along the other. */
  const bend = (x: number, z: number, dx: number, dz: number, alongX: boolean): [number, number][] =>
    Array.from({ length: 21 }, (_, i) => { const t = i / 20 * Math.PI / 2, s = Math.sin(t), c = 1 - Math.cos(t); return alongX ? [x + dx * s, z + dz * c] : [x + dx * c, z + dz * s]; });

  for (let z = -L + 230; z <= L - 230; z += 50) bar(0, z, 0.9, 30, WHITE);
  for (const end of [1, -1]) {
    for (let i = 0; i < 6; i++) for (const s of [1, -1]) bar(s * (3 + i * 3.4), end * (L - 24), 1.8, 32, WHITE);
    bar(0, end * (L + 1), W * 2, 1.8, WHITE);
    // Yellow chevrons on the overrun, where nobody may land
    for (let i = 0; i < 2; i++) for (const s of [1, -1]) line([[0, end * (L + 14 + i * 26)], [s * 20, end * (L + 34 + i * 26)]], 0.9, YELLOW);
    for (const s of [1, -1]) {
      bar(s * 9, end * RUNWAY.aimZ, 7, 48, WHITE);
      for (const [off, n] of [[-150, 3], [150, 2], [300, 1]]) for (let i = 0; i < n; i++) bar(s * (7 + i * 3), end * (RUNWAY.aimZ - off), 1.8, 22, WHITE);
    }
  }
  for (const s of [1, -1]) bar(s * (W - 0.6), 0, 0.9, L * 2, WHITE);
  // Taxiways: a yellow line to follow, a double one at the edge, and the stop line before the runway
  line([[150, -L + 60], [150, L - 60]], 0.3, YELLOW);
  for (const s of [1, -1]) for (const k of [8.9, 9.4]) line([[150 + s * k, -L + 95], [150 + s * k, -372]], 0.15, YELLOW);
  for (const z of EXITS) {
    line([[26, z], [124, z]], 0.3, YELLOW);
    for (const s of [1, -1]) line(bend(124, z, 26, s * 26, true), 0.3, YELLOW);
    // Off the runway the line first runs beside the middle one, then turns away; the big white figures at the ends are left clear
    for (const s of [1, -1]) {
      const outer = Math.abs(z) > 1000, way: [number, number][] = [...bend(26, z, -25, s * 30, true), [1, z + s * 85]];
      if (!outer) line(way, 0.3, YELLOW); else if (s * z < 0) line(way.filter(([x]) => x > 9), 0.3, YELLOW);
    }
    for (const k of [0, 0.6]) line([[68 + k, z - 10.4], [68 + k, z + 10.4]], 0.3, YELLOW);
    for (const k of [-0.6, -1.2]) for (let q = -10; q < 10; q += 1.8) line([[68 + k, z + q], [68 + k, z + q + 0.9]], 0.3, YELLOW);
  }
  // Parking: one line along the apron, a curve and a stop bar for every jet, and red lines nobody may cross
  line([[205, -340], [205, 340]], 0.3, YELLOW);
  for (const z of [-300, 0, 300]) line([[150, z], [205, z]], 0.3, YELLOW);
  for (const z of STANDS) { line(bend(205, z + 16, 16, -16, false), 0.25, YELLOW); line([[221, z], [345, z]], 0.25, YELLOW); line([[325, z - 3], [325, z + 3]], 0.3, WHITE); }
  line([[366, -345], [366, 345]], 0.35, RED);
  line([[259, 342], [259, 1010]], 0.3, YELLOW);
  line([...bend(259, 1010, -20, 20, false), [170, 1030]], 0.3, YELLOW);
  for (const s of [1, -1]) line(bend(170, 1030, -20, s * 20, true), 0.3, YELLOW);
  for (const z of SHELTERS) for (const s of [1, -1]) line(bend(259, z + 12, s * 12, -12, false).concat([[259 + s * 40, z]]), 0.25, YELLOW);
  for (let z = -410; z < 1060; z += 12) bar(500, z, 0.15, 5, WHITE);

  // Runway numbers, drawn as strokes 20 m tall like the real ones
  const digits: Record<string, [number, number][][]> = {
    1: [[[0.5, 0], [0.5, 1]], [[0.5, 0], [0.25, 0.2]]],
    2: [[[0.05, 0.22], [0.12, 0.06], [0.3, 0], [0.7, 0], [0.88, 0.06], [0.95, 0.25], [0.88, 0.45], [0.1, 1], [1, 1]]],
    3: [[[0.05, 0.06], [0.25, 0], [0.75, 0], [0.95, 0.12], [0.95, 0.36], [0.75, 0.48], [0.4, 0.48]], [[0.75, 0.48], [0.95, 0.62], [0.95, 0.88], [0.75, 1], [0.25, 1], [0.05, 0.94]]],
    0: [[[0.25, 0], [0.75, 0], [0.95, 0.15], [0.95, 0.85], [0.75, 1], [0.25, 1], [0.05, 0.85], [0.05, 0.15], [0.25, 0]]],
  };
  for (const [text, end] of [['12', 1], ['30', -1]] as const) {
    [...text].forEach((ch, i) => { for (const s of digits[ch]) line(s.map(([u, v]): [number, number] => [end * ((i - 0.5) * 9 - 3 + u * 6), end * (L - 72 + v * 18)]), 1.5, WHITE); });
  }

  const g = new BufferGeometry(), f = (q: number[]) => new BufferAttribute(new Float32Array(q), 3);
  g.setAttribute('position', f(p)); g.setAttribute('tint', f(tint)); g.setIndex(index);
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -160,
    uniforms: { ...WEATHER, grain: { value: a.detail } },
    vertexShader: 'attribute vec3 tint; varying vec3 w, c0; void main(){ w = position; c0 = tint; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 w, c0; uniform sampler2D grain;
      ${AIR}
      void main(){
        vec3 ray = w - cameraPosition; vec2 p = w.xz;
        float g1 = texture2D(grain, p / 1.1).r - 0.5, g2 = texture2D(grain, p / 9.0).g - 0.5, g3 = texture2D(grain, p.yx / 61.0).b - 0.5, s = texture2D(grain, vec2(p.x / 2.3, p.y / 300.0)).g;
        // Paint wears off where the stones stand up, and tyres blacken it.
        float worn = smoothstep(0.02, 0.30, g1 * 0.8 + g2 * 0.6 + g3 * 0.5 + 0.02), zone = exp(-pow((abs(p.y) - 1010.0) / 300.0, 2.0)) * step(abs(p.x), 14.0) + 0.12;
        vec3 c = c0 * (1.05 + g2 * 0.5) * (1.0 - 0.62 * clamp((s - 0.36) * 2.6, 0.0, 1.0) * zone);
        gl_FragColor = vec4(air(c * vec3(1.0, 0.95, 0.86), ray, cameraPosition.y), (0.94 - 0.62 * worn) * (1.0 - 0.6 * uRain * pow(1.0 - min(abs(ray.y) / length(ray), 1.0), 4.0))); // under a film of water, at a flat angle, little of it is seen
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(g, m);
  mesh.renderOrder = 3; mesh.frustumCulled = false;
  return mesh;
}

// ---------------------------------------------------------------- buildings, vehicles and parked jets

const plain = (r: number, g: number, b: number, gloss = 0): Skin => ({ layer: M.PLAIN, tint: [r, g, b], gloss });
const steel: Skin = { layer: M.STEEL, size: [8, 8] }, ribs: Skin = { layer: M.RIBS, size: [6, 12], gloss: 0.15 }, stucco: Skin = { layer: M.STUCCO, size: [9, 9], tint: [1.05, 1.02, 0.98] };
const panels: Skin = { layer: M.PANELS, size: [7, 7] }, bitumen: Skin = { layer: M.BITUMEN, size: [26, 26] }, olive: Skin = { layer: M.OLIVE, size: [6, 6] };
const black = plain(0.012, 0.013, 0.015), grey = plain(0.22, 0.23, 0.24), white = plain(0.62, 0.62, 0.6), glass = plain(0.02, 0.028, 0.035, 0.9);

/** A hangar whose big doors face the apron (towards -x). */
const HANGAR = { w: 30, deep: 52, eave: 11.5, rise: 5.5, n: 12 };
/** The roof's line: across and up */
const vault = (k: number): [number, number] => { const { w, eave, rise, n } = HANGAR, t = k / n * 2 - 1; return [t * w, eave + rise * (1 - t * t)]; };

function hangar(b: Builder, x: number, z: number, open: number) {
  const { w, deep, eave, rise, n } = HANGAR, roof = vault;
  b.at(x, z);
  b.quad([deep, 0, w], [deep, 0, -w], [deep, eave, -w], [deep, eave, w], steel, [0.72, 1]);
  b.quad([0, 0, w], [deep, 0, w], [deep, eave, w], [0, eave, w], steel, [0.72, 1]);
  b.quad([deep, 0, -w], [0, 0, -w], [0, eave, -w], [deep, eave, -w], steel, [0.72, 1]);
  for (let k = 0; k < n; k++) {
    const [z0, y0] = roof(k), [z1, y1] = roof(k + 1);
    b.quad([-0.8, y1, z1], [deep + 0.6, y1, z1], [deep + 0.6, y0, z0], [-0.8, y0, z0], ribs);
    b.quad([0, eave - 1.5, z0], [0, eave - 1.5, z1], [0, y1, z1], [0, y0, z0], steel, [0.8, 1]);
    b.quad([deep, eave, z1], [deep, eave, z0], [deep, y0, z0], [deep, y1, z1], steel);
    b.quad([-0.8, y0 - 0.5, z0], [-0.8, y1 - 0.5, z1], [-0.8, y1, z1], [-0.8, y0, z0], grey);
  }
  b.box(-0.4, eave - 1.6, 0, 1.4, 1.2, w * 2, grey);
  // Six leaves; the open ones are stacked at the sides and show a dark hall with lamps.
  const leaf = w * 2 / 6, door: Skin = { layer: M.DOOR, tint: [0.95, 1, 1.05] };
  for (let i = 0; i < 6; i++) {
    const c = -w + leaf * (i + 0.5), shut = Math.abs(c) > open * leaf;
    if (shut) b.quad([i % 2 ? 0.3 : 0, 0, c - leaf / 2], [i % 2 ? 0.3 : 0, 0, c + leaf / 2], [i % 2 ? 0.3 : 0, eave - 1.5, c + leaf / 2], [i % 2 ? 0.3 : 0, eave - 1.5, c - leaf / 2], door, [0.78, 1]);
  }
  // Behind shut gates it is dark
  if (!open) b.quad([0.9, 0, -w], [0.9, 0, w], [0.9, eave - 1.5, w], [0.9, eave - 1.5, -w], black);
  else {
    b.indoors = true;
    const d = deep - 0.3, h = eave, y = w - 0.3, wall: Skin = { ...steel, tint: [0.72, 0.76, 0.78] };
    b.quad([d, 0, -y], [d, 0, y], [d, h, y], [d, h, -y], wall); b.quad([0, 0, -y], [d, 0, -y], [d, h, -y], [0, h, -y], wall); b.quad([d, 0, y], [0, 0, y], [0, h, y], [d, h, y], wall);
    b.quad([0, 0.06, y], [d, 0.06, y], [d, 0.06, -y], [0, 0.06, -y], { layer: M.SLABS, size: [10, 10], tint: [0.47, 0.50, 0.50], gloss: 0.12 });
    // The insides of the side leaves and of the gable over the gate are in the dark; the roof from below, its girders and the lamps between them
    for (let k = 0; k < n; k++) {
      const [z0, y0] = roof(k), [z1, y1] = roof(k + 1), q = 0.35;
      b.quad([0, y0 - q, z0], [d, y0 - q, z0], [d, y1 - q, z1], [0, y1 - q, z1], { ...ribs, tint: [0.62, 0.64, 0.66] });
      b.quad([d, h, z0], [d, h, z1], [d, y1 - q, z1], [d, y0 - q, z0], wall);
    }
    b.indoors = false;
  }
  // Workshops along the side, with doors, and pipes on the wall
  b.box(26, 0, w + 3.2, 34, 4.2, 6.4, stucco, bitumen);
  for (let i = 0; i < 5; i++) b.quad([13 + i * 6, 1.2, w + 6.43], [15.4 + i * 6, 1.2, w + 6.43], [15.4 + i * 6, 2.7, w + 6.43], [13 + i * 6, 2.7, w + 6.43], glass);
  for (const q of [-0.62, 0, 0.62]) b.lathe(deep * 0.5, q * w, [[0.8, eave + rise * (1 - q * q)], [0.8, eave + rise * (1 - q * q) + 1.4], [1.1, eave + rise * (1 - q * q) + 1.5], [0, eave + rise * (1 - q * q) + 2.1]], grey, 10);
}

function tower(b: Builder, x: number, z: number) {
  b.at(x, z);
  b.box(0, 0, 0, 24, 7.5, 22, stucco, bitumen);
  b.quad([-12.05, 2, -9], [-12.05, 2, 9], [-12.05, 5.6, 9], [-12.05, 5.6, -9], { layer: M.OFFICE, size: [12, 7.2] });
  b.box(0, 7.5, 0, 8, 22, 8, { ...panels, tint: [1.25, 1.22, 1.15] });
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) b.quad(s < 0 ? [-4.04, 10 + i * 3.2, -0.6] : [0.6, 10 + i * 3.2, 4.04 - 8.08], s < 0 ? [-4.04, 10 + i * 3.2, 0.6] : [-0.6, 10 + i * 3.2, -4.04], s < 0 ? [-4.04, 11.8 + i * 3.2, 0.6] : [-0.6, 11.8 + i * 3.2, -4.04], s < 0 ? [-4.04, 11.8 + i * 3.2, -0.6] : [0.6, 11.8 + i * 3.2, -4.04], glass);
  b.lathe(0, 0, [[5.4, 28], [7.6, 29.8], [7.6, 30.6], [6.2, 30.6]], white, 8, 8);
  b.lathe(0, 0, [[6.1, 30.6], [7.5, 34.6]], { layer: M.CAB, tint: [1.1, 1.15, 1.2], gloss: 0.8 }, 8, 8);
  b.lathe(0, 0, [[8.2, 34.6], [8.2, 35.3], [7.6, 35.6], [0, 36]], white, 8, 8);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; b.bar([Math.cos(a) * 7.5, 30.6, Math.sin(a) * 7.5], [Math.cos(a) * 7.5, 31.7, Math.sin(a) * 7.5], 0.07, grey); }
  for (const [px, pz, h] of [[1.5, 1, 7], [-2, -1, 5], [0, -3, 3.5]]) b.bar([px, 35.8, pz], [px, 35.8 + h, pz], 0.12, plain(0.5, 0.08, 0.05));
}

/** Stretches of a shelter from its mouth inwards, and how much daylight each gets */
const BAYS: [number, number, number][] = [[0, -4, 0.46], [-4, -9, 0.33], [-9, -17, 0.21], [-17, -33, 0.10]];

/** Half-buried concrete shelter; its mouth faces +x before turning. */
function shelter(b: Builder, x: number, z: number, turn: number) {
  b.at(x, z, turn);
  const n = 14, r = 11, h = 8.6, deep = 34, skin: Skin = { layer: M.PANELS, size: [9, 9], tint: [0.92, 0.88, 0.76] };
  b.box(-0.5, 7.25, 0, 0.4, 0.2, 1.6, plain(0.6, 0.6, 0.56, 0.63)); b.bar([-0.5, 7.4, 0], [-0.5, 7.9, 0], 0.08, grey);
  const on = (k: number, q: number): [number, number] => { const t = k / n * Math.PI; return [-Math.cos(t) * q, Math.sin(t) ** 0.8 * h * q / r]; };
  for (let k = 0; k < n; k++) {
    const [z0, y0] = on(k, r), [z1, y1] = on(k + 1, r), [a0, c0] = on(k, r - 1.1), [a1, c1] = on(k + 1, r - 1.1);
    b.quad([0, y0, z0], [-deep, y0, z0], [-deep, y1, z1], [0, y1, z1], skin);
    b.quad([0, c0, a0], [0, y0, z0], [0, y1, z1], [0, c1, a1], { ...skin, tint: [1, 0.97, 0.88] });
    // Daylight comes in at the mouth and dies away towards the back, on the vault as on the floor
    BAYS.forEach(([from, to, light], i) => {
      b.quad([to, c0, a0], [from, c0, a0], [from, c1, a1], [to, c1, a1], { ...skin, tint: [light, light * 0.97, light * 0.9] });
      if (!k) b.quad([to, 0.03, r - 1.2], [from, 0.03, r - 1.2], [from, 0.03, 1.2 - r], [to, 0.03, 1.2 - r], { layer: M.SLABS, size: [6, 6], tint: [light * (i ? 1 : 1.5), light * (i ? 0.97 : 1.45), light * (i ? 0.9 : 1.35)] });
    });
    b.quad([1 - deep, 0, a1], [1 - deep, 0, a0], [1 - deep, c0, a0], [1 - deep, c1, a1], { ...skin, tint: [0.10, 0.097, 0.09] });
    b.quad([-deep, 0, z1], [-deep, 0, z0], [-deep, y0, z0], [-deep, y1, z1], skin);
  }
  // Earth heaped against the sides: steep above, running out flat below, sloping down at both ends
  for (const s of [-1, 1]) b.sheet(8, 5, (u, v) => {
    const end = Math.min(1, Math.min(u, 1 - u) * 4.5), top = 4.9 * end * (2 - end), q = 1 - v;
    return [2 - u * (deep + 5), top * q ** 1.6 - 0.05 * v, s * (r - 1.6 + (1 - end) * 1.2 + v * (5 + 5 * end))];
  }, { layer: M.GRASS, tint: [0.46, 0.64, 0.36] }, 12.7);
}

const dark = plain(0.02, 0.02, 0.022);
function wheels(b: Builder, xs: number[], half: number, r: number, mid = 0, thick = 0.18, n = 8) {
  for (const x of xs) for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
    const p = (k: number): [number, number] => [x + Math.cos(k / n * 6.2832) * r, r + Math.sin(k / n * 6.2832) * r], [x0, y0] = p(i), [x1, y1] = p(i + 1), z = mid + s * half;
    b.quad([x1, y1, z - thick], [x0, y0, z - thick], [x0, y0, z + thick], [x1, y1, z + thick], dark);
    if (s > 0) b.quad([x, r, z + thick], [x0, y0, z + thick], [x1, y1, z + thick], [x, r, z + thick], i % 2 ? grey : dark); else b.quad([x, r, z - thick], [x1, y1, z - thick], [x0, y0, z - thick], [x, r, z - thick], i % 2 ? grey : dark);
  }
}

/** A block that looks towards -x and may lean: from x0 (front) to x1 at y0, from a to b at the top, half as wide as `half` below and `lid` above. */
function block(b: Builder, [x0, x1, a, e, y0, y1, half, lid]: number[], side: Skin, top: Skin = side, front: Skin = side, back: Skin = side) {
  b.quad([x0, y0, half], [x1, y0, half], [e, y1, lid], [a, y1, lid], side); b.quad([x1, y0, -half], [x0, y0, -half], [a, y1, -lid], [e, y1, -lid], side);
  b.quad([x1, y0, half], [x1, y0, -half], [e, y1, -lid], [e, y1, lid], back); b.quad([x0, y0, -half], [x0, y0, half], [a, y1, lid], [a, y1, -lid], front);
  b.quad([a, y1, lid], [e, y1, lid], [e, y1, -lid], [a, y1, -lid], top);
}
/** A flat patch that looks forward (towards -x) or back. */
function patch(b: Builder, x: number, y: number, z: number, h: number, w: number, skin: Skin) {
  const s = x < 0 ? 1 : -1; b.quad([x, y, z - s * w / 2], [x, y, z + s * w / 2], [x, y + h, z + s * w / 2], [x, y + h, z - s * w / 2], skin);
}
const lamp = plain(0.8, 0.8, 0.75, 0.5), tail = plain(0.35, 0.02, 0.015, 0.4);

/** Trucks look towards -x before turning. */
function truck(b: Builder, x: number, z: number, turn: number, paint: Skin, load: 'tank' | 'box' | 'fire') {
  b.at(x, z, turn);
  b.box(0, 0.75, 0, 8.6, 0.35, 2.3, dark);
  // The cab: doors and nose, then a narrower part with a leaning windscreen, pillars left between the panes
  block(b, [-4.3, -2.15, -4.2, -2.15, 0.85, 2.0, 1.22, 1.2], paint);
  block(b, [-4.2, -2.15, -3.85, -2.2, 2.0, 2.95, 1.2, 1.08], paint);
  b.quad([-4.20, 2.06, -1.08], [-4.20, 2.06, 1.08], [-3.91, 2.84, 0.99], [-3.91, 2.84, -0.99], glass);
  for (const s of [-1, 1]) {
    const pane: [number, number, number][] = [[-3.98, 2.06, s * 1.215], [-2.75, 2.06, s * 1.215], [-2.75, 2.8, s * 1.12], [-3.72, 2.8, s * 1.12]]; if (s < 0) pane.reverse();
    b.quad(pane[0], pane[1], pane[2], pane[3], glass); patch(b, -4.33, 1.05, s * 0.9, 0.2, 0.34, lamp); patch(b, 4.34, 0.8, s * 1.0, 0.16, 0.28, tail);
    b.bar([-4.1, 2.1, s * 1.4], [-4.1, 2.65, s * 1.4], 0.16, dark);
  }
  patch(b, -4.3, 1.3, 0, 0.42, 1.5, dark); b.box(-4.32, 0.62, 0, 0.2, 0.34, 2.4, grey);
  wheels(b, [-3, 1.6, 3], 1.1, 0.52);
  if (load === 'tank') {
    const n = 12, r = 1.15, y = 2.3, on = (k: number): [number, number] => [y + Math.sin(k / n * 6.2832) * r, Math.cos(k / n * 6.2832) * r * 1.05];
    for (let k = 0; k < n; k++) {
      const [y0, z0] = on(k), [y1, z1] = on(k + 1);
      b.quad([-1.8, y0, z0], [4.3, y0, z0], [4.3, y1, z1], [-1.8, y1, z1], { ...paint, gloss: 0.3 });
      b.quad([4.3, y, 0], [4.3, y0, z0], [4.3, y1, z1], [4.3, y, 0], paint); b.quad([-1.8, y, 0], [-1.8, y1, z1], [-1.8, y0, z0], [-1.8, y, 0], paint);
    }
    b.box(1.2, 3.4, 0, 4.4, 0.12, 0.8, grey);
  } else {
    b.box(1.3, 1.1, 0, 6, load === 'fire' ? 1.9 : 2.3, 2.45, load === 'fire' ? { ...paint, gloss: 0.3 } : olive, load === 'fire' ? grey : paint);
    if (load === 'fire') { b.box(1.3, 1.9, 0, 6.02, 0.25, 2.5, plain(0.7, 0.7, 0.66)); b.box(-3, 2.85, 0, 0.4, 0.2, 1.6, plain(0.1, 0.2, 0.9, 0.6)); b.bar([-1, 3.2, 0.4], [4.4, 3.4, 0.4], 0.35, white); }
  }
}

function car(b: Builder, x: number, z: number, turn: number, paint: Skin) {
  b.at(x, z, turn);
  block(b, [-2.15, 2.15, -2.0, 2.05, 0.24, 0.86, 0.87, 0.80], paint);
  block(b, [-1.15, 1.75, -0.35, 1.05, 0.86, 1.43, 0.78, 0.62], paint);
  b.quad([-1.13, 0.90, -0.70], [-1.13, 0.90, 0.70], [-0.46, 1.38, 0.57], [-0.46, 1.38, -0.57], glass); b.quad([1.73, 0.90, 0.70], [1.73, 0.90, -0.70], [1.15, 1.38, -0.57], [1.15, 1.38, 0.57], glass);
  for (const s of [-1, 1]) {
    for (const [p, q, u, v] of [[-0.93, 0.25, -0.38, 0.25], [0.34, 1.45, 0.34, 1.02]]) { const pane: [number, number, number][] = [[p, 0.91, s * 0.79], [q, 0.91, s * 0.79], [v, 1.36, s * 0.655], [u, 1.36, s * 0.655]]; if (s < 0) pane.reverse(); b.quad(pane[0], pane[1], pane[2], pane[3], glass); }
    patch(b, -2.13, 0.56, s * 0.62, 0.15, 0.36, lamp); patch(b, 2.14, 0.58, s * 0.66, 0.15, 0.28, tail);
  }
  patch(b, -2.16, 0.30, 0, 0.16, 1.5, dark);
  wheels(b, [-1.35, 1.35], 0.82, 0.33);
}

function parkedJets(b: Builder, j: ParkedJet) {
  const read = columns(j.data), column = () => summed(read(j.points)), xyz = [column(), column(), column()], rgb = [column(), column(), column()];
  const points = Float32Array.from({ length: j.points * 3 }, (_, k) => xyz[k % 3][Math.floor(k / 3)] * 4 / 32767 * j.scale);
  const paint = Uint8Array.from({ length: j.points * 3 }, (_, k) => rgb[k % 3][Math.floor(k / 3)]), faces = Uint16Array.from(corners(read(j.corners), [j.corners]));
  const place = (x: number, z: number, turn: number) => { b.at(x, z, turn, 2); b.shape(points, faces, paint); };
  STANDS.forEach((z, i) => { if (i !== 2) place(334, z, Math.PI / 2 + (i % 3 - 1) * 0.012); });
  place(230, SHELTERS[1], -Math.PI / 2);
  return place;
}

/** What stands and hangs in the open hangar. From far off it is not drawn, only the bare hall. */
function fittings(b: Builder) {
  const { w, deep, eave, n } = HANGAR, d = deep - 0.3, h = eave, y = w - 0.3, beam = plain(0.34, 0.36, 0.37), roof = vault;
  b.at(HALL[0], HALL[1]); b.indoors = true;
  for (let k = 0; k < n; k++) {
    const [z0, y0] = roof(k), [z1, y1] = roof(k + 1);
    for (let x = 6.5; x < d; x += 13) {
      if (k && k < n - 1) b.bar([x, h - 0.3, k % 2 ? z0 : z1], [x, (k % 2 ? y1 : y0) - 0.5, k % 2 ? z1 : z0], 0.16, beam);
      b.bar([x, y0 - 0.5, z0], [x, y1 - 0.5, z1], 0.22, beam);
    }
  }
  for (let x = 6.5; x < d; x += 13) { b.bar([x, h - 0.3, -y], [x, h - 0.3, y], 0.28, beam); for (const s of [-1, 1]) b.box(x, 0, s * (y - 0.2), 0.45, h, 0.4, beam); }
  for (let x = 6.5; x < d; x += 13) for (const z of [-22.5, -7.5, 7.5, 22.5]) { b.box(x, h - 0.95, z, 0.5, 0.12, 2.4, plain(2.4, 2.25, 1.9)); b.bar([x, h - 0.8, z], [x, h - 0.4, z], 0.06, beam); }
  // Yellow ways on the floor, benches and lockers along the back, a mezzanine office in the corner
  const paint = plain(0.50, 0.36, 0.05);
  for (const z of [-21, 0, 21]) b.quad([0.5, 0.075, z + 0.09], [d - 5, 0.075, z + 0.09], [d - 5, 0.075, z - 0.09], [0.5, 0.075, z - 0.09], paint);
  for (let i = 0; i < 9; i++) { const z = -14 + i * 3.1; b.box(d - 0.5, 0, z, 0.8, i % 3 ? 0.95 : 2.1, 2.6, i % 3 ? plain(0.16, 0.20, 0.24) : plain(0.10, 0.17, 0.27), i % 3 ? plain(0.30, 0.20, 0.11) : undefined); }
  b.box(d - 4, 0, y - 5, 8, 3.1, 9.8, plain(0.50, 0.50, 0.46), plain(0.2, 0.2, 0.2)); b.quad([d - 8.03, 1.1, y - 8.6], [d - 8.03, 1.1, y - 4.2], [d - 8.03, 2.5, y - 4.2], [d - 8.03, 2.5, y - 8.6], plain(1.6, 1.45, 1.1)); b.quad([d - 8.03, 0, y - 3], [d - 8.03, 0, y - 1.9], [d - 8.03, 2.2, y - 1.9], [d - 8.03, 2.2, y - 3], dark);
  // Round the jets: tool chests, work stands with steps and rails, drip trays, a compressor, fire extinguishers
  for (const [x, z, c] of [[11, -5.2, 0], [20, -15.4, 0], [25, 4.6, 0], [17, 15.6, 1], [9, 16.4, 1]] as const) { b.box(x, 0.16, z, 0.7, 0.95, 1.3, c ? plain(0.05, 0.12, 0.28, 0.2) : plain(0.25, 0.022, 0.016, 0.2), dark); wheels(b, [x - 0.25, x + 0.25], 0.5, 0.08, z, 0.03, 6); }
  for (const [x, z] of [[22, -6.4], [29, 14.6]]) {
    b.box(x, 1.7, z, 3, 0.08, 1.3, paint);
    for (const s of [-1, 1]) for (const t of [-1, 1]) b.bar([x + s * 1.4, 0, z + t * 0.75], [x + s * 1.4, t > 0 ? 2.75 : 1.7, z + t * 0.6], 0.06, paint);
    b.bar([x - 1.4, 2.75, z + 0.6], [x + 1.4, 2.75, z + 0.6], 0.05, paint); b.bar([x - 1.4, 2.25, z + 0.6], [x + 1.4, 2.25, z + 0.6], 0.04, paint);
    for (let k = 1; k < 6; k++) b.box(x + 1.5 + k * 0.24, 1.7 - k * 0.28, z, 0.26, 0.05, 0.8, grey);
  }
  for (const s of [-1, 1]) for (const k of [10, 23, 36]) b.lathe(k, s * (y - 0.75), [[0.13, 0], [0.13, 0.75], [0.04, 0.9]], plain(0.42, 0.02, 0.015, 0.2), 7);
  b.indoors = false;
}

function lay(a: Assets) {
  const b = new Builder();
  [-300, -222, -144].forEach((z, i) => hangar(b, 392, z, i === 1 ? 2 : 0));
  tower(b, 404, -66);
  // Headquarters: two storeys, an entrance and air conditioners on the roof
  b.at(410, 60);
  b.box(0, 0, 0, 16, 8.4, 84, { layer: M.OFFICE, size: [10.5, 8.4], gloss: 0.12 }, bitumen);
  b.box(0, 8.4, 0, 16.4, 0.7, 84.4, white, bitumen);
  b.box(-10, 0, 0, 5, 3.6, 12, { ...glass }, white); b.box(-10.2, 3.5, 0, 6, 0.4, 13, white);
  for (const z of [-30, -14, 9, 26]) b.box(2, 9.1, z, 3, 1.6, 2.4, grey);
  // Fire station
  b.at(404, 160);
  b.box(0, 0, 0, 20, 6.6, 34, { ...stucco, tint: [0.95, 0.9, 0.85] }, bitumen);
  for (let i = 0; i < 4; i++) b.quad([-10.06, 0, -14.5 + i * 7.6], [-10.06, 0, -8.9 + i * 7.6], [-10.06, 4.9, -8.9 + i * 7.6], [-10.06, 4.9, -14.5 + i * 7.6], { layer: M.SHUTTER }, [0.8, 1]);
  b.box(4, 6.6, -12, 5, 7, 5, { ...stucco, tint: [0.95, 0.9, 0.85] }, bitumen);
  // Fuel store behind a low wall
  for (const [x, z] of [[415, 262], [440, 262], [415, 290], [440, 290]]) {
    b.at(x, z); b.lathe(0, 0, [[8.5, 0], [8.5, 9.5], [8.2, 9.8], [0, 11]], { layer: M.TANK, gloss: 0.12, tint: [0.92, 0.92, 0.9] }, 28, 3);
    b.bar([-8.7, 0, 1], [-8.7, 10.6, 1], 0.12, grey); b.bar([-8.7, 0, 1.6], [-8.7, 10.6, 1.6], 0.12, grey);
  }
  b.at(427, 276);
  for (const s of [-1, 1]) { b.box(0, 0, s * 29, 56, 1.3, 0.4, panels); b.box(s * 28, 0, 0, 0.4, 1.3, 58, panels); }
  for (const z of [-1, 0, 1]) b.bar([-34, 0.7, z * 0.6], [22, 0.7, z * 0.6], 0.3, white);
  b.box(-34, 0, 0, 4, 2.8, 5, stucco, ribs);
  // Stores, barracks and workshops behind the first row
  for (const [x, z, w, h, d, skin, lid] of [[470, -290, 26, 7, 44, olive, ribs], [470, -225, 26, 7, 44, steel, ribs], [468, -150, 20, 6, 60, stucco, ribs], [470, 40, 18, 8.4, 70, { layer: M.OFFICE, size: [11, 8.4] }, bitumen], [468, 150, 22, 6, 40, panels, ribs],
    [530, -200, 24, 8, 70, panels, ribs], [532, -60, 22, 6, 46, olive, ribs], [530, 60, 16, 11, 60, { layer: M.OFFICE, size: [11, 8.4] }, bitumen], [530, 250, 24, 7, 60, steel, ribs]] as [number, number, number, number, number, Skin, Skin][]) {
    b.at(x, z); b.box(0, 0, 0, w, h, d, skin, bitumen);
    // Pitched metal roof
    if (lid === ribs) {
      b.quad([-w / 2 - 0.6, h - 0.1, -d / 2 - 0.6], [-w / 2 - 0.6, h - 0.1, d / 2 + 0.6], [0, h + w * 0.16, d / 2 + 0.6], [0, h + w * 0.16, -d / 2 - 0.6], ribs);
      b.quad([w / 2 + 0.6, h - 0.1, d / 2 + 0.6], [w / 2 + 0.6, h - 0.1, -d / 2 - 0.6], [0, h + w * 0.16, -d / 2 - 0.6], [0, h + w * 0.16, d / 2 + 0.6], ribs);
      for (const s of [-1, 1]) b.quad([-s * w / 2, h, s * d / 2], [s * w / 2, h, s * d / 2], [0, h + w * 0.16, s * d / 2], [0, h + w * 0.16, s * d / 2], skin);
    }
    b.quad([-w / 2 - 0.05, 0, -2.4], [-w / 2 - 0.05, 0, 2.4], [-w / 2 - 0.05, 3.8, 2.4], [-w / 2 - 0.05, 3.8, -2.4], { layer: M.DOOR }, [0.8, 1]);
  }
  // Radar ball on its legs, and a water tower
  b.at(455, -40);
  for (const [s, t] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { b.bar([s * 5, 0, t * 5], [s * 3, 17, t * 3], 0.45, grey); b.bar([s * 5, 0, t * 5], [s * 3.9, 9, -t * 3.9], 0.2, grey); b.bar([s * 3.9, 9, t * 3.9], [s * 3, 17, -t * 3], 0.2, grey); }
  b.box(0, 17, 0, 9, 0.6, 9, grey);
  b.lathe(0, 0, Array.from({ length: 10 }, (_, i): [number, number] => { const t = -0.9 + i / 9 * (Math.PI / 2 + 0.9); return [Math.max(0, Math.cos(t) * 5.6), 21.8 + Math.sin(t) * 5.6]; }), plain(0.7, 0.71, 0.7, 0.08), 20);
  b.at(485, 215);
  for (const [s, t] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.bar([s * 3.4, 0, t * 3.4], [s * 2.4, 18, t * 2.4], 0.35, { layer: M.RUST });
  b.lathe(0, 0, [[0.5, 0], [0.5, 17], [4, 18], [4, 24], [0, 26]], { layer: M.TANK, tint: [0.8, 0.86, 0.92] }, 16, 2);
  for (const z of SHELTERS) { shelter(b, 221, z, 0); shelter(b, 297, z, Math.PI); }
  // Floodlights over the apron
  for (let z = -330; z <= 330; z += 110) {
    b.at(378, z); b.lathe(0, 0, [[0.42, 0], [0.2, 26]], grey, 6);
    b.box(0, 25.6, 0, 0.5, 0.4, 5, grey);
    for (const k of [-2, -0.7, 0.7, 2]) b.box(-0.5, 25, k, 0.5, 0.8, 1, plain(0.65, 0.65, 0.62, 0.63));
  }
  // Wall round the base
  b.at(0, 0);
  for (let z = -440; z < 1100; z += 40) b.quad([562, 0, z], [562, 0, z + 40], [562, 2.6, z + 40], [562, 2.6, z], { ...panels, size: [10, 5] }, [0.75, 1]);
  for (let x = 382; x < 562; x += 36) b.quad([x, 0, -440], [x + 36, 0, -440], [x + 36, 2.6, -440], [x, 2.6, -440], { ...panels, size: [9, 5] }, [0.75, 1]);
  // Vehicles
  const sand = plain(0.24, 0.23, 0.14), red = plain(0.42, 0.03, 0.02, 0.2);
  truck(b, 318, STANDS[1] + 13, 0.1, sand, 'tank'); truck(b, 387, 118, Math.PI / 2, sand, 'box'); truck(b, 380, 250, 0, plain(0.55, 0.55, 0.5), 'tank'); truck(b, 379, 268, 0, sand, 'tank');
  truck(b, 384, 155, 0, red, 'fire'); truck(b, 384, 163, 0, red, 'fire'); truck(b, 489, 126, Math.PI / 2, sand, 'box');
  car(b, 312, STANDS[4] + 9, 0.9, plain(0.6, 0.6, 0.56, 0.3)); car(b, 385, -38, Math.PI / 2, plain(0.6, 0.42, 0.05, 0.3));
  [0.5, 0.06, 0.3, 0.6, 0.12, 0.55].forEach((k, i) => car(b, 391, 26 + i * 3.1 + (i > 3 ? 40 : 0), 0.02 * i, plain(k, k * 0.98, k * (i % 2 ? 1.2 : 0.95), 0.4)));
  // Ground crew's trolleys, ladders and chocks beside every parked jet
  for (const z of STANDS) {
    b.at(331, z);
const faded = plain(0.40, 0.285, 0.055), black = plain(0.022, 0.022, 0.024);
    // The ground power unit: a hood with louvres on a frame with four wheels, its drawbar, its panel, the cable to the jet
    b.box(-3, 0.34, 5.5, 2.3, 0.12, 1.2, dark);
    const hood: [number, number][] = [[0.6, 0.46], [0.6, 0.98], [0.54, 1.12], [0.4, 1.2], [-0.4, 1.2], [-0.54, 1.12], [-0.6, 0.98], [-0.6, 0.46]], x0 = -4.05, x1 = -1.95;
    for (let k = 0; k < 7; k++) {
      const [z0, y0] = hood[k], [z1, y1] = hood[k + 1];
      b.quad([x0, y0, 5.5 + z0], [x1, y0, 5.5 + z0], [x1, y1, 5.5 + z1], [x0, y1, 5.5 + z1], faded, k ? k < 6 ? [1, 1] : [1, 0.68] : [0.68, 1]);
      if (k && k < 6) for (const [x, t] of [[x0, -1], [x1, 1]]) { const m: [number, number, number] = [x, 0.98, 5.5]; if (t > 0) b.quad(m, [x, y0, 5.5 + z0], [x, y1, 5.5 + z1], m, faded); else b.quad(m, [x, y1, 5.5 + z1], [x, y0, 5.5 + z0], m, faded); }
    }
    b.box(-3, 0.46, 5.5, 2.1, 0.52, 1.2, faded);
    wheels(b, [-3.75, -2.25], 0.56, 0.25, 5.5, 0.08);
    // On both sides: three doors with dark joints and handles, louvres, and below them the soot of years
    for (const s of [-1, 1]) {
      const z = 5.5 + s * 0.604, plate = (x: number, y: number, w: number, h: number, k: Skin) => { if (s > 0) b.quad([x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y + h, z], k); else b.quad([x + w, y, z], [x, y, z], [x, y + h, z], [x + w, y + h, z], k); };
      for (const x of [-3.42, -2.66]) plate(x, 0.5, 0.018, 0.5, black);
      plate(-4.02, 0.98, 2.04, 0.014, black);
      for (let k = 0; k < 5; k++) plate(-2.56, 0.58 + k * 0.075, 0.5, 0.04, black);
      for (const x of [-3.5, -2.76]) plate(x, 0.72, 0.045, 0.1, plain(0.4, 0.4, 0.39, 0.3));
      plate(-3.28, 0.74, 0.36, 0.16, plain(0.55, 0.54, 0.5));
    }
    b.quad([x0 - 0.005, 0.6, 5.2], [x0 - 0.005, 0.6, 5.8], [x0 - 0.005, 0.95, 5.8], [x0 - 0.005, 0.95, 5.2], plain(0.05, 0.05, 0.055, 0.2));
    for (const z of [5.3, 5.5, 5.7]) b.box(x0 - 0.015, 0.78, z, 0.02, 0.09, 0.09, plain(0.5, 0.5, 0.47, 0.3));
    b.lathe(-2.3, 5.75, [[0.06, 1.18], [0.06, 1.46], [0, 1.47]], black, 7); b.bar([-4.1, 0.4, 5.5], [-5.3, 0.12, 5.5], 0.07, dark);
    b.bar([-3.4, 0.5, 4.9], [-2.4, 0.03, 3.6], 0.06, black); b.bar([-2.4, 0.03, 3.6], [-0.6, 0.03, 1.1], 0.06, black); b.bar([-0.6, 0.03, 1.1], [-0.3, 1.5, 0.45], 0.06, black);
    // A tool trolley, and the ladder to the cockpit
    b.box(3.5, 0.2, -5, 1.5, 0.75, 1.0, olive); b.box(3.5, 0.95, -5, 1.6, 0.05, 1.1, dark); wheels(b, [3, 4], 0.45, 0.14, -5, 0.04, 6);
    // It leans on the cockpit's sill and hangs there by two hooks
    for (const x of [-2.3, -1.85]) { b.bar([x, 0, 1.75], [x, 2.62, 0.8], 0.055, faded); b.bar([x, 2.6, 0.81], [x, 2.66, 0.55], 0.045, grey); b.box(x, 0, 1.75, 0.09, 0.05, 0.12, black); }
    for (let k = 1; k < 9; k++) { const t = k / 9, y = 2.62 * t, z = 1.75 - 0.95 * t; b.bar([-2.3, y, z], [-1.85, y, z], 0.04, grey); }
    for (const s of [-1.2, 1.2]) for (const k of [1.1, 2.1]) b.box(k, 0, s, 0.18, 0.18, 0.5, plain(0.6, 0.4, 0.04));
  }
  const place = parkedJets(b, a.parked);
  // The lamps along the runway stand on short frangible posts
  for (let z = -L; z <= L; z += 60) for (const s of [1, -1]) b.lathe(s * (W + 2), z, [[0.13, 0], [0.07, 0.42]], grey, 4);
  // Beside the runway: boards with the exits' names, wind socks, the lamps' stands and the landing beam's aerials
  for (const z of EXITS) for (const s of [-1, 1]) {
    b.at(39, z + s * 19); b.box(0, 0.3, 0, 2.6, 1.1, 0.3, dark); for (const k of [-0.9, 0.9]) b.box(k, 0, 0, 0.12, 0.3, 0.12, grey);
    b.at(69, z + s * 15); b.box(0, 0.3, 0, 0.3, 1.1, 2.6, dark); for (const k of [-0.9, 0.9]) b.box(0, 0, k, 0.12, 0.3, 0.12, grey);
  }
  for (let i = 1; i < 9; i++) for (const s of [-1, 1]) { b.at(s * 36, L - i * 305); for (const k of [-0.6, 0.6]) b.box(k, 0, 0, 0.1, 0.5, 0.1, grey); b.box(0, 0.4, 0, 1.7, 1.6, 0.24, dark); }
  for (const e of [-1, 1]) for (const x of [-46, -40, -34, -28]) { b.at(x * e, RUNWAY.aimZ * e); b.box(0, 0.4, 0, 1.3, 0.5, 1.6, plain(0.6, 0.3, 0.03)); }
  for (let i = 1; i <= 30; i++) { b.at(0, L + 30 * i); b.bar([-3, 1.1, 0], [3, 1.1, 0], 0.14, plain(0.6, 0.3, 0.03)); for (const s of [-1, 1]) b.bar([s * 2, 0, 0], [s * 2, 1.1, 0], 0.12, grey); }
  for (const e of [-1, 1]) { b.at(0, e * (L + (e > 0 ? 960 : 260))); for (let i = -7; i <= 7; i++) { b.box(i * 2.6, 0, 0, 0.25, 2.6, 0.25, i % 2 ? white : plain(0.6, 0.12, 0.03)); b.box(i * 2.6, 2.3, 0, 1.6, 0.12, 0.12, white); } b.box(0, 1.2, 0, 37, 0.15, 0.15, grey); }
  b.at(-120, RUNWAY.aimZ); b.box(0, 0, 0, 3, 2.6, 4, white); b.bar([4, 0, 0], [4, 14, 0], 0.4, plain(0.6, 0.12, 0.03));
  for (const [x, z] of SOCKS) { b.at(x, z); b.bar([0, 0, 0], [0, 7, 0], 0.16, white); }
  // Last, as it is left out from afar: what is in the open hangar, two jets among it
  const near = b.corners;
  fittings(b); b.indoors = true; place(HALL[0] + 18, HALL[1] - 10.5, Math.PI / 2 + 0.03); place(HALL[0] + 24, HALL[1] + 10, Math.PI / 2 - 0.02);
  return { solid: b.geometry(), near };
}

/**
 * The sun stands still, so the buildings' shadows are drawn once from above and laid over the ground. The picture also keeps how
 * high the thing stands that throws each shadow; the highest one wins, and the buildings read from it what shades them.
 */
function shadows(renderer: WebGLRenderer, solid: BufferGeometry) {
  const lamp = { value: new Vector3() };
  const box = { x: 330, z: 330, w: 470, l: 1620 };
  const target = new WebGLRenderTarget(1024, 2560, { depthBuffer: true, format: RGFormat, type: UnsignedByteType, minFilter: LinearFilter, magFilter: LinearFilter });
  const flat = new Mesh(solid, new ShaderMaterial({
    side: DoubleSide, uniforms: { sun: { value: SUN_DIR }, lamp },
    // `lamp`: the floodlight whose shadows are drawn instead of the sun's, with its height; 0 by day
    vertexShader: 'uniform vec3 sun; uniform vec3 lamp; varying float h; void main(){ h = position.y; vec3 p = position - sun * max(position.y, 0.0) / sun.y; if (lamp.y > 0.0) p.xz = lamp.xz + (position.xz - lamp.xz) * lamp.y / (lamp.y - clamp(position.y, 0.0, lamp.y * 0.8)); p.y = position.y; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
    fragmentShader: `varying float h; void main(){ gl_FragColor = vec4(1.0, clamp(h / ${TALL.toFixed(1)}, 0.0, 1.0), 0.0, 1.0); }`,
  }));
  flat.frustumCulled = false;
  const scene = new Scene(); scene.background = new Color(0); scene.add(flat);
  const eye = new OrthographicCamera(-box.w / 2, box.w / 2, box.l / 2, -box.l / 2, 1, 400);
  eye.position.set(box.x, 200, box.z); eye.up.set(0, 0, -1); eye.lookAt(box.x, 0, box.z); eye.updateMatrixWorld();
  const draw = () => {
    renderer.setRenderTarget(target); renderer.clear(); lamp.value.set(0, 0, 0);
    if (!WEATHER.uNight.value) renderer.render(scene, eye);
    else {
      // Every floodlight draws the piece of the apron that it lights.
      const px = target.width / box.w, py = target.height / box.l;
      target.scissorTest = true;
      for (let z = -330; z <= 330; z += 110) {
        lamp.value.set(352, 25, z); target.scissor.set(Math.round((262 - box.x + box.w / 2) * px), Math.round((box.z + box.l / 2 - z - 55) * py), Math.round(180 * px), Math.ceil(110 * py));
        renderer.setRenderTarget(target); renderer.render(scene, eye);
      }
      target.scissorTest = false;
    }
    renderer.setRenderTarget(null);
  };
  draw();
  const quad = new Mesh(new PlaneGeometry(box.w, box.l, 1, 8).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -200,
    uniforms: { map: { value: target.texture }, uNight: WEATHER.uNight },
    vertexShader: 'varying vec2 u; varying vec3 w; void main(){ u = uv; w = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }',
    fragmentShader: `varying vec2 u; varying vec3 w; uniform sampler2D map; uniform float uNight;
      void main(){
        // Not over the floor of the open hangar, which has light of its own
        if (abs(w.x - ${(HALL[0] + 26).toFixed(1)}) < 25.9 && abs(w.z - ${HALL[1].toFixed(1)}) < 29.7) discard;
        float s = 0.0; const vec2 px = vec2(${(0.45 / box.w).toFixed(6)}, ${(0.45 / box.l).toFixed(6)});
        for (int i = 0; i < 8; i++) { float k = float(i); s += texture2D(map, u + px * sqrt((k + 0.5) / 8.0) * vec2(cos(k * 2.4), sin(k * 2.4))).r; }
        float dark = 0.62;
        if (uNight > 0.0) { vec2 q = vec2(w.x - 352.0, (fract(w.z / 110.0 + 0.5) - 0.5) * 110.0); float pool = 0.4 * exp(-dot(q, q) / 2100.0) * step(abs(w.z), 385.0); dark = 0.85 * pool / (pool + 0.05); }
        gl_FragColor = vec4(vec3(0.012, 0.018, 0.032) * (1.0 - 0.8 * uNight), s / 8.0 * dark * exp(-distance(w, cameraPosition) / 14000.0));
      }`,
  }));
  quad.position.set(box.x, 0.04, box.z);
  quad.renderOrder = 4;
  return { quad, draw, map: target.texture, box: new Vector4(box.x, box.z, box.w, box.l) };
}

/** A striped sleeve that swings in a light wind. */
function sock() {
  const p: number[] = [], c: number[] = [], index: number[] = [], rings = 10, sides = 8;
  for (let r = 0; r <= rings; r++) for (let i = 0; i <= sides; i++) {
    const a = i / sides * Math.PI * 2, q = 0.55 - 0.3 * r / rings;
    p.push(Math.cos(a) * q, Math.sin(a) * q, r / rings * 4); const red = Math.floor(r / 2) % 2 === 0; c.push(red ? 0.75 : 0.7, red ? 0.13 : 0.7, red ? 0.03 : 0.66);
    if (r < rings && i < sides) { const k = r * (sides + 1) + i; index.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('tint', new BufferAttribute(new Float32Array(c), 3)); g.setIndex(index);
  const time = { value: 0 }, sag = { value: 1.5 };
  const m = new ShaderMaterial({
    side: DoubleSide, uniforms: { ...WEATHER, time, sag },
    vertexShader: `attribute vec3 tint; varying vec3 c, w; uniform float time, sag;
      void main(){ vec3 p = position; float k = p.z / 4.0; p.y -= k * k * (sag + 0.3 * sin(time * 1.7)) - 0.08 * k * sin(time * 6.0 - k * 6.0); p.x += k * k * (0.7 * sin(time * 0.6) + 0.15 * sin(time * 4.0 - k * 5.0)); c = tint; vec4 q = modelMatrix * vec4(p, 1.0); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }`,
    fragmentShader: `varying vec3 c, w;
      ${AIR}
      void main(){ gl_FragColor = vec4(air(c * 1.1, w - cameraPosition, cameraPosition.y), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const meshes = SOCKS.map(([x, z]) => { const s = new Mesh(g, m); s.position.set(x, 6.8, z); return s; });
  return {
    meshes, time,
    /** The sleeve streams the way the air moves; about 15 knots hold it out straight. */
    set(air: Vector3) {
      const speed = Math.hypot(air.x, air.z);
      sag.value = 3 * Math.max(0.05, 1 - speed / 7.7);
      for (const s of meshes) s.rotation.y = Math.atan2(air.x, air.z);
    },
  };
}

/**
 * Numbers on the boards beside the runway: thousands of feet left to its end, read by whoever comes towards them. Yellow signs name the
 * ways off the runway, A to D, with an arrow; red ones at the stop lines name the runway.
 */
function boards() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0b0c0d'; g.fillRect(0, 0, 1024, 128); g.fillStyle = '#f4f4ee'; g.font = '700 122px "Barlow Semi Condensed", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < 8; i++) { g.strokeStyle = '#f4f4ee'; g.lineWidth = 3; g.strokeRect(i * 128 + 7, 7, 114, 114); g.fillText(String(i + 1), i * 128 + 64, 70); }
  // Left to right: the ways off to the right, to the left, and the runway's two names as read from the taxiways
  const sign = (i: number, j: number, back: string, ink: string, text: string) => { g.fillStyle = back; g.fillRect(i * 256, 128 + j * 128, 256, 128); g.fillStyle = ink; g.fillText(text, i * 256 + 128, 128 + j * 128 + 69, 236); };
  g.font = '700 104px "Barlow Semi Condensed", Arial, sans-serif';
  [...'ABCD'].forEach((ch, i) => { [1, -1].forEach((to, j) => {
    sign(i, j, '#e0ab12', '#0b0c0d', ''); const x = i * 256 + 128, y = 192 + j * 128; g.fillText(ch, x - to * 50, y + 5);
    g.strokeStyle = '#0b0c0d'; g.lineWidth = 15; g.beginPath(); g.moveTo(x, y); g.lineTo(x + to * 92, y); g.moveTo(x + to * 58, y - 34); g.lineTo(x + to * 94, y); g.lineTo(x + to * 58, y + 34); g.stroke();
  }); });
  sign(0, 2, '#a5140f', '#f4f4ee', '12-30');
  const map = new CanvasTexture(c); map.anisotropy = 8;
  const p: number[] = [], uv: number[] = [], index: number[] = [];
  for (let i = 1; i < 9; i++) for (const s of [-1, 1]) for (const face of [1, -1]) {
    const k = p.length / 3, n = face > 0 ? 9 - i : i, z = L - i * 305 + face * 0.13;
    for (const [a, h] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { p.push(s * 36 + a * face * 0.8, 0.45 + h * 1.5, z); uv.push((n - 1 + (a + 1) / 2) / 8, 0.75 + h / 4); }
    index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  EXITS.forEach((z, i) => { for (const s of [-1, 1]) {
    let k = p.length / 3; for (const [a, h] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { p.push(39 + a * s * 1.25, 0.34 + h * 1.02, z + s * 19.16); uv.push((i + (a + 1) / 2) / 4, (s > 0 ? 0.5 : 0.25) + h / 4); }
    index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    k = p.length / 3; for (const [a, h] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { p.push(69.16, 0.34 + h * 1.02, z + s * 15 - a * 1.25); uv.push((a + 1) / 8, h / 4); }
    index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  } });
  const q = new BufferGeometry();
  q.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); q.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); q.setIndex(index);
  // The figures light up a little by themselves, as the real boards do.
  return new Mesh(q, new ShaderMaterial({
    uniforms: { ...WEATHER, map: { value: map } },
    vertexShader: 'varying vec2 u; varying vec3 w; void main(){ u = uv; w = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }',
    fragmentShader: `varying vec2 u; varying vec3 w; uniform sampler2D map; ${AIR}
      void main(){ vec3 c = texture2D(map, u).rgb; gl_FragColor = vec4(air(c * 0.95, w - cameraPosition, cameraPosition.y) + veil(c * 0.5 * uNight, w - cameraPosition, cameraPosition.y), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
}

// ---------------------------------------------------------------- lamps

/** `day`: how much of its strength is left to the eye in full daylight. `rows`: for each lamp how far it is to the next along the runway and across it, and how many stand side by side */
function lights(points: number[], colors: number[], size: number, day = 1, rows?: number[]) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  g.setAttribute('tint', new BufferAttribute(new Float32Array(colors), 3));
  if (rows) g.setAttribute('row', new BufferAttribute(new Float32Array(rows), 3));
  const high = { value: 800 }, buffer = new Vector2();
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { high, size: { value: size }, scale: { value: 1 }, uNight: WEATHER.uNight, uFog: WEATHER.uFog, uRain: WEATHER.uRain, uDawn: WEATHER.uDawn, uDeck: WEATHER.uDeck },
    vertexShader: `attribute vec3 tint; ${rows ? 'attribute vec3 row;' : ''} varying vec3 c; uniform float high, size, scale, uNight, uFog, uRain, uDawn, uDeck; varying float f, glow;
      void main(){ c = tint; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float d = -mv.z; f = exp(-d / mix(16000.0, 26000.0, uNight)) * (1.0 + uNight * 0.5);
        // By day a row of lamps far off is a faint sparkle, not a bright bar: each is much smaller than the pixel it is drawn on.
        f *= mix(1.0, ${day.toFixed(2)} * clamp(1500.0 / d, 0.22, 1.0), clamp(1.0 - uNight - uFog - 0.55 * uRain - 0.5 * uDawn, 0.0, 1.0));
        ${day < 1 ? `// Far off a lamp is smaller than the dot it is drawn as, so the dot is dimmed. Runway lamps throw their light along the runway, little to the side; the blue ones are weak.
        float along = abs(cameraPosition.z - position.z) / max(distance(cameraPosition, position), 1.0), weak = step(0.9, tint.b) * step(tint.r, 0.5);
        f *= mix(1.0, mix(0.30, 1.0, along * along) * clamp(mix(3200.0, 7000.0, uNight) / d, 0.25, 1.0), smoothstep(900.0, 2500.0, d) * (1.0 - uFog)) * mix(1.0, pow(clamp(2600.0 / d, 0.0, 1.0), 1.5), weak);` : ''}
        // A lamp is seen through fog about three times as far as a painted line.
        if (uFog > 0.0) f *= 2.2 * exp(-d * clamp((${FOG_TOP.toFixed(1)} - position.y) / max(cameraPosition.y - position.y, 1.0), 0.0, 1.0) / ${(FOG_THICK * 0.95).toFixed(1)});
        if (uDeck > 0.0) f *= exp(-d * clamp((cameraPosition.y - ${LID.toFixed(1)}) / max(cameraPosition.y - position.y, 1.0), 0.0, 1.0) / 200.0); // nothing shines through the rain cloud
        if (uFog > 0.0) f *= mix(1.0, 0.25, smoothstep(${FOG_TOP.toFixed(1)}, ${(FOG_TOP + 300).toFixed(1)}, cameraPosition.y)); // from above, the sunlit white top outshines them
        gl_PointSize = clamp(size * scale * 900.0 / d * (1.0 + 1.3 * uNight + uFog), 1.9 * scale * (1.0 + 0.35 * uNight), (9.0 + 9.0 * uNight + 9.0 * uFog) * scale);
        ${rows ? `gl_PointSize *= mix(0.55, 1.0, step(0.2, position.y)); // those sunk into the runway are small
        // Lamps nearer together than the dots they are drawn as share their light: a row far off is a thin line, and seen from the side its lamps stand apart.
        vec2 to = abs(position.xz - cameraPosition.xz) / max(d, 1.0); float low = abs(cameraPosition.y - position.y) / max(d, 1.0), px = 0.5 * high * projectionMatrix[1][1] / max(d, 1.0);
        float next = px * row.x * length(vec2(to.x, to.y * low)), beside = px * row.y * length(vec2(to.y, to.x * low)), sunk = step(position.y, 0.2), far = smoothstep(mix(1600.0, 250.0, sunk), mix(4200.0, 1600.0, sunk), d) * (1.0 - uFog);
        gl_PointSize = mix(gl_PointSize, max(min(gl_PointSize, 1.5 * scale), 1.8), far * smoothstep(1.2, 0.5, next / gl_PointSize));
        f *= 1.0 + 2.2 * uDawn * pow(along, 24.0) * far; // straight on, the beams still stand out of the bright dawn haze
        f *= mix(1.0, max(pow(max(gl_PointSize / max(next, 0.01), 1.0) * min(row.z, 1.0 + gl_PointSize / max(beside, 0.01)), mix(-0.7, -0.5, along * along)), mix(0.08, 0.40 + 0.30 * uNight, pow(along, 24.0))), far); // a row is not endless` : ''}
        // Only a lamp near enough to be more than a dot has a glow round it; that glow stands before the ground, not half sunk in it.
        glow = max(uFog, 0.85 * uNight) * smoothstep(3.0, 9.0, gl_PointSize / scale); gl_PointSize *= 1.0 + 1.6 * glow; 
        // The ground before the lamp must not cut the lower half of its glow off.
        float ahead = glow * gl_PointSize * d / max(high * projectionMatrix[1][1], 1.0) * d / max(abs(cameraPosition.y - position.y), 0.02 * d);
        mv.xyz *= 1.0 - clamp(ahead, 4.0, max(0.4 * d, 4.0)) * max(uFog, uNight) / max(d, 12.0);
        gl_Position = projectionMatrix * mv; gl_Position.z -= 0.0002 * gl_Position.w; }`,
    fragmentShader: `varying vec3 c; varying float f, glow; uniform float uNight;
      void main(){ float r = length(gl_PointCoord - .5) * 2.0, wide = max(1.0 - r, 0.0);
        // The droplets round a lamp catch its light: a small bright heart in a wide soft glow.
        gl_FragColor = vec4(c * mix(smoothstep(1., .1, r) * 1.3, smoothstep(0.26, 0.06, r) * 0.9 + (0.30 - 0.18 * uNight) * wide * wide * wide, glow) * f, 1.0); ${SIGHT} }`,
  });
  const p = new Points(g, m);
  p.onBeforeRender = (r) => { high.value = r.getDrawingBufferSize(buffer).y; };
  p.frustumCulled = false;
  p.renderOrder = 8;
  return p;
}

/** The same lamps mirrored in the wet paving: water lies on rough stone, so each is drawn out into a streak towards the eye. One set of points, no cost to the paving itself. */
function streaks(of: BufferGeometry) {
  const LONG = 0.055, size = new Vector2(), high = { value: 800 };
  const p = new Points(of, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { high, uRain: WEATHER.uRain },
    vertexShader: `attribute vec3 tint; varying vec3 c; varying vec3 turn; uniform float high, uRain;
      void main(){
        vec2 to = position.xz - cameraPosition.xz; float far = max(length(to), 1.0), eye = max(cameraPosition.y, 0.5), low = eye / far;
        // The middle and the near end of the streak on the ground, both straight below the lamp as the eye sees it
        vec2 at = cameraPosition.xz + to / far * eye / (low + ${(LONG / 2).toFixed(4)}), end = cameraPosition.xz + to / far * eye / (low + ${LONG.toFixed(4)});
        vec4 mv = viewMatrix * vec4(at.x, 0.0, at.y, 1.0), e = projectionMatrix * viewMatrix * vec4(end.x, 0.0, end.y, 1.0);
        // Only where that place is paved: the runway, the long taxiway, the apron. Grass mirrors nothing.
        float paved = max(step(abs(at.x), ${W.toFixed(1)}) * step(abs(at.y), ${L.toFixed(1)}), step(140.0, at.x) * step(at.x, 160.0) * step(abs(at.y), ${(L - 30).toFixed(1)}));
        float px = high * 0.5 * projectionMatrix[1][1] * ${LONG.toFixed(4)};
        c = tint * paved * uRain * 0.55 * exp(-far / 1400.0) * smoothstep(160.0, 60.0, eye) * min(1.3, 110.0 / far + 0.06);
        vec2 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xy; turn = vec3(up / max(length(up), 0.001), max(0.022, 0.9 / px));
        gl_Position = projectionMatrix * mv; gl_Position.z = (e.z / max(e.w, 0.01) - 0.0002) * gl_Position.w; gl_PointSize = px;
        if (paved < 0.5 || e.w < 0.1) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `varying vec3 c; varying vec3 turn;
      void main(){ vec2 q = vec2(gl_PointCoord.x - 0.5, 0.5 - gl_PointCoord.y); float down = 0.5 - dot(q, turn.xy), side = dot(q, vec2(turn.y, -turn.x)) / (turn.z * (1.0 + 1.5 * down));
        gl_FragColor = vec4(c * exp(-side * side - 3.2 * down) * smoothstep(0.0, 0.06, down) * smoothstep(1.0, 0.6, down), 1.0); ${SIGHT} }`,
  }));
  p.onBeforeRender = (r) => { high.value = r.getDrawingBufferSize(size).y; };
  p.frustumCulled = false; p.renderOrder = 7.9;
  return p;
}

/** Where the tyres stand, measured on the models from the middle of the jet: main ones to the side and back, nose one back */
const WHEELS: Record<PlaneId, number[]> = { f16: [1.18, 1.62, -1.90], f35: [2.04, 1.16, -4.70], f18: [1.55, 1.12, -4.55], f22: [1.62, 0.95, -5.12] };

export function createAirport(a: Assets, renderer: WebGLRenderer) {
  const group = new Group(), { solid, near } = lay(a), wind = sock();
  const shade = shadows(renderer, solid), halls = new Mesh(solid, solidMaterial(a.materials, shade));
  const mirror = createMirror(), paved = paving(a, mirror.uniforms), under = (paved.material as ShaderMaterial).uniforms, life = createBustle(a.materials, shade, { truck, car, wheels });
  group.add(paved, markings(a), halls, shade.quad, boards(), life.group, ...wind.meshes);

  // Edge, threshold and approach lights
  const p: number[] = [], c: number[] = [], rows: number[] = [], ALONE = 1e4;
  const add = (x: number, z: number, r: number, g: number, b: number, y = 0.5, next = ALONE, beside = ALONE, many = 1) => { p.push(x, y, z); c.push(r, g, b); rows.push(next, beside, many); };
  for (let z = -L; z <= L; z += 60) for (const s of [1, -1]) add(s * (W + 2), z, 1, 0.85, 0.55, 0.5, 60);
  for (let x = -W; x <= W; x += 4) { add(x, L + 3, 0.1, 1, 0.35, 0.5, ALONE, 4, 16); add(x, -L - 3, 1, 0.12, 0.08, 0.5, ALONE, 4, 16); }
  for (let i = 1; i <= 30; i++) for (let k = -2; k <= 2; k++) add(k * 1.4, L + 30 * i, 1, 0.95, 0.85, 1.2, 30, 1.4, 5);
  for (let x = -15; x <= 15; x += 2.5) add(x, L + 300, 1, 0.95, 0.85, 1.2, ALONE, 2.5, 13);
  // Blue lamps along the taxiways and round the apron
  for (let z = -L + 60; z <= L - 60; z += 40) { add(139, z, 0.1, 0.25, 1, 0.5, 40); if (Math.abs(z) > 360) add(161, z, 0.1, 0.25, 1, 0.5, 40); }
  // Red ones on everything tall
  for (const [x, y, z] of [[405.5, 42.9, -65], [455, 27.6, -40], [485, 26.2, 215], [447, 16.6, 14], [-116, 14.2, RUNWAY.aimZ]]) add(x, z, 1, 0.05, 0.03, y);
  // Sunk into the runway for whoever comes the lit way: the middle line, red and white by turns from 900 m before the end, red alone over
  // the last 300 m, and three abreast on both sides where the wheels touch. In clear daylight they are off.
  const standing = p.length / 3;
  for (let z = L - 15; z > -L; z -= 15) { const left = z + L, red = left < 300 || (left < 900 && Math.round(z / 15) % 2 === 0); if (red) add(INSET, z, 0.85, 0.08, 0.05, 0.08, 15); else add(INSET, z, 0.75, 0.70, 0.60, 0.08, 15); }
  for (let z = L - 30; z > L - 900; z -= 30) for (const s of [-1, 1]) for (const k of [10.2, 11.7, 13.2]) add(s * k, z, 0.55, 0.51, 0.44, 0.08, 30, 1.5, 3);
  const lamps = lights(p, c, 0.6, 0.6, rows);
  const wet = streaks(lamps.geometry);
  group.add(lamps, wet);

  // Green lamps in the middle of the way to the runway: they are lit ahead of the jet and go out behind it.
  // The way back after a landing may be longer than the way out: there are lamps for both, and they are laid anew when the way changes.
  const every = 12, most = 170, guide = lights(new Array(most * 3).fill(0), new Array(most * 3).fill(0), 0.42), guideTint = guide.geometry.getAttribute('tint') as BufferAttribute, guideAt = guide.geometry.getAttribute('position') as BufferAttribute;
  let laid: Path | null = null, lamped = 0; guide.frustumCulled = false;
  guide.visible = false; group.add(guide);
  // The lamps in the mouths of the shelters, lit after dark
  const sheds = lights(SHELTERS.flatMap((z) => [220.5, 7.2, z, 297.5, 7.2, z]), SHELTERS.flatMap(() => [1, 0.93, 0.78, 1, 0.93, 0.78]), 0.7); sheds.visible = false; group.add(sheds);

  // PAPI: at each end four lamps left of the runway that turn from white to red below the 3 degree slope.
  // The ninth is the airfield's beacon on the tower: a turning lamp that shows white and green by turns when the light is poor.
  const papi = lights([...[1, -1].flatMap((e) => [-46, -40, -34, -28].flatMap((x) => [x * e, 1, RUNWAY.aimZ * e])), 402, 41.6, -68], new Array(27).fill(1), 3.4);
  group.add(papi);
  const papiTint = papi.geometry.getAttribute('tint') as BufferAttribute;
  // Listed from the outside in: the lamp nearest the runway asks for the steepest path, so the red ones grow from its side.
  const slopes = [2.5, 2.83, 3.17, 3.5];

  return {
    group,
    /** What stands on the wet paving is drawn first, upside down. To be called before every picture of the world. */
    mirror: (world: Scene, eye: Camera, jet: Object3D) => mirror.draw(renderer, world, eye, WEATHER.uRain.value, group, [halls, life.group], [jet]),
    wind: wind.set,
    /** The sun stands elsewhere now, or not at all */
    sun() { sheds.visible = WEATHER.uNight.value > 0; shade.quad.visible = !WEATHER.uRain.value && !WEATHER.uFog.value; if (shade.quad.visible) shade.draw(); },
    update(eye: Vector3, pixelRatio: number, time: number, jet: { pos: Vector3; quat: Quaternion; heightAboveGround: number }, plane: PlaneId, way: Route) {
      wind.time.value = time; life.update(eye, time, jet.pos);
      lamps.geometry.setDrawRange(0, WEATHER.uRain.value || WEATHER.uFog.value || WEATHER.uNight.value || WEATHER.uDawn.value ? Infinity : standing);
      wet.visible = WEATHER.uRain.value > 0 && eye.y < 160 && Math.abs(eye.x) < 6000 && Math.abs(eye.z) < 6000;
      const { x, y, z, w } = jet.quat;
      (under.jet.value as Vector4).set(jet.pos.x, jet.pos.z, Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)), Math.max(0, 1 - jet.heightAboveGround / 6));
      (under.wheel.value as Vector3).fromArray(WHEELS[plane]);
      // From 25 km the buildings are smaller than a pixel.
      solid.setDrawRange(0, Math.hypot(eye.x - HALL[0], eye.z - HALL[1]) < 1300 ? Infinity : near);
      halls.visible = eye.x * eye.x + eye.z * eye.z < 25_000 ** 2;
      [1, -1].forEach((e, n) => {
        const angle = Math.atan2(eye.y, Math.max(eye.z * e - RUNWAY.aimZ, 1)) * 180 / Math.PI;
        slopes.forEach((s, i) => (angle > s ? papiTint.setXYZ(n * 4 + i, 1, 0.97, 0.9) : papiTint.setXYZ(n * 4 + i, 1, 0.06, 0.03)));
      });
      const turn = time / 5 % 1, flash = Math.exp(-((((turn * 2) % 1 - 0.5) / 0.045) ** 2)) * (WEATHER.uNight.value || 0.8 * WEATHER.uRain.value || 0.7 * WEATHER.uDawn.value || WEATHER.uFog.value) * 2.2;
      papiTint.setXYZ(8, flash * (turn < 0.5 ? 1 : 0.08), flash, flash * (turn < 0.5 ? 0.92 : 0.35));
      papiTint.needsUpdate = true;
      guide.visible = way.active;
      if (way.active) {
        if (laid !== way.path) {
          laid = way.path; lamped = Math.min(most, Math.floor((way.home ? way.left + way.at - 6 : LINED + 24) / every));
          for (let i = 0; i < lamped; i++) { const [x, z] = along((i + 1) * every, laid); guideAt.setXYZ(i, x, 0.12, z); }
          guideAt.needsUpdate = true; guide.geometry.setDrawRange(0, lamped);
        }
        for (let i = 0; i < lamped; i++) { const far = (i + 1) * every - way.at, k = far < 2 ? 0 : far < 170 ? 1.2 : 0.25; guideTint.setXYZ(i, 0.08 * k, k, 0.32 * k); }
        guideTint.needsUpdate = true;
      }
      for (const l of [lamps, papi, guide, sheds]) (l.material as ShaderMaterial).uniforms.scale.value = pixelRatio;
    },
  };
}
