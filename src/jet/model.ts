import { SIGHT } from '../world/nightsight';
import {
  Quaternion,
  AdditiveBlending, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DoubleSide, FramebufferTexture, FrontSide, Group, InterleavedBuffer,
  InterleavedBufferAttribute, BufferAttribute, Mesh, MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, PlaneGeometry,
  CanvasTexture, MeshDepthMaterial, Scene, ShaderMaterial, Sprite, SpriteMaterial, Vector2, Vector3, WebGLRenderTarget, type Material, type Object3D, type WebGLRenderer, Vector4,
} from 'three';
import type { JetFiles } from '../assets';
import type { LookSpec, Plane } from '../planes';
import { shade, sunlit } from '../sim/shade';
import { clamp, type Flight, GIVE } from '../sim/flight';
import { drawnHeight } from '../sim/terrain-height';
import { SUN_DIR, WEATHER, lampBy } from '../world/air';
import { FLOOD, floodlit } from './inside';

interface Part { name: string; twin: 0 | 1 | 2; v: [number, number]; i: [number, number]; pivot: [number, number, number]; axis: [number, number, number] }

/** Floats for one point: place, normal, spot on the picture, and how much of the sky it sees */
const STEP = 9;

/** Reads the mesh written by tools/jetkit.py: 16 bytes a point, one buffer for all parts, right halves only. */
function read(file: ArrayBuffer) {
  const size = new DataView(file).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size))) as { scale: number; vertices: number; indices: number; parts: Part[] };
  const start = 4 + size, faces = start + head.vertices * 16;
  const shape = (p: Part, sides: number[]) => {
    const raw = file.slice(start + p.v[0] * 16, start + (p.v[0] + p.v[1]) * 16), n = p.v[1];
    const s16 = new Int16Array(raw), s8 = new Int8Array(raw), u16 = new Uint16Array(raw);
    // Plain floats: scaled integers would need a scaled mesh, which breaks nested parts.
    const data = new Float32Array(n * STEP * sides.length);
    const from = new Uint16Array(file.slice(faces + p.i[0] * 2, faces + (p.i[0] + p.i[1]) * 2)), index = new Uint16Array(from.length * sides.length);
    sides.forEach((side, half) => {
      for (let k = 0, o = half * n * STEP; k < n; k++, o += STEP) {
        for (let c = 0; c < 3; c++) {
          const m = c ? 1 : side;
          data[o + c] = m * s16[k * 8 + c] / 32767 * head.scale;
          data[o + 3 + c] = m * s8[k * 16 + 8 + c] / 127;
        }
        data[o + 6] = u16[k * 8 + 6] / 65535; data[o + 7] = u16[k * 8 + 7] / 65535;
        data[o + 8] = s16[k * 8 + 3] / 32767;
      }
      // In a mirror image the faces turn the other way round.
      for (let i = 0, o = half * from.length; i < from.length; i += 3, o += 3) {
        index[o] = from[i] + half * n; index[o + 1] = from[i + (side > 0 ? 1 : 2)] + half * n; index[o + 2] = from[i + (side > 0 ? 2 : 1)] + half * n;
      }
    });
    const g = new BufferGeometry(), b = new InterleavedBuffer(data, STEP);
    g.setAttribute('position', new InterleavedBufferAttribute(b, 3, 0));
    g.setAttribute('normal', new InterleavedBufferAttribute(b, 3, 3));
    g.setAttribute('uv', new InterleavedBufferAttribute(b, 2, 6));
    g.setAttribute('shade', new InterleavedBufferAttribute(b, 1, 8));
    g.setIndex(new BufferAttribute(index, 1));
    return g;
  };
  return head.parts.flatMap((p) => {
    if (p.twin !== 1) return [{ ...p, geometry: shape(p, p.twin ? [1, -1] : [1]) }];
    const [x, y, z] = p.pivot, [ax, ay, az] = p.axis;
    // The same angle moves both sides like a mirror image.
    return [{ ...p, geometry: shape(p, [1]) },
      { ...p, name: `${p.name.slice(0, -1)}L`, pivot: [-x, y, z] as const, axis: [ax, -ay, -az] as const, geometry: shape(p, [-1]) }];
  });
}

const FLAME_VERTEX = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

/**
 * Afterburner. By day it is clear glowing gas: a pale violet core with a chain of bright knots, a thin orange skin round it.
 * Each pixel walks along its line of sight through the gas, so it looks right from the side and from straight behind.
 */
