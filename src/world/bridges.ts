import { BoxGeometry, BufferAttribute, ExtrudeGeometry, Group, Matrix4, Mesh, MeshLambertMaterial, Path, Quaternion, Shape, Vector2, Vector3, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WINTER } from '../assets';
import { BRIDGES, CROSSINGS, STEEL, STONE, floor, middle } from '../sim/gorge';
import { groundHeight } from '../sim/terrain-height';
import { withAir } from './air';

/**
 * Old concrete from a photograph, laid on from whichever side a face looks to, so no shape needs its own unwrapping.
 * Rain has drawn dark lines down it, and snow lies on everything that faces up. `shade` is how much sky a point sees.
 */
export function concreteSkin(dark = 1) {
  return withAir(new MeshLambertMaterial({ color: 0xffffff }), (s) => {
    s.uniforms.skin = { value: WINTER.concrete }; s.uniforms.dark = { value: dark };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float shade; varying float vShade; varying vec3 vP, vN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vN = normal; vShade = shade;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D skin; uniform float dark; varying float vShade; varying vec3 vP, vN;')
      .replace('#include <map_fragment>', `
        vec3 an = abs(normalize(vN)); vec2 q = an.y > 0.6 ? vP.xz : an.x > an.z ? vP.zy : vP.xy; q.y = -q.y;
        vec3 fine = mix(texture2D(skin, q / 15.0).rgb, texture2D(skin, q / 23.0 + 0.43).rgb, 0.45); fine = mix(vec3(dot(fine, vec3(0.3, 0.6, 0.1))), fine, 0.28); float broad = dot(texture2D(skin, q.yx / 73.0 + 0.31).rgb, vec3(0.333)) / 0.42;
        float wet = dot(texture2D(skin, vec2(q.x / 31.0, q.y / 420.0)).rgb, vec3(0.333)) / 0.42;
        vec3 old = fine * mix(1.0, clamp(broad, 0.5, 1.4), 0.55) * mix(1.0, clamp(wet * wet, 0.35, 1.25), an.y > 0.6 ? 0.0 : 0.6) * vec3(0.78, 0.82, 0.86) * dark;
        float lies = smoothstep(0.62, 0.86, vN.y + 0.25 * (broad - 1.0));
        diffuseColor.rgb = mix(old * vShade, vec3(0.80, 0.85, 0.92), lies);`);
  });
}

/** Gives a shape its shade: faces that look down, and the insides of openings, are darker. */
export function shaded(g: BufferGeometry, tone: (n: Vector3, p: Vector3) => number) {
  const n = g.getAttribute('normal'), p = g.getAttribute('position'), a = new Float32Array(p.count), u = new Vector3(), v = new Vector3();
  for (let i = 0; i < p.count; i++) a[i] = tone(u.fromBufferAttribute(n, i), v.fromBufferAttribute(p, i));
  g.setAttribute('shade', new BufferAttribute(a, 1));
  return g;
}

/** Collects simple pieces and joins them into one shape. */
class Pieces {
  private readonly all: BufferGeometry[] = [];
  add(g: BufferGeometry) { const f = g.index ? g.toNonIndexed() : g; f.deleteAttribute('uv'); this.all.push(f); }
  box(x: number, y: number, z: number, w: number, h: number, d: number) { this.add(new BoxGeometry(w, h, d).translate(x, y, z)); }
  /** A straight bar between two points */
  bar(a: Vector3, b: Vector3, thick: number, wide = thick) {
    const way = b.clone().sub(a), long = way.length();
    this.add(new BoxGeometry(wide, long, thick).applyMatrix4(new Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), way.normalize()), new Vector3(1, 1, 1))));
  }
  join() { return mergeGeometries(this.all); }
}

/** An opening with a round top, as a hole in the wall of the viaduct */
function opening(at: number, half: number, foot: number, spring: number) {
  const p = new Path();
  p.moveTo(at - half, foot); p.lineTo(at - half, spring);
  p.absarc(at, spring, half, Math.PI, 0, true);
  p.lineTo(at + half, foot); p.closePath();
  return p;
}

