import * as THREE from 'three';
import { canvas, glb, raw } from '../util';
import { HANGAR } from './field';
import { misty } from './sky';

/** What stands in the hangar: cabinets, benches, carts, extinguishers, a tug, and the signs on the walls. Shapes come from tools/shop.py; its frame is the hangar's own (+z = back). */
export class Shop {
  group = new THREE.Group(); private mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: 1 });
  async load() {
    const [g, b0] = await Promise.all([glb('land/shop.glb'), raw('land/shop.bin')]); g.updateMatrixWorld(true); const m = this.mat;
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 1. - vColor.a; roughnessFactor = mix(.58, .30, metalnessFactor) - .1 * step(.3, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)));'); }; misty(m);
    const list: THREE.Mesh[] = []; g.traverse((o) => { if ((o as THREE.Mesh).isMesh) list.push(o as THREE.Mesh); });
    for (const o of list) {
      if (/^bay/.test(o.name) || /^bay/.test(o.parent?.name ?? '')) { const q = new THREE.InstancedMesh(o.geometry, m, 3), t = new THREE.Matrix4(); HANGAR.bays.forEach((b, i) => { q.setMatrixAt(i, t.makeTranslation(b, 0, 0).multiply(o.matrixWorld)); this.stand(o.geometry, t); }); this.add(q); q.castShadow = false; this.full = q; const far = new THREE.BufferGeometry(); for (const k in o.geometry.attributes) far.setAttribute(k, o.geometry.attributes[k]); const n = new DataView(b0).getUint32(0, true); far.setIndex(new THREE.BufferAttribute(new Uint16Array(b0, 4 + n), 1)); far.boundingSphere = o.geometry.boundingSphere; this.coarse = new THREE.InstancedMesh(far, m, 3); this.at = o.matrixWorld.clone(); this.add(this.coarse); this.coarse.castShadow = false; } else { const q = new THREE.Mesh(o.geometry, m); q.applyMatrix4(o.matrixWorld); this.add(q); this.stand(o.geometry, o.matrixWorld); }
    }
    this.signs(); return this;
  }
  /** Squares of a quarter metre that are taken by something lower than a head. */
  private taken = new Set<number>();
  /** `a`: to the east of the hangar's middle, `along`: to its back. */
  blocked = (a: number, along: number) => { for (const [i, k] of [[0, 0], [.3, 0], [-.3, 0], [0, .3], [0, -.3]]) if (this.taken.has(this.cell(-a + i, along + k))) return true; return false; };
  private cell(x: number, z: number) { return Math.floor(x * 4) * 1000 + Math.floor(z * 4); }
  private stand(g: THREE.BufferGeometry, m: THREE.Matrix4) { const p = g.attributes.position, x = g.index, v = new THREE.Vector3(), b = new THREE.Box3(), n = x ? x.count : p.count; for (let i = 0; i < n; i += 3) { b.makeEmpty(); for (let k = 0; k < 3; k++) b.expandByPoint(v.fromBufferAttribute(p, x ? x.getX(i + k) : i + k).applyMatrix4(m)); if (b.min.y > 1.7 || b.max.y < .06) continue; for (let u = b.min.x; u <= b.max.x + .24; u += .25) for (let w = b.min.z; w <= b.max.z + .24; w += .25) this.taken.add(this.cell(Math.min(u, b.max.x), Math.min(w, b.max.z))); } }
  private add(q: THREE.Mesh) { q.castShadow = q.receiveShadow = true; this.group.add(q); }
  private full!: THREE.InstancedMesh; private coarse!: THREE.InstancedMesh; private at!: THREE.Matrix4; private told = '';
  /** Bays close to the eye in full, the others with few triangles, none from far away. `a`, `along` as in `blocked`. */
  near(a: number, along: number) {
    const s = HANGAR.bays.map((b) => { const d = Math.hypot(a + b, along); return d > 600 ? 0 : Math.abs(a + b) < 18 && Math.abs(along) < 30 ? 2 : 1; }), k = s.join(''); if (k === this.told) return; this.told = k; const t = new THREE.Matrix4();
    for (const [q, w] of [[this.full, 2], [this.coarse, 1]] as const) { let n = 0; HANGAR.bays.forEach((b, i) => { if (s[i] === w) q.setMatrixAt(n++, t.makeTranslation(b, 0, 0).multiply(this.at)); }); q.count = n; q.visible = n > 0; q.instanceMatrix.needsUpdate = true; q.computeBoundingSphere(); }
  }
  private signs() {
    const sign = (w: number, h: number, x: number, y: number, z: number, turn: number, draw: (d: CanvasRenderingContext2D, W: number, H: number) => void) => { const W = 512, H = Math.round(512 * h / w), [c, d] = canvas(W, H); draw(d, W, H); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), misty(new THREE.MeshStandardMaterial({ map: t, roughness: .55, transparent: true, alphaTest: .02 }))); q.position.set(x, y, z); q.rotation.y = turn; q.receiveShadow = true; this.group.add(q); };
    const words = (d: CanvasRenderingContext2D, W: number, y: number, t: string, px: number, c: string, f = '"Saira Condensed"') => { d.fillStyle = c; d.textAlign = 'center'; d.textBaseline = 'middle'; d.font = `700 ${px}px ${f}, Arial`; const k = Math.min(1, W * .88 / d.measureText(t).width); d.font = `700 ${px * k}px ${f}, Arial`; d.fillText(t, W / 2, y); };
    const ban = (d: CanvasRenderingContext2D, W: number, H: number) => { d.fillStyle = '#f2f1ec'; d.fillRect(0, 0, W, H); d.strokeStyle = '#b51a12'; d.lineWidth = 14; d.strokeRect(7, 7, W - 14, H - 14); d.lineWidth = 22; d.beginPath(); d.arc(W / 2, H * .38, H * .24, 0, 7); d.moveTo(W / 2 - H * .17, H * .38 - H * .17); d.lineTo(W / 2 + H * .17, H * .38 + H * .17); d.stroke(); d.fillStyle = '#1b1b1b'; d.fillRect(W / 2 - H * .14, H * .36, H * .22, H * .045); d.fillStyle = '#c8641a'; d.fillRect(W / 2 + H * .08, H * .36, H * .04, H * .045); words(d, W, H * .78, 'CHEKILMASIN', 74, '#1b1b1b'); };
    HANGAR.bays.forEach((b, i) => {
      for (const s of [-1, 1]) { const wall = b + s * (Math.abs(b + s * 13) > 30 ? 12.97 : 12.78), turn = -s * Math.PI / 2;
        if (s < 0) { sign(.62, .62, wall, 2.05, 7.2, turn, ban); sign(1.1, .3, wall, 2.34, 1.2, turn, (d, W, H) => { d.fillStyle = '#1d4f9c'; d.fillRect(0, 0, W, H); words(d, W, H * .5, 'ASBOBNI SANA', 84, '#fff'); }); }
        else { sign(.46, .57, wall, 2.05, 4.55, turn, (d, W, H) => { d.fillStyle = '#b51a12'; d.fillRect(0, 0, W, H); words(d, W, H * .28, 'O‘T', 190, '#fff'); words(d, W, H * .68, 'O‘CHIRGICH', 110, '#fff'); }); sign(1.7, .5, wall, 2.25, -3.4, turn, (d, W, H) => { d.fillStyle = '#e2b013'; d.fillRect(0, 0, W, H); d.fillStyle = '#161616'; for (let k = -1; k < 14; k++) { d.beginPath(); d.moveTo(k * 46, H); d.lineTo(k * 46 + 23, H); d.lineTo(k * 46 + 43, H - 22); d.lineTo(k * 46 + 20, H - 22); d.fill(); d.beginPath(); d.moveTo(k * 46, 22); d.lineTo(k * 46 + 23, 22); d.lineTo(k * 46 + 43, 0); d.lineTo(k * 46 + 20, 0); d.fill(); } words(d, W, H * .5, 'PARRAKDAN UZOQ TUR', 84, '#161616'); }); } }
      for (const e of [-1, 1]) sign(1.5, 1.5, b, 7.75, e * 16.32, e > 0 ? 0 : Math.PI, (d, W, H) => { words(d, W, H * .54, String(e > 0 ? 3 - i : 3 - i), 470, '#26343b', '"Saira Stencil One"'); });
    });
  }
  look(env: THREE.Texture, k: number) { this.group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial) { m.envMap = env; m.envMapIntensity = k; m.needsUpdate = true; } }); }
}