function plume(radius: number) {
  const uniforms = { uTime: { value: 0 }, uPower: { value: 0 }, uLong: { value: 6 } };
  const mesh = new Mesh(new CylinderGeometry(1, 1, 1, 20).rotateX(Math.PI / 2).translate(0, 0, 0.5), new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending, side: FrontSide,
    vertexShader: `varying vec3 vAt, vEye; void main(){ vAt = position; vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    // Inside the cylinder: x and y are 1 at its wall, z runs from 0 at the nozzle's mouth to 1 at its end. Seen from behind, the gas goes on into the pipe.
    fragmentShader: `uniform float uTime, uPower, uLong; varying vec3 vAt, vEye;
      void main(){
        vec3 d = normalize((vAt - vEye) * vec3(1.0, 1.0, uLong));
        vec3 v = d / vec3(1.0, 1.0, uLong), p = vAt;
        float a = max(dot(v.xy, v.xy), 1e-6), b = dot(p.xy, v.xy), c = dot(p.xy, p.xy) - 1.0;
        float far = (-b + sqrt(max(b * b - a * c, 0.0))) / a;
        far = min(far, max((v.z > 0.0 ? 1.0 - p.z : -0.12 - p.z) / (abs(v.z) < 1e-4 ? 1e-4 : v.z), 0.0));
        float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)) + uTime * 7.3)), go = far / 16.0;
        vec3 sum = vec3(0.0);
        p += v * go * grain;
        for (int i = 0; i < 16; i++, p += v * go) {
          float s = clamp(p.z, 0.0, 1.0), m = s * uLong, knot = m / 0.82 - 0.5;
          float swell = 0.5 + 0.5 * cos(knot * 6.2832);
          float wave = 0.05 * sin(m * 7.0 - uTime * 61.0 + p.x * 5.0) + 0.04 * sin(m * 12.0 - uTime * 97.0 + p.y * 7.0);
          float edge = mix(0.80, 0.34, pow(s, 0.8)) * (1.0 - 0.10 * swell * exp(-s * 3.0)) + wave * (0.3 + s);
          float r = length(p.xy), fade = (1.0 - s) * (1.0 - s);
          float core = smoothstep(edge, edge * 0.25, r);
          float hot = floor(knot + 0.5) < 0.0 ? 0.0 : exp(-pow((fract(knot + 0.5) - 0.5) * 3.6, 2.0)) * exp(-pow(r / 0.27, 2.0)) * exp(-s * 2.6);
          float rim = exp(-pow((r - edge * 0.92) / 0.10, 2.0));
          sum += mix(mix(vec3(1.35, 0.84, 0.50), vec3(0.36, 0.32, 0.62), smoothstep(-0.02, 0.10, p.z)), vec3(0.80, 0.40, 0.18), smoothstep(0.1, 0.7, s)) * core * fade * 0.45
            + vec3(1.0, 0.80, 0.60) * hot * 2.6 + vec3(1.0, 0.40, 0.12) * rim * fade * 0.28 * step(0.0, p.z);
        }
        float flick = 0.94 + 0.06 * sin(uTime * 53.0) * sin(uTime * 37.0);
        gl_FragColor = vec4(1.0 - exp(-sum * go * uPower * flick), 1.0); ${SIGHT}
      }`,
  }));
  mesh.scale.set(radius, radius, 1);
  const group = new Group();
  mesh.renderOrder = 5.2;
  group.add(mesh);
  return { group, uniforms };
}

/**
 * Hot air behind the engine bends the light: the picture drawn so far trembles there. It takes a copy of a small piece
 * of the screen, which is cheap on a computer but not on a phone's chip, so phones go without it.
 */
const SHIMMER = 384;
function shimmer(root: number, x: number, y: number) {
  const copy = new FramebufferTexture(SHIMMER, SHIMMER), corner = new Vector2(), size = new Vector2(), middle = new Vector3();
  const uniforms = { uMap: { value: copy }, uCorner: { value: corner }, uTime: { value: 0 }, uPower: { value: 0 }, uFocal: { value: 1 } };
  const mesh = new Mesh(new CylinderGeometry(1, 1, 1, 16).rotateX(Math.PI / 2).translate(0, 0, 0.5), new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec3 vAt, vEye; varying float vFar; void main(){ vAt = position; vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; vec4 p = modelViewMatrix * vec4(position, 1.0); vFar = -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform sampler2D uMap; uniform vec2 uCorner; uniform float uTime, uPower, uFocal; varying vec3 vAt, vEye; varying float vFar;
      void main(){
        // Where the line of sight comes closest to the middle of the stream. It starts behind the tail, which stays still.
        vec3 v = vAt - vEye;
        vec3 p = vAt + v * clamp(-dot(vAt.xy, v.xy) / max(dot(v.xy, v.xy), 1e-5), 0.0, 1.0 / max(abs(v.z), 0.05));
        float s = clamp(p.z, 0.0, 1.0), k = smoothstep(1.0, 0.35, length(p.xy) / mix(0.55, 1.0, s)) * (1.0 - s) * smoothstep(0.09, 0.24, s);
        vec2 q = vec2(p.z * 58.0 - uTime * 41.0, (p.x + p.y) * 7.0);
        vec2 bend = vec2(sin(q.x + q.y * 1.7) + 0.6 * sin(q.x * 2.3 - q.y * 2.9 + uTime * 5.0), cos(q.x * 1.3 - q.y * 2.1) + 0.6 * sin(q.x * 2.9 + q.y * 3.7));
        vec2 at = gl_FragCoord.xy - uCorner;
        float inside = smoothstep(0.0, 24.0, min(min(at.x, at.y), min(${SHIMMER}.0 - at.x, ${SHIMMER}.0 - at.y)));
        gl_FragColor = vec4(texture2D(uMap, (at + bend * k * uPower * 0.013 * uFocal / vFar) / ${SHIMMER}.0).rgb, min(1.0, k * 4.0) * inside);
      }`,
  }));
  mesh.position.set(x, y, root); mesh.scale.set(1.15, 1.15, 13); mesh.renderOrder = 5.1; mesh.name = 'shimmer';
  mesh.onBeforeRender = (renderer, _, camera) => {
    if (renderer.getRenderTarget()) return;
    renderer.getDrawingBufferSize(size);
    middle.set(0, 0, 0.12).applyMatrix4(mesh.matrixWorld).project(camera);
    corner.set((middle.x * 0.5 + 0.5) * size.x, (middle.y * 0.5 + 0.5) * size.y).addScalar(-SHIMMER / 2).round();
    corner.x = clamp(corner.x, 0, Math.max(0, size.x - SHIMMER)); corner.y = clamp(corner.y, 0, Math.max(0, size.y - SHIMMER));
    uniforms.uFocal.value = camera.projectionMatrix.elements[5] * size.y / 2;
    renderer.copyFramebufferToTexture(copy, corner);
  };
  return { mesh, uniforms };
}

/**
 * The jet's true outline seen from the sun, drawn small once a frame and laid on the ground.
 * The higher the jet, the softer the edge, as with a real sun half a degree wide.
 */
