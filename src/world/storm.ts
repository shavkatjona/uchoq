import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { LID, WEATHER } from './air';
import { groundHeight } from '../sim/terrain-height';

const PARTS = 260;
/** How bright the sky is so many seconds after a stroke: two soft swells, never a hard strobe */
export const swell = (t: number) => t < 0 ? 0 : Math.exp(-(((t - 0.05) / 0.045) ** 2)) * 0.7 + Math.exp(-(((t - 0.24) / 0.09) ** 2)) * 0.45;

/** Lightning far off in the rain: now and then a forked line, or only a glow inside the cloud. Thunder follows as late as it is far. */
export function createStorm(thunder: (far: number) => void) {
  const g = new BufferGeometry(), at = new BufferAttribute(new Float32Array(PARTS * 18), 3), side = new Vector3(), a = new Vector3(), b = new Vector3(), foot = new Vector3();
  g.setAttribute('position', at);
  const m = new MeshBasicMaterial({ color: 0xcfd8ff, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false }), mesh = new Mesh(g, m);
  mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false;
  let wait = 6, since = 9, seen = false, n = 0;
  const strip = (p: Vector3, q: Vector3, wide: number) => {
    if (n >= PARTS) return;
    const s = side, k = n++ * 6, put = (i: number, v: Vector3, w: number) => at.setXYZ(k + i, v.x + s.x * w, v.y, v.z + s.z * w);
    put(0, p, -wide); put(1, p, wide); put(2, q, -wide); put(3, q, -wide); put(4, p, wide); put(5, q, wide);
  };
  function fork(from: Vector3, low: number, wide: number, depth: number) {
    const p = from.clone(), q = new Vector3(); let drift = (Math.random() - 0.5) * 0.8;
    while (p.y > low && n < PARTS) {
      const step = 70 + Math.random() * 110; drift += (Math.random() - 0.5) * 0.7; drift *= 0.85;
      q.copy(p).addScaledVector(side, (drift + (Math.random() - 0.5) * 0.9) * step); q.y -= step;
      strip(p, q, wide);
      if (depth < 2 && Math.random() < 0.17) fork(q, q.y - 300 - Math.random() * 600, wide * 0.45, depth + 1);
      p.copy(q);
    }
  }
  function strike(eye: Vector3) {
    const way = Math.random() * Math.PI * 2, far = 4500 + Math.random() * 8000;
    foot.set(eye.x + Math.sin(way) * far, 0, eye.z - Math.cos(way) * far); foot.y = groundHeight(foot.x, foot.z);
    side.set(Math.cos(way), 0, Math.sin(way));
    since = 0; seen = Math.random() < 0.65; thunder(far);
    if (!seen) return;
    n = 0; fork(a.set(foot.x, 2300, foot.z), foot.y, far * 0.0011, 0); g.setDrawRange(0, n * 6); at.needsUpdate = true; b.copy(foot);
  }
  return {
    mesh,
    strike,
    update(dt: number, eye: Vector3, on: boolean) {
      since += dt;
      if (on && (wait -= dt) < 0) { wait = 9 + Math.random() * 17; strike(eye); }
      if (!on) { since = 9; wait = Math.max(wait, 5); }
      const k = since < 0.8 ? swell(since) : 0;
      WEATHER.uFlash.value = k * 0.75; m.opacity = Math.min(1, k * 1.5); mesh.visible = seen && k > 0.02 && eye.y < LID + 150;
    },
  };
}