/** One great arch with a row of small ones on its back, and tall round arches on slender piers up both sides of the valley */
function viaduct(ground: (x: number) => number) {
  const { high, legs, long } = BRIDGES, { spring, ring, pier, pitch, half, crown } = STONE, low = -90, top = high - 1.5, wide = 12, b = new Pieces();
  const wall = new Shape([[-long, low], [long, low], [long, top], [-long, top]].map(([x, y]) => new Vector2(x, y)));
  wall.holes.push(opening(0, legs, low + 4, spring));
  for (const s of [-1, 1]) {
    for (let x = legs + pier + half; x < long - half; x += pitch) if (ground(s * x) < crown - 6) wall.holes.push(opening(s * x, half, low + 4, crown - half));
    // Small arches between the back of the great one and the road
    for (let x = 58; x < legs - 2; x += 13.2) {
      const back = (d: number) => spring + Math.sqrt((legs + ring) ** 2 - d ** 2), foot = Math.max(back(x - 4.4), back(x + 4.4)) + 1.6;
      if (crown + 3 - 4.4 > foot + 1) wall.holes.push(opening(s * x, 4.4, foot, crown + 3 - 4.4));
    }
  }
  b.add(new ExtrudeGeometry(wall, { depth: wide, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -wide / 2));
  // The ring of the great arch, and those of the side arches, stand out from the wall.
  const hoop = (at: number, r: number, y: number, thick: number, out: number, segments: number) => {
    const h = new Shape(); h.absarc(at, y, r + thick, 0, Math.PI, false); h.absarc(at, y, r, Math.PI, 0, true);
    b.add(new ExtrudeGeometry(h, { depth: wide + out * 2, bevelEnabled: false, curveSegments: segments }).translate(0, 0, -wide / 2 - out));
  };
  hoop(0, legs, spring, ring, 1.2, 44);
  for (const s of [-1, 1]) {
    for (let x = legs + pier + half; x < long - half; x += pitch) if (ground(s * x) < crown - 6) hoop(s * x, half, crown - half, 1.8, 0.5, 14);
    // Every pier grows wider towards its foot; the two beside the great arch are the stoutest.
    const post = (x: number, w: number, y1: number) => {
      const y0 = Math.max(low, ground(x) - 14); if (y0 > y1) return;
      const g = new BoxGeometry(w, y1 - y0, wide + 2.4, 1, 6, 1).translate(x, (y0 + y1) / 2, 0), p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (1 + (y1 - p.getY(i)) * 0.0030));
      g.computeVertexNormals(); b.add(g);
      b.box(x, y1 + 0.7, 0, w + 1.6, 1.4, wide + 3.8);
    };
    post(s * (legs + pier / 2), pier + 0.6, spring); post(s * (legs + pier / 2), pier - 5, crown);
    for (let x = legs + pier + half * 2 + (pitch - half * 2) / 2; x < long; x += pitch) post(s * x, pitch - half * 2 + 0.5, crown - half);
  }
  b.box(0, top + 0.75, 0, long * 2, 1.5, wide + 3.4);
  for (const d of [-1, 1]) {
    b.box(0, high + 1.5, d * (wide / 2 + 1.3), long * 2, 0.35, 0.8);
    for (let x = -long + 2; x < long; x += 4) { b.box(x, high + 0.7, d * (wide / 2 + 1.3), 2.9, 1.4, 0.5); b.box(x, top - 0.6, d * (wide / 2 + 0.8), 1, 1.2, 1.6); }
  }
  return shaded(b.join(), (n, p) => (n.y < -0.25 ? 0.75 : Math.abs(n.x) > 0.8 ? 1.1 : p.y > top - 2 && p.y < top ? 0.6 : 1));
}