function groundShadow(reach = 9) {
  const size = 256;
  const target = new WebGLRenderTarget(size, size, { depthBuffer: false });
  const camera = new OrthographicCamera(-reach, reach, reach, -reach, 1, 60);
  const scene = new Scene(), ink = new MeshBasicMaterial({ color: 0xffffff, side: DoubleSide });
  scene.background = new Color(0x000000);
  scene.overrideMaterial = ink;
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -400,
    uniforms: { uMap: { value: target.texture }, uSoft: { value: 0.002 }, uDark: { value: 0.6 } },
    vertexShader: FLAME_VERTEX,
    fragmentShader: `uniform sampler2D uMap; uniform float uSoft, uDark; varying vec2 vUv;
      void main(){
        float s = 0.0;
        for (int i = 0; i < 16; i++) { float k = float(i), r = sqrt((k + 0.5) / 16.0) * uSoft; s += texture2D(uMap, vUv + r * vec2(cos(k * 2.4), sin(k * 2.4))).r; }
        gl_FragColor = vec4(0.012, 0.016, 0.026, s / 16.0 * uDark);
      }`,
  });
  const quad = new Mesh(new PlaneGeometry(1, 1), material);
  quad.renderOrder = 4.6; quad.frustumCulled = false; quad.matrixAutoUpdate = false;
  const right = new Vector3(), up = new Vector3(), c = new Vector3(), from = new Vector3(), ABOVE = new Vector3(0, 1, 0), below = new Vector3(), fall = { spot: new Vector3(), up: new Vector3(), far: 0, rest: 0 };
  return {
    quad,
    render(renderer: WebGLRenderer, jet: Object3D, home: Object3D, height: number, groundAt: (x: number, z: number) => number) {
      quad.visible = height < 700;
      if (!quad.visible) return;
      // In the air it falls where the sun's ray meets the land, and lies on that slope; on the ground and just above it the field is flat.
      const slope = height > 12 ? shade(jet.position, SUN_DIR, groundAt, reach, fall) : null, lit = height > 12 ? (slope ? sunlit(jet.position, SUN_DIR, groundAt) * clamp((fall.up.dot(SUN_DIR) - 0.1) / 0.15, 0, 1) : 0) : 1;
      if (lit <= 0.01) { quad.visible = false; return; }
      // At night, standing under one of the airfield's lamps, it is that lamp and not the moon.
      const [lx, ly, lz, near] = WEATHER.uNight.value && height < 4 ? lampBy(jet.position.x, jet.position.z) : [0, 0, 0, 0], lamp = near > 0.05 ? near : 0;
      if (lamp) { from.set(lx, ly, lz).sub(jet.position); from.y = Math.max(from.y, 0.45 * Math.hypot(from.x, from.z)); from.normalize(); } else from.copy(SUN_DIR);
      const was = jet.visible, light = ['mist', 'glow'].map((name) => jet.getObjectByName(name)).filter((o) => o !== undefined);
      for (const o of light) o.visible = false;
      jet.visible = true;
      camera.position.copy(jet.position).addScaledVector(from, 30);
      camera.up.set(0, 1, 0);
      camera.lookAt(jet.position);
      camera.updateMatrixWorld();
      scene.add(jet);
      const shadows = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = shadows;
      home.add(jet);
      jet.visible = was;
      for (const o of light) o.visible = true;
      // Slide the picture's edges down the sun's rays to the ground plane.
      const y = groundAt(jet.position.x - from.x / from.y * height, jet.position.z - from.z / from.y * height) + 0.06;
      const lean = slope ? fall.up : ABOVE, foot = slope ? fall.spot.addScaledVector(fall.up, 0.06 + fall.rest) : below.set(jet.position.x, y, jet.position.z), steep = lean.dot(from);
      const drop = (p: Vector3) => p.addScaledVector(from, -(lean.dot(p) - lean.dot(foot)) / steep);
      camera.matrixWorld.extractBasis(right, up, c);
      const o = drop(c.copy(jet.position)).clone();
      const a = drop(c.copy(jet.position).addScaledVector(right, reach * 2)).sub(o).clone();
      const b = drop(c.copy(jet.position).addScaledVector(up, reach * 2)).sub(o).clone();
      quad.matrix.makeBasis(a, b, lean).setPosition(o);
      quad.matrixWorldNeedsUpdate = true;
      material.uniforms.uSoft.value = clamp(0.0025 + (slope ? fall.far : height / from.y) * 0.0093 / (reach * 2) * 0.5, 0, 0.12);
      material.uniforms.uDark.value = 0.62 * lit * clamp(1.15 - height / 600, 0, 1) * (1 - Math.max(0.72 * WEATHER.uRain.value, 0.93 * WEATHER.uFog.value)) * (1 - 0.85 * WEATHER.uNight.value);
      if (lamp) material.uniforms.uDark.value = 0.8 * Math.min(1, lamp * 1.5);
    },
  };
}

/** Little sky reaches the ground beneath a wheel or a belly, whatever the sun does: soft dark spots that lie under the jet. */
function footing(spots: [number, number, number, number, number][]) {
  const at: number[] = [], uv: number[] = [], dark: number[] = [], index: number[] = [];
  spots.forEach(([x, z, w, l, k], i) => {
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(x + a * w, 0, z + b * l); uv.push(a, b); dark.push(k); }
    index.push(...[0, 2, 1, 0, 3, 2].map((j) => j + i * 4));
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('dark', new BufferAttribute(new Float32Array(dark), 1)); g.setIndex(index);
  const m = new Mesh(g, new ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -400,
    vertexShader: 'attribute float dark; varying float d; varying vec2 u; void main(){ u = uv; d = dark; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float d; varying vec2 u; void main(){ float k = max(0.0, 1.0 - dot(u, u)); gl_FragColor = vec4(0.012, 0.014, 0.018, d * k * k); }',
  }));
  m.renderOrder = 4.7;
  return m;
}

/** How far the wing has bent at a place, 0 at the root and 1 at the tip: a beam held at one end */
export function bentAt(x: number, root: number, tip: number) { const t = Math.max(0, (Math.abs(x) - root) / (tip - root)); return t * t * (1.5 - 0.5 * t); }

/** What bends, in the world: how far the wing tips have risen, and how far the tip of the right and of the left fin stands aside */
interface Bends { rise: { value: Vector3 }; right: { value: Vector3 }; left: { value: Vector3 } }
/** Moves every point of the wings and the fins by its share */
function flexible(s: { vertexShader: string; uniforms: Record<string, { value: unknown }> }, { rise, right, left }: Bends) {
  s.uniforms.uRise = rise; s.uniforms.uRight = right; s.uniforms.uLeft = left;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 bend; uniform vec3 uRise, uRight, uLeft;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += (bend.x * uRise + abs(bend.y) * (bend.y > 0.0 ? uRight : uLeft)) * mat3(modelMatrix);');
}

/**
 * Light from the sky on the skin. Where the jet itself hides the sky, the light that is left has bounced off
 * grey paint and tarmac and is no longer blue; and close to the ground the belly sees mostly its own shadow.
 */
