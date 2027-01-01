import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Points, Quaternion, ShaderMaterial, TorusGeometry, Vector3, Vector4, type MeshStandardMaterial, type Texture } from 'three';
import type { JetFiles } from '../assets';
import { createJet } from '../jet/model';
import type { Plane } from '../planes';
import { Flight } from '../sim/flight';
import { RACE, type Race } from '../sim/race';
import { withAir } from './air';

const NEXT = new Color('#ff8a1f').multiplyScalar(1.7), LATER = new Color('#fff3da').multiplyScalar(0.8), GOOD = new Color('#43e07a'), BAD = new Color('#d8371f');

/** The course between the rings, for the next ring often hides behind rock: lamps every so many metres, how many, and how far under the way they hang */
const LAMPS = { every: 90, count: 15, under: 9 };

/** The rings of the race, the lamps that lead from one to the next, and the best flight as a jet of glass */
export function createRaceScene() {
  const group = new Group(); group.visible = false;
  const rings = new InstancedMesh(new TorusGeometry(RACE.radius, 1.1, 8, 48), withAir(new MeshBasicMaterial({ color: 0xffffff })), RACE.rings);
  rings.frustumCulled = false; group.add(rings);
  // Each is a light and not a thing: a bright heart in an orange glow. A light far off shrinks less than a solid thing would, as runway lamps do:
  // never under a few dots, never so large that they run together into a bar.
  const lampAt = new Float32Array(LAMPS.count * 3), lampOn = new Float32Array(LAMPS.count), strand = new BufferGeometry();
  strand.setAttribute('position', new BufferAttribute(lampAt, 3)); strand.setAttribute('on', new BufferAttribute(lampOn, 1));
  const lamps = new Points(strand, new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { high: { value: 800 } },
    vertexShader: `attribute float on; uniform float high; varying float l;
      void main(){ l = on; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p;
        gl_PointSize = clamp(10.0 * projectionMatrix[1][1] * high / max(-p.z, 1.0), high * 0.03, high * 0.07); }`,
    fragmentShader: `varying float l;
      void main(){ float r = length(gl_PointCoord * 2.0 - 1.0), heart = smoothstep(0.62, 0.38, r), glow = pow(max(0.0, 1.0 - r), 1.5);
        gl_FragColor = vec4(mix(vec3(1.0, 0.33, 0.02), vec3(1.0, 0.66, 0.16), heart), max(heart, min(1.0, glow * 1.5)) * l); // over snow a light that is only added would not show
        #include <colorspace_fragment>
      }`,
  }));
  const port = new Vector4(); lamps.onBeforeRender = (q) => { lamps.material.uniforms.high.value = q.getCurrentViewport(port).w / 2; };
  lamps.frustumCulled = false; lamps.renderOrder = 5; group.add(lamps);
  const m = new Matrix4(), q = new Quaternion(), one = new Vector3(), front = new Vector3(0, 0, 1), at = new Vector3(), was = new Vector3();
  let pace = 230;
  let ghost: ReturnType<typeof createJet> | null = null;
  const pose = new Flight(); pose.startInAir(1000, 230, 0.9); pose.gear = 0; pose.rpm = 0.9;
  return {
    group,
    fit(files: JetFiles, plane: Plane, sky: Texture) {
      if (ghost) return;
      ghost = createJet(files, plane.look); pose.spec = plane.flight;
      ghost.group.traverse((o) => {
        const s = (o as Mesh).material as MeshStandardMaterial | undefined; o.castShadow = false;
        if (s?.isMeshStandardMaterial) { s.envMap = sky; s.transparent = true; s.opacity = 0.34; s.depthWrite = false; s.color.set('#7fc4ff'); s.emissive.set('#2c6fae'); s.emissiveIntensity = 0.6; s.side = DoubleSide; }
      });
      group.add(ghost.group);
    },
    update(dt: number, r: Race, eye: Vector3, clock: number) {
      r.rings.forEach((g, i) => {
        const next = i === r.next && r.phase !== 'done';
        // The next one beats slowly; those that lie behind shrink away.
        one.setScalar((next ? 1 + 0.03 * Math.sin(clock * 5) : 1) * g.wide / RACE.radius);
        rings.setMatrixAt(i, m.compose(g.at, q.setFromUnitVectors(front, g.way), one));
        rings.setColorAt(i, g.state === 1 ? GOOD : g.state === 2 ? BAD : next ? NEXT : LATER);
      });
      rings.instanceMatrix.needsUpdate = true; if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
      // They stand still in the air; the jet only comes past them, and those far ahead stay a few dots large, or a phone would not show them.
      const first = Math.ceil((eye.z + 60) / LAMPS.every), end = r.rings[RACE.rings - 1].at.z;
      for (let i = 0; i < LAMPS.count; i++) {
        const z = (first + i) * LAMPS.every; r.line(z, at); at.y -= LAMPS.under;
        const far = at.distanceTo(eye), near = Math.min(1, Math.max(0, (far - 50) / 90)), off = Math.min(1, (LAMPS.count - i) / 5);
        at.toArray(lampAt, i * 3); lampOn[i] = r.phase === 'done' || z > end ? 0 : near * off;
      }
      strand.getAttribute('position').needsUpdate = strand.getAttribute('on').needsUpdate = true;
      if (!ghost) return;
      // Too near, it would fill the view.
      ghost.group.visible = r.ghost.on && r.ghost.pos.distanceTo(eye) > 22;
      if (!ghost.group.visible) return;
      ghost.group.position.copy(r.ghost.pos); ghost.group.quaternion.copy(r.ghost.quat);
      // It works its tail and ailerons and bends its wings as the jet did that flew this.
      if (dt > 0) { const v = was.distanceTo(r.ghost.pos) / dt; if (v < 600) pace += (v - pace) * Math.min(1, dt * 3); was.copy(r.ghost.pos); }
      pose.mime(r.ghost.quat, null, 0, pace, dt); pose.labour(pace, dt); ghost.update(pose, clock);
    },
  };
}
