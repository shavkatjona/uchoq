import {
  AdditiveBlending, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DoubleSide, Group, InterleavedBuffer,
  InterleavedBufferAttribute, BufferAttribute, Mesh, MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, PlaneGeometry,
  CanvasTexture, Scene, ShaderMaterial, Sprite, SpriteMaterial, Vector2, Vector3, WebGLRenderTarget, type Material, type Object3D, type WebGLRenderer,
} from 'three';
import type { JetFiles } from '../assets';
import type { LookSpec } from '../planes';
import { clamp, type Flight } from '../sim/flight';
import { SUN_DIR } from '../world/air';

interface Part { name: string; v: [number, number]; i: [number, number]; pivot: [number, number, number]; axis: [number, number, number] }

/** Reads the mesh written by tools/jetkit.py: 16 bytes a point, one buffer for all parts. */
function read(file: ArrayBuffer) {
  const size = new DataView(file).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size))) as { scale: number; vertices: number; indices: number; parts: Part[] };
  const start = 4 + size, faces = start + head.vertices * 16;
  return head.parts.map((p) => {
    const raw = file.slice(start + p.v[0] * 16, start + (p.v[0] + p.v[1]) * 16);
    const s16 = new Int16Array(raw), s8 = new Int8Array(raw), u16 = new Uint16Array(raw);
    // Plain floats: scaled integers would need a scaled mesh, which breaks nested parts.
    const data = new Float32Array(p.v[1] * 8);
    for (let k = 0; k < p.v[1]; k++) {
      for (let c = 0; c < 3; c++) {
        data[k * 8 + c] = s16[k * 8 + c] / 32767 * head.scale;
        data[k * 8 + 3 + c] = s8[k * 16 + 8 + c] / 127;
      }
      data[k * 8 + 6] = u16[k * 8 + 6] / 65535; data[k * 8 + 7] = u16[k * 8 + 7] / 65535;
    }
    const g = new BufferGeometry(), b = new InterleavedBuffer(data, 8);
    g.setAttribute('position', new InterleavedBufferAttribute(b, 3, 0));
    g.setAttribute('normal', new InterleavedBufferAttribute(b, 3, 3));
    g.setAttribute('uv', new InterleavedBufferAttribute(b, 2, 6));
    g.setIndex(new BufferAttribute(new Uint16Array(file.slice(faces + p.i[0] * 2, faces + (p.i[0] + p.i[1]) * 2)), 1));
    return { ...p, geometry: g };
  });
}

const FLAME_VERTEX = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

/** Afterburner: a hot blue core with shock diamonds inside a wide orange plume. */
function plume() {
  const uniforms = { uTime: { value: 0 }, uPower: { value: 0 } };
  const layer = (r0: number, r1: number, length: number, kind: number) => new Mesh(
    new CylinderGeometry(r1, r0, length, 24, 12, true).rotateX(Math.PI / 2).translate(0, 0, length / 2),
    new ShaderMaterial({
      uniforms: { ...uniforms, uKind: { value: kind } }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
      vertexShader: `varying float vS; varying vec3 vN, vV; void main(){ vS = 1.0 - uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); vV = -p.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform float uTime, uPower, uKind; varying float vS; varying vec3 vN, vV;
        void main(){
          float s = 1.0 - vS, face = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
          float flick = 0.9 + 0.1 * sin(uTime * 61.0 + s * 9.0) * sin(uTime * 37.0);
          float diamond = pow(0.5 + 0.5 * cos(s * 34.0 - 0.6), 5.0) * exp(-s * 2.6);
          vec3 c = uKind < 0.5 ? vec3(1.0, 0.36, 0.10) * pow(1.0 - s, 2.2) * 0.75
            : mix(vec3(0.42, 0.50, 1.0), vec3(1.0, 0.72, 0.42), s) * pow(1.0 - s, 1.5) * 0.7 + vec3(1.0, 0.82, 0.62) * diamond * 1.5;
          gl_FragColor = vec4(c * face * flick * uPower, 1.0);
        }`,
    }));
  // Seen from straight behind, a cone has no thickness. Soft discs along the middle give the plume its glow from there.
  const disc = new CircleGeometry(1, 24), glows = [0.2, 0.6, 1, 1.4, 1.9, 2.4, 2.9, 3.4, 4].map((z, i) => {
    const m = new Mesh(disc, new ShaderMaterial({
      uniforms: { ...uniforms, uAt: { value: i / 8 } }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, vertexShader: `varying vec2 vUv; varying float vEnd;
        void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); vEnd = abs(dot(normalize(normalMatrix * vec3(0.0, 0.0, 1.0)), normalize(p.xyz))); gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform float uTime, uPower, uAt; varying vec2 vUv; varying float vEnd;
        void main(){
          float r = length(vUv - 0.5) * 2.0, soft = pow(max(0.0, 1.0 - r), 1.5);
          vec3 c = mix(vec3(1.0, 0.80, 0.62), vec3(1.0, 0.38, 0.12), min(1.0, uAt + r * 0.7));
          gl_FragColor = vec4(c * soft * smoothstep(0.7, 0.98, vEnd) * (0.40 - 0.26 * uAt) * (0.92 + 0.08 * sin(uTime * 53.0 + uAt * 9.0)) * uPower, 1.0);
        }`,
    }));
    m.position.z = z; m.scale.setScalar(0.52 - 0.025 * i);
    return m;
  });
  const group = new Group();
  group.add(...glows, layer(0.45, 0.16, 6.4, 0), layer(0.36, 0.07, 4.6, 1));
  return { group, uniforms };
}