/** How far outside its root a wing breaks off, m: the load is greatest there */
const BREAK = 0.7;
/** From the seat the front of the model is left out, because the cockpit's picture stands there: x, all above this height, y, all ahead of this place, both only ahead of z; in the body's own measures */
export const CUT = { value: new Vector3(1e3, -1e3, 0) };
/** `shorn`: x, the side whose wing is off, 0 for none; y, 1 on the jet itself and -1 on the wing that came away; z, how far from the middle it broke, m */
function shadeSkin(m: MeshStandardMaterial, low: { value: number }, glow: { value: Vector4 }, bends: Bends, shorn: { value: Vector3 }) {
  m.onBeforeCompile = (s) => {
    flexible(s, bends);
    s.uniforms.uLow = low; s.uniforms.uGlow = glow; s.uniforms.uFlood = FLOOD; s.uniforms.uCut = CUT; s.uniforms.uShorn = shorn; s.fragmentShader = floodlit(s.fragmentShader, 0.3);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float shade; varying float vShade, vSpan; varying vec3 vRaw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = shade; vRaw = position; vSpan = bend.z;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShade, vSpan; uniform vec3 uShorn; uniform float uLow; uniform vec4 uGlow; uniform vec3 uCut; varying vec3 vRaw;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vRaw.z < uCut.z && (vRaw.y > uCut.x || vRaw.z < uCut.y)) discard;\nfloat charred = 0.0; if (uShorn.x != 0.0) { float off = vSpan * uShorn.x - uShorn.z - 0.16 * sin(vRaw.z * 3.7) - 0.06 * sin(vRaw.z * 11.3 + vRaw.y * 9.0); if (off * uShorn.y > 0.0) discard; charred = smoothstep(0.9, 0.1, abs(off)); }')
      // Where the wing broke off the skin is burnt, and the hollow inside is black.
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - 0.93 * charred;\n#ifdef DOUBLE_SIDED\nif (uShorn.x != 0.0 && !gl_FrontFacing) diffuseColor.rgb = vec3(0.02);\n#endif').replace('#include <aomap_fragment>', `
      float open = texture2D(aoMap, vAoMapUv).r * vShade;
      open *= 1.0 - uLow * 0.35 * smoothstep(0.1, -0.9, inverseTransformDirection(geometryNormal, viewMatrix).y);
      // Sunlit fields and concrete throw light up at the belly.
      float lit = 1.4 + 1.1 * smoothstep(-0.1, -0.9, inverseTransformDirection(geometryNormal, viewMatrix).y);
      vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
      vec3 tint = mix(vec3(1.0, 0.97, 0.92), vec3(1.0), open);
      reflectedLight.indirectDiffuse = mix(vec3(dot(reflectedLight.indirectDiffuse, LUMA)), reflectedLight.indirectDiffuse, 0.25 + 0.45 * open) * tint * lit * computeMultiBounceOcclusion(open, material.diffuseContribution);
      reflectedLight.indirectSpecular = mix(vec3(dot(reflectedLight.indirectSpecular, LUMA)), reflectedLight.indirectSpecular, 0.15 + 0.5 * open) * tint
        * computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), open, material.roughness);
      // The burner's flame lights the tail from behind: hardly seen by day, all there is at night.
      if (uGlow.w > 0.0) { vec3 way = (viewMatrix * vec4(uGlow.xyz, 1.0)).xyz + vViewPosition; float d2 = dot(way, way);
        reflectedLight.directDiffuse += vec3(1.0, 0.47, 0.17) * uGlow.w * max(dot(geometryNormal, way) / sqrt(d2) * 0.8 + 0.2, 0.0) / (1.0 + d2) * material.diffuseContribution; }`);
  };
}

/**
 * A wheel well: the mesh is a flat sheet over the opening, and the picture on it is the room behind, found by following the eye's
 * ray to the roof or a wall. Painted white with ribs, pipes and a bundle of cables, brighter towards the opening.
 */
function wellMaterial(g: BufferGeometry) {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: { lo: { value: min.clone() }, hi: { value: new Vector3(max.x, max.y + 0.55, max.z) }, sun: { value: SUN_DIR } },
    vertexShader: `varying vec3 p, e; varying vec3 up;
      void main(){ p = position; e = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; up = mat3(modelMatrix) * vec3(0.0, -1.0, 0.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 p, e; varying vec3 up; uniform vec3 lo, hi, sun;
      float line(float x, float at, float w){ return smoothstep(w, w * 0.6, abs(x - at)); }
      void main(){
        vec3 d = normalize(p - e); d += vec3(lessThan(abs(d), vec3(1e-4))) * 1e-4;
        vec3 t = (mix(lo, hi, step(0.0, d)) - p) / d;
        if (d.y <= 0.0) t.y = 1e3;
        float s = max(min(t.x, min(t.y, t.z)), 0.0); vec3 q = p + d * s;
        float roof = step(t.y, min(t.x, t.z)), deep = clamp((q.y - lo.y) / (hi.y - lo.y), 0.0, 1.0);
        vec3 c = vec3(0.60, 0.60, 0.56);
        // Ribs across every 28 cm with a shaded side, then pipes and cables along the roof
        float r = fract(q.z / 0.28); c *= mix(1.0, 0.55, smoothstep(0.80, 0.84, r)) * mix(1.0, 1.25, smoothstep(0.10, 0.0, r));
        float across = (q.x - lo.x) / (hi.x - lo.x);
        c = mix(c, vec3(0.22, 0.23, 0.24), roof * max(line(across, 0.24, 0.035), line(across, 0.33, 0.025)));
        c = mix(c, vec3(0.05), roof * line(across, 0.74 + 0.02 * sin(q.z * 9.0), 0.05));
        c = mix(c, vec3(0.30, 0.22, 0.08), roof * line(across, 0.86, 0.02));
        // Corners are darker, and so is the roof far from the opening.
        vec3 edge = min(q - lo, hi - q); float corner = mix(min(edge.x, edge.z), min(max(edge.x, edge.z), edge.y), 1.0 - roof);
        float sky = 0.5 + 0.5 * normalize(up).y;
        vec3 light = mix(vec3(0.42, 0.40, 0.35), vec3(0.55, 0.65, 0.80), sky) * mix(1.0, 0.45, deep) * (0.5 + 0.5 * smoothstep(0.0, 0.12, corner));
        light += vec3(1.0, 0.9, 0.76) * 0.9 * max(dot(normalize(up), sun), 0.0) * (1.0 - deep);
        gl_FragColor = vec4(c * light, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Glass is clear when looked through and a mirror at a slant; what it mirrors hides what is behind it. */
function polish(m: MeshStandardMaterial) {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float slant = pow(1.0 - saturate(abs(dot(normal, normalize(vViewPosition)))), 3.0);
      float gloss = max(max(totalSpecular.r, totalSpecular.g), totalSpecular.b);
      diffuseColor.a = clamp(diffuseColor.a + slant * 0.65 + gloss * 0.5, 0.0, 0.97);
      #include <opaque_fragment>`);
  };
}

/** A soft round spot for lamps. */
function haloTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d')!, s = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  s.addColorStop(0, '#fff'); s.addColorStop(0.25, 'rgba(255,255,255,.35)'); s.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = s; g.fillRect(0, 0, 32, 32);
  return new CanvasTexture(c);
}

/**
 * The F-35's gun sleeps under a lid on the front of its bulge. The lid stands up on its inner edge while the gun fires,
 * and shows the four barrels in their trough (after photographs of the gun trials).
 */
function gunPort(skin: MeshStandardMaterial) {
  const group = new Group(), lid = new Group(), opening = new Group();
  const dark = new MeshStandardMaterial({ color: 0x08080a, roughness: 0.95, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const steel = new MeshStandardMaterial({ color: 0x6a6d70, roughness: 0.35, metalness: 0.9 });
  const inner = new MeshStandardMaterial({ color: 0x6d7276, roughness: 0.7, metalness: 0.1, emissive: 0xff4a10, emissiveIntensity: 0, side: DoubleSide });
  const outer = new MeshStandardMaterial({ color: 0x4a525c, roughness: skin.roughness * 0.55, metalness: 0.3, side: DoubleSide });
  // The bulge of tools/build_f35.py, and the piece of its skin that is the lid
  const cx = -1.12, cy = 0.3, cz = -2.75, half = 0.13, front = -3.86, rear = -3.12;
  const skinY = (x: number, z: number) => cy + 0.27 * Math.sqrt(Math.max(0, 1 - ((x - cx) / 0.24) ** 2 - ((z - cz) / 1.35) ** 2));
  const patch = (lift: number, inset: number, from: Vector3) => {
    const g = new PlaneGeometry(1, 1, 10, 14), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = cx + p.getX(i) * 2 * (half - inset), z = front + inset + (p.getY(i) + 0.5) * (rear - front - 2 * inset);
      p.setXYZ(i, x - from.x, skinY(x, z) + lift - from.y, z - from.z);
    }
    g.computeVertexNormals();
    return g;
  };
  const hinge = new Vector3(cx + half, skinY(cx + half, rear), rear), axis = new Vector3(cx + half, skinY(cx + half, front), front).sub(hinge).normalize();
  opening.add(new Mesh(patch(0.003, 0.006, new Vector3()), dark));
  const barrels = new Group();
  for (let i = 0; i < 4; i++) {
    const m = new Mesh(new CylinderGeometry(0.02, 0.02, 0.6, 10).rotateX(Math.PI / 2), steel), a = i * Math.PI / 2;
    m.position.set(Math.cos(a) * 0.034, Math.sin(a) * 0.034, 0); barrels.add(m);
  }
  barrels.position.set(cx, 0.5, -3.47); opening.add(barrels);
  lid.position.copy(hinge);
  lid.add(new Mesh(patch(0.006, 0, hinge), outer), new Mesh(patch(-0.012, 0.012, hinge), inner));
  group.add(opening, lid);
  group.traverse((o) => { o.castShadow = o.receiveShadow = true; });
  group.visible = false;
  let open = 0;
  return {
    group,
    update(dt: number, firing: boolean) {
      open = clamp(open + (firing ? dt / 0.12 : -dt / 0.45), 0, 1);
      group.visible = open > 0;
      lid.quaternion.setFromAxisAngle(axis, open * 1.5);
      if (firing) barrels.rotation.z += dt * 70;
      inner.emissiveIntensity = firing ? 0.12 + Math.random() * 0.5 : 0;
    },
  };
}

export function createJet(assets: JetFiles, look: LookSpec, gun?: Plane['gun']) {
  const group = new Group();
  const skin = new MeshStandardMaterial({
    map: assets.color, normalMap: assets.normal, normalScale: new Vector2(0.8, 0.8),
    roughnessMap: assets.orm, metalnessMap: assets.orm, aoMap: assets.orm, roughness: 1, metalness: 1, aoMapIntensity: 1,
  });
  const low = { value: 0 };
  const blaze = { value: new Vector4() };
  const rise = { value: new Vector3() }, right = { value: new Vector3() }, left = { value: new Vector3() }, bent3: Bends = { rise, right, left }, [root] = look.wing, tip = look.lamps.red[0];
  const shorn = { value: new Vector3(0, 1, look.wing[0] + BREAK) };
  shadeSkin(skin, low, blaze, bent3, shorn);
  const depth = new MeshDepthMaterial(); depth.onBeforeCompile = (s) => flexible(s, bent3);
  const glass = new MeshStandardMaterial({ ...look.glass, roughness: 0.04, transparent: true, depthWrite: false });
  polish(glass);
  const parts = new Map<string, { mesh: Mesh; axis: Vector3; home: Vector3 }>();
  const all = read(assets.mesh), fin = all.find((p) => p.name === 'rudderR'); fin?.geometry.computeBoundingBox();
  const [finX, foot, finZ] = fin?.pivot ?? [0, 0, 0], top = foot + (fin?.geometry.boundingBox!.max.y ?? 1);
  for (const p of all) {
    const mesh = new Mesh(p.geometry, (p.name === 'glass' ? glass : p.name.startsWith('well') ? wellMaterial(p.geometry) : skin) as Material);
    mesh.position.fromArray(p.pivot);
    // Wings, their flaps and what hangs on them bend; tail, legs and fins do not. A bomb is stiff and rides on the wing as a whole.
    const at = p.geometry.getAttribute('position'), bends = /^(body|aft|tag|flap|ail|slat|brake|bomb)/.test(p.name), shakes = !!fin && /^(body|aft|tag|rudder)/.test(p.name), bend = new Float32Array(at.count * 3);
    if (bends) for (let i = 0; i < at.count; i++) {
      const x = p.name.startsWith('bomb') ? p.pivot[0] : p.pivot[0] + at.getX(i), y = p.pivot[1] + at.getY(i), z = p.pivot[2] + at.getZ(i) + look.cg;
      const own = clamp((0.9 - y) / 0.3, 0, 1) * clamp((look.wing[2] + 1.2 - z) / 0.6, 0, 1);
      bend[i * 3] = bentAt(x, root, tip) * own; bend[i * 3 + 2] = own > 0.5 ? x : 0;
    }
    // The twin fins, from their foot up; the further up, the further they swing
    if (shakes) for (let i = 0; i < at.count; i++) {
      const x = p.pivot[0] + at.getX(i), y = p.pivot[1] + at.getY(i), z = p.pivot[2] + at.getZ(i);
      if (Math.abs(x) > finX * 0.85 && z > finZ - 3.8) bend[i * 3 + 1] = Math.sign(x) * clamp((y - foot) / (top - foot), 0, 1.1) ** 2;
    }
    p.geometry.setAttribute('bend', new BufferAttribute(bend, 3));
    mesh.customDepthMaterial = depth;
    mesh.castShadow = p.name !== 'glass';
    mesh.receiveShadow = p.name !== 'glass';
    mesh.renderOrder = p.name === 'glass' ? 4.9 : 4.8;
    parts.set(p.name, { mesh, axis: new Vector3().fromArray(p.axis), home: mesh.position.clone() });
    group.add(mesh);
  }
  // Wheels hang on their legs, and turn there.
  const wheelsOn = ['N', 'R', 'L'].map((k) => {
    const wheel = parts.get(`wheel${k}`)!, leg = parts.get(`gear${k}`)!, box = wheel.mesh.geometry;
    box.computeBoundingBox();
    const radius = box.boundingBox!.max.y;
    leg.mesh.add(wheel.mesh); wheel.mesh.position.sub(leg.home);
    // Its shadow on the ground is drawn with the jet's outline; on the jet itself it would not show.
    wheel.mesh.castShadow = false;
    return { mesh: wheel.mesh, radius, at: wheel.home, pace: 0, angle: 0 };
  });
  const underneath = footing([
    ...wheelsOn.flatMap(({ at, radius, mesh }): [number, number, number, number, number][] => {
      const wide = mesh.geometry.boundingBox!.max.x;
      return [[at.x, at.z, wide + 0.30, radius * 0.95, 0.55], [at.x, at.z, wide + 0.05, radius * 0.45, 0.85]];
    }),
    [0, 1.2, 2.6, 7.2, 0.5],
  ]);
  const flat = new Quaternion(), course = new Quaternion(), UP = new Vector3(0, 1, 0);
  const glow = new Group(); glow.name = 'glow'; group.add(glow); glow.add(underneath);
  // A part that one jet has and another lacks is simply not there.
  const turn = (name: string, angle: number) => { const p = parts.get(name); p?.mesh.quaternion.setFromAxisAngle(p.axis, angle); };
  const pipe = look.nozzle, wheels = look.gear, twoFins = parts.has('rudderR'), ailerons = parts.has('ailR');
  const mesh = (name: string) => parts.get(name)!.mesh;

  // Turbine face deep in the pipe
  const port = gun?.door ? gunPort(skin) : null;
  if (port) group.add(port.group);
  const core = new Mesh(new CircleGeometry(pipe.radius, 32), new ShaderMaterial({
    uniforms: { uHeat: { value: new Color() } },
    vertexShader: FLAME_VERTEX,
    fragmentShader: `uniform vec3 uHeat; varying vec2 vUv;
      void main(){
        vec2 p = (vUv - 0.5) * 2.0; float r = length(p), a = atan(p.y, p.x);
        float ring = smoothstep(0.26, 0.5, r) * smoothstep(1.0, 0.72, r);
        float vane = 0.55 + 0.45 * smoothstep(0.1, 0.5, abs(fract(a * 3.8197) - 0.5) * 2.0);
        gl_FragColor = vec4(vec3(0.012) + uHeat * ring * vane, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  const fire = plume(pipe.radius * 1.18), apart = pipe.x ?? 0, fires = apart ? [fire.group, fire.group.clone()] : [fire.group];
  fires.forEach((one, i) => {
    const x = apart * (i ? -1 : 1), face = i ? core.clone() : core;
    if (pipe.flat) { face.scale.y = 0.8; one.scale.set(pipe.flat[0] / pipe.radius, pipe.flat[1] / pipe.radius, 1); }
    face.position.set(x, pipe.y, pipe.core - look.cg); one.position.set(x, pipe.y, pipe.flame - look.cg);
    group.add(face); glow.add(one);
  });

  const hot = matchMedia('(hover: hover) and (pointer: fine)').matches ? shimmer(pipe.flame - look.cg + 0.1, 0, pipe.y) : null;
  if (hot) { if (apart) hot.mesh.scale.x *= 1.7; if (pipe.flat) hot.mesh.scale.y *= 0.7; glow.add(hot.mesh); }

  // Navigation lights: red on the left, green on the right, white on the tail
  const halo = haloTexture(), lamps = new Group(); glow.add(lamps);
  const lamp = (color: number, x: number, y: number, z: number) => {
    const m = new Mesh(new CircleGeometry(0.05, 8), new MeshBasicMaterial({ color, side: DoubleSide }));
    m.position.set(x, y, z - look.cg);
    const halo_ = new Sprite(new SpriteMaterial({ map: halo, color, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0.8 }));
    halo_.position.copy(m.position); halo_.scale.setScalar(0.45); m.renderOrder = halo_.renderOrder = 5.2;
    lamps.add(m, halo_);
  };
  const [lx, ly, lz] = look.lamps.red;
  lamp(0xff2a1c, -lx, ly, lz); lamp(0x2aff7a, lx, ly, lz);
  const tips = [...lamps.children];
  /** No trailing edge goes further down than this, whatever is asked of it at once */
  const lowest = 0.78;
  for (const p of look.lamps.white) lamp(0xfff4dd, ...p);

  // The nozzle's petals hinge at the root: the further back a point lies, the more it moves in or out.
  const petals = mesh('nozzle').geometry.getAttribute('position') as InterleavedBufferAttribute, rest = petals.data.array.slice() as Float32Array;
  let before = 0;
  let hollow = false, burns = true, flash = 0, toe = 0, flex = 0, pace = 0;
  const beam = new Vector3();
  let front = Infinity, back = -Infinity, set = 1;
  for (let i = 2; i < rest.length; i += STEP) { front = Math.min(front, rest[i]); back = Math.max(back, rest[i]); }
  const squeeze = (open: number) => {
    if (pipe.flat || Math.abs(open - set) < 0.002) return;
    set = open;
    for (let i = 0; i < rest.length; i += STEP) {
      const k = 1 + (open - 1) * clamp((rest[i + 2] - front) / (back - front) * 1.5 - 0.5, 0, 1);
      const middle = Math.sign(rest[i]) * apart;
      petals.data.array[i] = middle + (rest[i] - middle) * k; petals.data.array[i + 1] = rest[i + 1] * k;
    }
    petals.data.needsUpdate = true;
  };

  /** Where one leg stands, 1 down and 0 folded, and when: the nose may go first and come last. */
  const down = (gear: number, from: number, length: number) => { const g = clamp((gear - from) / length, 0, 1); return g * g * (3 - 2 * g); };
  const shadow = groundShadow(look.reach);
  const heat = core.material.uniforms.uHeat.value as Color;
  return {
    group, shadow,
    /** How far the wing tips have risen, m */
    flex: () => flex,
    /** Opens the lid of the gun while it fires */
    gun(dt: number, firing: boolean) { port?.update(dt, firing); },
    /** Takes one wing off, 1 the right one and -1 the left one; 0 makes the jet whole */
    shear(side: number) { shorn.value.x = side; tips.forEach((o, i) => { o.visible = side !== (i < 2 ? -1 : 1); });
      // What hung on it is gone with it, and through the break one sees inside.
      for (const o of (group.userData.hung ?? []) as Object3D[]) o.scale.setScalar(side && Math.sign(o.position.x) === side ? 1e-4 : 1);
      const both = side || hollow ? DoubleSide : FrontSide; if (skin.side !== both) { skin.side = both; skin.needsUpdate = true; } },
    /** Ready to lose a wing in the middle of a fight, without the stop that new shaders would cost there */
    brittle() { hollow = true; skin.side = DoubleSide; },
    /** A wing that has come away, turning about its own middle. It is drawn from the jet's own mesh. */
    looseWing() {
      const loose = { value: new Vector3(1, -1, root + BREAK) }, still = () => ({ value: new Vector3() }), paint = skin.clone(), wing = new Group(), all_ = new Group(), middle = (root + tip) / 2;
      shadeSkin(paint, { value: 0 }, { value: new Vector4() }, { rise: still(), right: still(), left: still() }, loose);
      const pieces = [...parts].filter(([name]) => /^(body|tag|flap|ail|slat)/.test(name)).map(([name, p]) => { const m = new Mesh(p.mesh.geometry, paint); m.position.copy(p.home); m.renderOrder = 4.8; m.receiveShadow = true; m.userData.side = /(flap|ail|slat).*R$/.test(name) ? 1 : /(flap|ail|slat).*L$/.test(name) ? -1 : 0; all_.add(m); return m; });
      wing.add(all_); wing.visible = false;
      return {
        group: wing,
        /** Where its middle stands on the whole jet */
        from: (side: number, out: Vector3) => out.set(side * middle, 0, look.wing[2] - look.cg - 1.6),
        show(side: number) {
          loose.value.x = side; paint.color.copy(skin.color); paint.envMap = skin.envMap; paint.envMapIntensity = skin.envMapIntensity;
          this.from(side, all_.position).negate(); for (const m of pieces) m.visible = !m.userData.side || m.userData.side === side; wing.visible = true;
        },
      };
    },
    /** How many bombs still hang under the wings: the right one goes first */
    bombs(left: number) { for (const [side, least] of [['R', 2], ['L', 1]] as const) { const b = parts.get(`bomb${side}`); if (b) b.mesh.visible = left >= least; } },
    update(f: Flight, time: number) {
      const s = f.surfaces, ab = f.afterburner, dt = clamp(time - before, 0, 0.1);
      before = time;
      // The wing carries the jet and bends like a spring: about six swings a second, soon at rest. Standing still it hangs unloaded.
      const bent = look.flex * (f.onGround ? clamp((f.speed / 75) ** 2, 0, 1) * 0.8 : f.load);
      for (let left = dt; left > 1e-5; left -= 1 / 240) { const h = Math.min(left, 1 / 240); pace += ((bent - flex) * 1400 - pace * 15) * h; flex += pace * h; }
      rise.value.set(0, flex, 0).applyQuaternion(group.quaternion);
      // Torn air from the wing roots beats on the twin fins: they swing about 15 times a second and twist about 44 times, worst near 32 degrees
      // to the air (F/A-18, NASA, ntrs.nasa.gov/citations/19970001676). How far is by judgement, and so is that the other two do the same.
      const [from] = f.spec.ride?.buffet ?? [0.2], beats = twoFins && !f.onGround ? 0.045 * clamp((f.alpha - from) / 0.25, 0, 1) * clamp((f.speed / 120) ** 2, 0.2, 1) : 0;
      [right, left].forEach((v, i) => v.value.set(beats * ((0.65 + 0.35 * Math.sin(time * 9.1 + i * 2)) * Math.sin(time * 96 + i * 1.9) + 0.3 * Math.sin(time * 277 + i)), 0, 0).applyQuaternion(group.quaternion));
      tips.forEach((o) => { o.position.y = ly + flex; });
      for (const o of (group.userData.hung ?? []) as Object3D[]) o.position.y = o.userData.y + flex * bentAt(o.position.x, root, tip);
      // Loaded tyres are pressed flat against the ground for about a hand's length.
      const strut = f.strut - (f.onGround ? 0.012 : 0);
      // When the jet dips its nose or leans on its springs, the legs slide in and out so that every wheel stays on the ground.
      const { pitch, bank } = f.attitude(), give = f.onGround ? GIVE(pitch, bank) : { pitch: 0, bank: 0 }, { feet } = f.spec;
      for (const w of wheelsOn) {
        // Off the ground they run down slowly.
        w.pace = f.onGround ? f.speed / w.radius : w.pace * Math.exp(-dt * 0.5);
        w.angle = (w.angle - w.pace * dt) % (Math.PI * 2);
        w.mesh.rotation.x = w.angle;
      }
      low.value = clamp(1 - f.heightAboveGround / 9, 0, 1);
      // Runway, markings and shadows are thin sheets laid over the land and pulled towards the eye. On the ground the jet is
      // drawn after them, or they would cover the feet of the tyres.
      skin.transparent = f.onGround;
      for (const k of ['wellN', 'wellR', 'wellL']) { const w = parts.get(k); if (w) (w.mesh.material as Material).transparent = f.onGround; }
      underneath.visible = f.onGround; 
      if (f.onGround) {
        // The dark spots lie flat on the ground, whatever the jet above them does.
        flat.copy(f.quat).invert(); underneath.position.set(0, drawnHeight(f.pos.x, f.pos.z) + 0.03 - f.pos.y, 0).applyQuaternion(flat);
        underneath.quaternion.copy(flat).multiply(course.setFromAxisAngle(UP, -f.attitude().heading));
      }
      // On the wheels with the flaps out the rudders stand inwards and press the tail down; they straighten while the nose comes up.
      const inward = look.toe && f.onGround && f.flaps > 0.25 ? look.toe * clamp(1 - f.alpha / 0.21, 0, 1) * (1 - f.against) : 0;
      toe += clamp(inward - toe, -dt, dt);
      // Positive angles turn a trailing edge down on both sides.
      const wing = look.finsBrake && !f.onGround ? clamp(1 - f.gear, 0, 1) : 1;
      for (const [side, sign] of [['R', 1], ['L', -1]] as const) {
        // Without a separate air brake the flaps rise and both rudders turn outwards; after touchdown the computer does the same by itself (by judgement).
        const splay = twoFins ? f.against : 0;
        // The F-22 has two on each wing: the outer pair rises and the inner one drops, which brakes without lifting the jet.
        turn(`flap${side}`, Math.min(lowest, s.flap - sign * s.aileron * (ailerons ? 0.7 : 1) + splay * wing * (ailerons ? 0.5 : -0.45)));
        turn(`ail${side}`, Math.min(lowest, s.flap * (look.toe ? 0.6 + 0.4 * f.flaps : 0.6) - sign * s.aileron - splay * wing * 0.6));
        turn(`slat${side}`, -Math.min(f.spec.lead, s.slat + splay * 0.2));
        turn(`stab${side}`, s.elevator - sign * s.aileron * 0.35);
        turn(`brakeU${side}`, -f.airbrake * 0.95);
        turn(`brakeD${side}`, f.airbrake * 0.95);
        if (twoFins) turn(`rudder${side}`, sign * s.rudder + splay * 0.45 - toe);
        // Legs fold after the doors have opened.
        const fold = 1 - (wheels.noseFirst ? down(f.gear, 0.14, 0.42) : down(f.gear, 0.12, 0.8));
        const leg = parts.get(`gear${side}`)!;
        if (wheels.aside) leg.mesh.rotation.z = sign * fold * wheels.main; else leg.mesh.rotation.x = fold * wheels.main;
        leg.mesh.position.copy(leg.home);
        leg.mesh.position.x -= sign * wheels.mainIn * fold;
        leg.mesh.position.y += wheels.mainUp * fold + strut + feet.main * give.pitch + sign * feet.side * give.bank;
        mesh(`gear${side}`).visible = f.gear > 0.1;
        turn(`door${side}`, (clamp(f.gear / 0.14, 0, 1) - 1) * 1.05);
        turn(`doorN${side}`, (clamp(f.gear / 0.14, 0, 1) - 1) * 1.7);
        mesh(`door${side}`).visible = mesh(`doorN${side}`).visible = f.gear > 0.01;
        const well = parts.get(`well${side}`);
        if (well) well.mesh.visible = f.gear > 0.01;
      }
      const nose = parts.get('gearN')!, noseFold = 1 - (wheels.noseFirst ? down(f.gear, 0.55, 0.4) : down(f.gear, 0.12, 0.8));
      turn('gearN', noseFold * wheels.nose);
      nose.mesh.position.copy(nose.home);
      nose.mesh.position.y += wheels.noseUp * noseFold + strut + feet.nose * give.pitch;
      mesh('gearN').visible = f.gear > 0.1 && noseFold < 0.99;
      const brace = parts.get('braceN'), hole = parts.get('wellN');
      // The brace folds flat ahead of the leg, up against the roof of the well.
      if (brace) { turn('braceN', -noseFold * 0.45); brace.mesh.position.y = brace.home.y + noseFold * 0.35 + strut + feet.nose * give.pitch; brace.mesh.visible = noseFold < 0.9; }
      if (hole) hole.mesh.visible = f.gear > 0.01;
      turn('rudder', s.rudder);
      // The nozzle narrows at cruise power and opens wide for the burner.
      // The flame catches with a flash that fills the pipe, then settles and grows with the fuel. How long the flash lasts is by eye.
      if (ab > 0.02 && !burns) flash = 1; burns = ab > 0.02; flash = Math.max(0, flash - dt / 0.32);
      const ready = Math.max(ab, f.primed * 0.45);
      const open = 1 + pipe.swing * (0.09 * Math.max(ready, clamp(1 - f.rpm * 2.2, 0, 1)) - 0.07);
      squeeze(open);
      // A flat nozzle has two flaps that steer the exhaust up and down with the tailplane, up to 20 degrees, and part for the burner.
      const steer = clamp(s.elevator * 0.7, -0.35, 0.35), wide = 0.10 * Math.max(ready, clamp(1 - f.rpm * 2.2, 0, 1)) - 0.03;
      turn('vaneU', steer - wide); turn('vaneD', steer + wide);
      if (pipe.flat) for (const one of fires) one.rotation.x = steer;
      const long = (3.2 + ab * 3.6 + flash * 1.1) * (1 + 0.25 * WEATHER.uNight.value); // in the dark the thin end is seen as well
      fire.uniforms.uTime.value = time % 97; fire.uniforms.uLong.value = long / (pipe.radius * 1.18);
      fire.uniforms.uPower.value = clamp(ab * 1.4 + flash * 0.75, 0, 1.25) * (1 + 0.7 * WEATHER.uNight.value);
      // Its light on the tail: from a point in the flame a little behind the nozzle, trembling with it
      const shine = (ab > 0.02 ? 0.25 + 0.75 * ab : 0) + flash * 0.4;
      beam.set(0, pipe.y, pipe.flame - look.cg + 0.9).applyQuaternion(f.quat).add(f.pos);
      blaze.value.set(beam.x, beam.y, beam.z, shine * (8 + 1.5 * Math.sin(time * 53) * Math.sin(time * 37)));
      for (const one of fires) { one.visible = ab > 0.03; one.scale.z = long; }
      if (hot) { hot.uniforms.uTime.value = time % 97; hot.uniforms.uPower.value = clamp((f.rpm - 0.15) * 1.3, 0, 1); hot.mesh.visible = f.rpm > 0.2; }
      heat.setRGB(0.02 + f.rpm ** 2 * 0.02 + ab * 0.95, 0.004 + f.rpm ** 3 * 0.005 + ab * 0.45, 0.002 + ab * 0.16);
    },
  };
}