/** A lattice of steel under and beside the road, on towers of the same make with feet of concrete */
function trusses(ground: (x: number) => number, tall: number) {
  const { high, long } = BRIDGES, { deep, towers, half } = STEEL, b = new Pieces(), feet = new Pieces(), step = 11, v = (x: number, y: number, z: number) => new Vector3(x, y, z);
  const y0 = high - deep, y1 = high - 1, w = 4.2;
  b.box(0, high - 0.4, 0, long * 2, 0.8, w * 2 + 3);
  for (const s of [-1, 1]) {
    for (const y of [y0, y1, ...(tall ? [high + tall] : [])]) b.box(0, y, s * w, long * 2, 0.9, 0.8);
    b.box(0, high + 1.2, s * (w + 1.4), long * 2, 0.12, 0.12);
  }
  for (let i = 0, x = -long; x < long; x += step, i++) {
    for (const s of [-1, 1]) {
      b.bar(v(x, y0, s * w), v(x, y1, s * w), 0.45); b.bar(v(x, i % 2 ? y0 : y1, s * w), v(x + step, i % 2 ? y1 : y0, s * w), 0.5);
      if (tall) { b.bar(v(x, y1, s * w), v(x, high + tall, s * w), 0.4); b.bar(v(x, i % 2 ? y1 : high + tall, s * w), v(x + step, i % 2 ? high + tall : y1, s * w), 0.4); }
    }
    b.bar(v(x, y0, -w), v(x, y0, w), 0.35); b.bar(v(x, y0, -w), v(x + step, y0, w), 0.25); b.bar(v(x, y0, w), v(x + step, y0, -w), 0.25);
    if (tall) b.bar(v(x, high + tall, -w), v(x, high + tall, w), 0.35);
  }
  for (const side of [-1, 1]) for (const t of towers) {
    const foot = Math.min(ground(side * t - half), ground(side * t + half)) - 6, tallest = y0 - foot;
    if (tallest < 12) continue;
    const levels = Math.max(2, Math.round(tallest / 13)), leg = (k: number, sx: number, sz: number) => v(side * t + sx * (half - k * 2.4), foot + tallest * k, sz * (half + 3 - k * (half + 3 - w)));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.bar(leg(0, sx, sz), leg(1, sx, sz), 0.9); feet.box(side * t + sx * half, foot + 5, sz * (half + 3), 5, 14, 5); }
    for (let i = 0; i < levels; i++) {
      const p = i / levels, q = (i + 1) / levels;
      for (const s of [-1, 1]) {
        b.bar(leg(p, -1, s), leg(q, 1, s), 0.4); b.bar(leg(p, 1, s), leg(q, -1, s), 0.4); b.bar(leg(q, -1, s), leg(q, 1, s), 0.4);
        b.bar(leg(p, s, -1), leg(q, s, 1), 0.4); b.bar(leg(p, s, 1), leg(q, s, -1), 0.4); b.bar(leg(q, s, -1), leg(q, s, 1), 0.4);
      }
    }
  }
  return { steel: b.join(), feet: shaded(feet.join(), () => 0.9) };
}

/** All bridges of the gorge: one shape each for concrete and for steel */
export function createBridges(stone: MeshLambertMaterial) {
  const group = new Group(), steel = withAir(new MeshLambertMaterial({ color: '#3a4043' }));
  CROSSINGS.forEach(({ z, kind }, i) => {
    const one = new Group(), way = Math.atan((middle(z + 30) - middle(z - 30)) / 60), c = Math.cos(way), n = Math.sin(way), base = floor(z);
    one.position.set(middle(z), base, z); one.rotation.y = way;
    const ground = (x: number) => groundHeight(middle(z) + x * c, z - x * n) - base;
    if (kind === 'stone') one.add(new Mesh(viaduct(ground), stone));
    else { const t = trusses(ground, i === 2 ? 9 : 0); one.add(new Mesh(t.steel, steel), new Mesh(t.feet, stone)); }
    group.add(one);
  });
  return group;
}
