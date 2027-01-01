import { SIGHT } from './nightsight';
import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, PlaneGeometry, Points, ShaderMaterial, Vector3,
} from 'three';
import type { Flight } from '../sim/flight';
import type { Ball, Gun } from '../sim/gun';

const TRACERS = 48, PUFFS = 420;

/** Soft smoke: every point is a round, slightly ragged wisp that swells and thins out. */
export function createSmoke() {
  const at = new Float32Array(PUFFS * 3), look = new Float32Array(PUFFS * 3), g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('look', new BufferAttribute(look, 3));
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { high: { value: 800 } },
    // look: size in metres, how dense, and a number of its own for the ragged edge
    vertexShader: `attribute vec3 look; varying vec3 l; uniform float high;
      void main(){ l = look; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p;
        gl_PointSize = min(look.x * projectionMatrix[1][1] * high / max(-p.z, 0.1), 260.0);
        l.y *= smoothstep(2.0, 9.0, -p.z); }`,
    fragmentShader: `varying vec3 l;
      void main(){ vec2 c = gl_PointCoord * 2.0 - 1.0; float a = atan(c.y, c.x), r = length(c);
        r *= 1.0 + 0.16 * sin(a * 3.0 + l.z * 6.3) + 0.09 * sin(a * 7.0 - l.z * 17.0);
        float m = smoothstep(1.0, 0.1, r); gl_FragColor = vec4(vec3(0.74, 0.75, 0.77), m * m * l.y);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const points = new Points(g, material);
  points.frustumCulled = false; points.renderOrder = 6;
  const all: { at: Vector3; move: Vector3; age: number; life: number; size: number; grow: number; dense: number; own: number }[] = [];
  return {
    points,
    clear() { all.length = 0; },
    puff(from: Vector3, move: Vector3, life: number, size: number, grow: number, dense: number, age = 0) {
      if (all.length >= PUFFS) all.shift();
      all.push({ at: from.clone(), move: move.clone(), age, life, size, grow, dense, own: Math.random() });
    },
    update(dt: number, high: number) {
      material.uniforms.high.value = high;
      for (let i = all.length - 1; i >= 0; i--) if ((all[i].age += dt) > all[i].life) all.splice(i, 1);
      all.forEach((p, i) => {
        // The air stops it within a few metres.
        p.at.addScaledVector(p.move, dt); p.move.multiplyScalar(Math.exp(-dt * 9));
        const k = p.age / p.life;
        p.at.toArray(at, i * 3);
        look[i * 3] = p.size + p.grow * p.age; look[i * 3 + 1] = p.dense * (1 - k) ** 1.4; look[i * 3 + 2] = p.own;
      });
      g.setDrawRange(0, all.length);
      g.getAttribute('position').needsUpdate = true; g.getAttribute('look').needsUpdate = true;
    },
  };
}

/** What can be seen of a jet's gun: every fourth round draws a line of light, the port flickers, thin gas streams back. */
export function createGunfire(smoke: ReturnType<typeof createSmoke>) {
  const group = new Group();
  const streak = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: 'varying vec2 u; varying vec3 c; void main(){ u = uv; c = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    // Bright at the head, pale in the middle and red towards the edges; laid over the ground, since added light is lost on a sunny day
    fragmentShader: `varying vec2 u; varying vec3 c;
      void main(){ float side = 1.0 - abs(u.x * 2.0 - 1.0), body = smoothstep(0.0, 0.85, u.y) * smoothstep(1.0, 0.97, u.y);
        gl_FragColor = vec4(mix(c, vec3(1.0, 0.88, 0.5), smoothstep(0.45, 1.0, side) * u.y), smoothstep(0.0, 0.6, side) * body); ${SIGHT}
        #include <colorspace_fragment>
      }`,
  });
  const tracers = new InstancedMesh(new PlaneGeometry(1, 1), streak, TRACERS);
  tracers.setColorAt(0, new Color());
  tracers.frustumCulled = false; tracers.count = 0; tracers.renderOrder = 8;
  const fire = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, uniforms: { own: { value: 0 } },
    vertexShader: 'varying vec2 u; void main(){ u = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 u; uniform float own;
      void main(){ float a = atan(u.y, u.x), r = length(u);
        float edge = 0.72 + 0.12 * sin(a * 3.0 + own * 40.0) + 0.1 * sin(a * 5.0 - own * 71.0);
        float m = smoothstep(edge, 0.0, r); gl_FragColor = vec4(mix(vec3(1.0, 0.25, 0.03), vec3(1.0, 0.9, 0.6), smoothstep(0.3, 0.8, m)), smoothstep(0.0, 0.5, m)); ${SIGHT}
        #include <colorspace_fragment>
      }`,
  });
  // One piece faces the viewer, two crossed ones lie along the barrel.
  const flash = new Group(), plate = new PlaneGeometry(1, 1), face = new Mesh(plate, fire);
  flash.add(face);
  for (const turn of [0, Math.PI / 2]) {
    const m = new Mesh(new PlaneGeometry(0.7, 2.2).rotateX(-Math.PI / 2).translate(0, 0, -0.7).rotateZ(turn), fire);
    flash.add(m);
  }
  flash.traverse((m) => { m.renderOrder = 8; });
  flash.visible = false;
  group.add(tracers, flash);
  const matrix = new Matrix4(), x = new Vector3(), y = new Vector3(), to = new Vector3(), centre = new Vector3(), port = new Vector3(), move = new Vector3(), colour = new Color();
  let due = 0;
  return {
    group,
    update(dt: number, range: Gun, f: Flight, eye: Vector3, theirs: Ball[] = []) {
      let n = 0;
      range.muzzle(f, port);
      // Seen from the jet, a round leaves along its own speed less the jet's, so the light is drawn that way, and never behind the port.
      const line = (head: Vector3, long: number, thin: number, bright: number) => {
        centre.copy(head).addScaledVector(y, -long / 2);
        x.crossVectors(y, to.copy(eye).sub(centre)).normalize().multiplyScalar(thin);
        to.crossVectors(x, y).normalize();
        tracers.setMatrixAt(n, matrix.makeBasis(x, move.copy(y).multiplyScalar(long), to).setPosition(centre));
        tracers.setColorAt(n++, colour.setRGB(1, 0.28, 0.03).multiplyScalar(bright));
      };
      for (const b of range.balls) {
        if (!b.tracer || b.age <= 0 || n >= TRACERS - 1) continue;
        y.copy(b.move).sub(f.vel);
        // As long as the way it covers while the eye still holds the picture, about a 26th of a second
        const hold = y.length() / 26, gone = move.copy(b.at).sub(port).length();
        if (gone < hold * 1.5) y.copy(move);
        y.normalize();
        line(b.at, Math.min(hold, gone), Math.max(0.035, to.copy(eye).sub(b.at).length() * 0.006), 1);
      }
      // Rounds of others come from anywhere, so they are only as long as their own flight.
      for (const b of theirs) {
        if (n >= TRACERS - 1) break;
        y.copy(b.move).sub(f.vel); const hold = y.length() / 26; y.normalize();
        line(b.at, Math.min(hold, b.age * 900 + 1), Math.max(0.05, to.copy(eye).sub(b.at).length() * 0.005), 1);
      }
      // Between two tracers the other rounds still leave a short glow at the port.
      if (range.firing) {
        const long = 5 + Math.random() * 9;
        y.set(0, 0, -1).applyQuaternion(f.quat);
        line(centre.clone().copy(port).addScaledVector(y, long), long, Math.max(0.03, to.copy(eye).sub(port).length() * 0.004), 0.95);
      }
      tracers.count = n;
      tracers.instanceMatrix.needsUpdate = true; tracers.instanceColor!.needsUpdate = true;

      flash.visible = range.firing;
      if (!range.firing) return;
      flash.position.copy(port); flash.quaternion.copy(f.quat);
      flash.scale.setScalar(0.45 + Math.random() * 0.55);
      fire.uniforms.own.value = Math.random();
      face.quaternion.copy(f.quat).invert(); face.up.set(0, 1, 0);
      face.lookAt(eye);
      for (due += dt * 190; due >= 1; due--) {
        const late = Math.random() * dt;
        // Out ahead of the port, then caught by the wind and laid back over the wing
        move.set((Math.random() - 0.7) * 6, 2 + Math.random() * 4, -40).applyQuaternion(f.quat).add(f.vel);
        smoke.puff(to.copy(port).addScaledVector(f.vel, -late), move, 0.5 + Math.random() * 0.7, 0.45, 5, 0.55);
      }
    },
  };
}