/**
 * The jet's true outline seen from the sun, drawn small once a frame and laid on the ground.
 * The higher the jet, the softer the edge, as with a real sun half a degree wide.
 */
function groundShadow() {
  const size = 256, reach = 9;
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
  quad.renderOrder = 6; quad.frustumCulled = false; quad.matrixAutoUpdate = false;
  const right = new Vector3(), up = new Vector3(), c = new Vector3();
  return {
    quad,
    render(renderer: WebGLRenderer, jet: Object3D, home: Object3D, height: number, groundAt: (x: number, z: number) => number) {
      quad.visible = height < 700;
      if (!quad.visible) return;
      const was = jet.visible, mist = jet.getObjectByName('mist');
      if (mist) mist.visible = false;
      jet.visible = true;
      camera.position.copy(jet.position).addScaledVector(SUN_DIR, 30);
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
      if (mist) mist.visible = true;
      // Slide the picture's edges down the sun's rays to the ground plane.
      const y = groundAt(jet.position.x - SUN_DIR.x / SUN_DIR.y * height, jet.position.z - SUN_DIR.z / SUN_DIR.y * height) + 0.06;
      const drop = (p: Vector3) => p.addScaledVector(SUN_DIR, -(p.y - y) / SUN_DIR.y);
      camera.matrixWorld.extractBasis(right, up, c);
      const o = drop(c.copy(jet.position)).clone();
      const a = drop(c.copy(jet.position).addScaledVector(right, reach * 2)).sub(o).clone();
      const b = drop(c.copy(jet.position).addScaledVector(up, reach * 2)).sub(o).clone();
      quad.matrix.makeBasis(a, b, c.set(0, 1, 0)).setPosition(o);
      quad.matrixWorldNeedsUpdate = true;
      material.uniforms.uSoft.value = clamp(0.0025 + height * 0.0093 / (reach * 2) / SUN_DIR.y * 0.5, 0, 0.12);
      material.uniforms.uDark.value = 0.62 * clamp(1.15 - height / 600, 0, 1);
    },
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

export function createJet(assets: JetFiles, look: LookSpec) {
  const group = new Group();
  const skin = new MeshStandardMaterial({
    map: assets.color, normalMap: assets.normal, normalScale: new Vector2(0.8, 0.8),
    roughnessMap: assets.orm, metalnessMap: assets.orm, aoMap: assets.orm, roughness: 1, metalness: 1, aoMapIntensity: 1,
  });
  const glass = new MeshStandardMaterial({ ...look.glass, roughness: 0.04, transparent: true, depthWrite: false });
  const parts = new Map<string, { mesh: Mesh; axis: Vector3; home: Vector3 }>();
  for (const p of read(assets.mesh)) {
    const mesh = new Mesh(p.geometry, (p.name === 'glass' ? glass : skin) as Material);
    mesh.position.fromArray(p.pivot);
    mesh.castShadow = p.name !== 'glass';
    mesh.receiveShadow = p.name !== 'glass';
    if (p.name === 'glass') mesh.renderOrder = 4;
    parts.set(p.name, { mesh, axis: new Vector3().fromArray(p.axis), home: mesh.position.clone() });
    group.add(mesh);
  }
  // A part that one jet has and another lacks is simply not there.
  const turn = (name: string, angle: number) => { const p = parts.get(name); p?.mesh.quaternion.setFromAxisAngle(p.axis, angle); };
  const pipe = look.nozzle, wheels = look.gear, twoFins = parts.has('rudderR');
  const mesh = (name: string) => parts.get(name)!.mesh;

  // Turbine face deep in the pipe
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
  core.position.set(0, pipe.y, pipe.core - look.cg);
  const fire = plume();
  fire.group.position.set(0, pipe.y, pipe.flame - look.cg);
  group.add(core, fire.group);

  // Navigation lights: red on the left, green on the right, white on the tail
  const halo = haloTexture();
  const lamp = (color: number, x: number, y: number, z: number) => {
    const m = new Mesh(new CircleGeometry(0.05, 8), new MeshBasicMaterial({ color, side: DoubleSide }));
    m.position.set(x, y, z - look.cg);
    const glow = new Sprite(new SpriteMaterial({ map: halo, color, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0.8 }));
    glow.position.copy(m.position); glow.scale.setScalar(0.45);
    group.add(m, glow);
  };
  const [lx, ly, lz] = look.lamps.red;
  lamp(0xff2a1c, -lx, ly, lz); lamp(0x2aff7a, lx, ly, lz);
  for (const p of look.lamps.white) lamp(0xfff4dd, ...p);

  // The nozzle's petals hinge at the root: the further back a point lies, the more it moves in or out.
  const petals = mesh('nozzle').geometry.getAttribute('position') as InterleavedBufferAttribute, rest = petals.data.array.slice() as Float32Array;
  let front = Infinity, back = -Infinity, set = 1;
  for (let i = 2; i < rest.length; i += 8) { front = Math.min(front, rest[i]); back = Math.max(back, rest[i]); }
  const squeeze = (open: number) => {
    if (Math.abs(open - set) < 0.002) return;
    set = open;
    for (let i = 0; i < rest.length; i += 8) {
      const k = 1 + (open - 1) * clamp((rest[i + 2] - front) / (back - front) * 1.5 - 0.5, 0, 1);
      petals.data.array[i] = rest[i] * k; petals.data.array[i + 1] = rest[i + 1] * k;
    }
    petals.data.needsUpdate = true;
  };

  /** Where one leg stands, 1 down and 0 folded, and when: the nose may go first and come last. */
  const down = (gear: number, from: number, length: number) => { const g = clamp((gear - from) / length, 0, 1); return g * g * (3 - 2 * g); };
  const shadow = groundShadow();
  const heat = core.material.uniforms.uHeat.value as Color;
  return {
    group, shadow,
    update(f: Flight, time: number) {
      const s = f.surfaces, ab = f.afterburner;
      // Positive angles turn a trailing edge down on both sides.
      for (const [side, sign] of [['R', 1], ['L', -1]] as const) {
        // Without a separate air brake the flaps rise and both rudders turn outwards.
        const splay = twoFins ? f.airbrake : 0;
        turn(`flap${side}`, s.flap - sign * s.aileron - splay * 0.45);
        turn(`slat${side}`, -Math.min(0.42, s.slat + splay * 0.2));
        turn(`stab${side}`, s.elevator - sign * s.aileron * 0.35);
        turn(`brakeU${side}`, -f.airbrake * 0.95);
        turn(`brakeD${side}`, f.airbrake * 0.95);
        if (twoFins) turn(`rudder${side}`, sign * s.rudder + splay * 0.45);
        // Legs fold after the doors have opened.
        const fold = 1 - (wheels.noseFirst ? down(f.gear, 0.14, 0.42) : down(f.gear, 0.12, 0.8));
        const leg = parts.get(`gear${side}`)!;
        leg.mesh.rotation.x = fold * wheels.main;
        leg.mesh.position.copy(leg.home);
        leg.mesh.position.x -= sign * wheels.mainIn * fold;
        leg.mesh.position.y += wheels.mainUp * fold + f.strut;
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
      nose.mesh.position.y += wheels.noseUp * noseFold + f.strut;
      mesh('gearN').visible = f.gear > 0.1 && noseFold < 0.99;
      const brace = parts.get('braceN'), hole = parts.get('wellN');
      // The brace folds flat ahead of the leg, up against the roof of the well.
      if (brace) { turn('braceN', -noseFold * 0.45); brace.mesh.position.y = brace.home.y + noseFold * 0.35 + f.strut; brace.mesh.visible = noseFold < 0.9; }
      if (hole) hole.mesh.visible = f.gear > 0.01;
      turn('rudder', s.rudder);
      // The nozzle narrows at cruise power and opens wide for the burner.
      const open = 1 + pipe.swing * (0.09 * Math.max(ab, clamp(1 - f.rpm * 2.2, 0, 1)) - 0.07);
      squeeze(open);
      fire.group.visible = ab > 0.03;
      fire.uniforms.uTime.value = time;
      fire.uniforms.uPower.value = clamp(ab * 1.3, 0, 1.2);
      fire.group.scale.set(0.95, 0.95, 0.45 + ab * 0.6);
      heat.setRGB(0.02 + f.rpm ** 2 * 0.02 + ab * 0.95, 0.004 + f.rpm ** 3 * 0.005 + ab * 0.45, 0.002 + ab * 0.16);
    },
  };
}
