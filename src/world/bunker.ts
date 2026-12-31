import {
  BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, DoubleSide, Euler, ExtrudeGeometry, Group, Matrix4, Mesh, MeshLambertMaterial, Quaternion, ShaderMaterial, Shape, SphereGeometry, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { groundHeight } from '../sim/terrain-height';
import { AIR, withAir, WEATHER } from './air';
import { concreteSkin, shaded } from './bridges';

const bare = (g: BufferGeometry) => { const f = g.index ? g.toNonIndexed() : g; f.deleteAttribute('uv'); return f; };
const slab = (points: [number, number][], thick: number) => bare(new ExtrudeGeometry(new Shape(points.map(([x, y]) => new Vector2(x, y))), { depth: thick, bevelEnabled: false }));

/** Length of the radius round the target that shows marks of the hit, in metres */
const MARK = 300;

/** The target: a squat vent of raw concrete in a snowfield, and what the bombs make of it. */
export function createBunker() {
  const group = new Group(), whole = new Group(), hatch = new Group(), broken = new Group(), crater = new Group();
  const skin = concreteSkin(0.62), tone = (n: Vector3) => (n.y < -0.2 ? 0.4 : 0.95);
  const snow = withAir(new MeshLambertMaterial({ color: '#d3dbe6' })), dark = withAir(new MeshLambertMaterial({ color: '#17181a' })), iron = withAir(new MeshLambertMaterial({ color: '#33373a' }));
  // Low base with cut corners, its top leaning a little outwards
  const base = slab([[-15, -9], [-10, -13], [10, -13], [15, -9], [15, 8], [9, 13], [-9, 13], [-15, 8]], 6.5).rotateX(-Math.PI / 2);
  { const p = base.getAttribute('position'); for (let i = 0; i < p.count; i++) if (p.getY(i) > 3) { p.setX(i, p.getX(i) * 0.94); p.setZ(i, p.getZ(i) * 0.94); } base.computeVertexNormals(); }
  // The hatch block leans back, with a ramp before it and a long wedge behind.
  const side = (points: [number, number][], wide: number) => slab(points, wide).translate(0, 0, -wide / 2).rotateY(-Math.PI / 2);
  const block = side([[-9, 6], [4, 6], [4, 15.5], [-0.5, 16.5]], 9), wedge = side([[3, 6], [24, 2], [24, 4], [4, 14]], 2.4), ramp = side([[-19, -1], [-8, -1], [-8, 7.6], [-9.2, 7.2]], 5.4);
  const ribs = [-1, 1].flatMap((s) => [side([[-14, -1], [-10, -1], [-10, 5]], 1.6).translate(s * 8, 0, 0), side([[10, 5], [10, -1], [15, -1]], 1.6).translate(s * 7, 0, 0)]);
  whole.add(new Mesh(shaded(mergeGeometries([base, ramp, ...ribs]), tone), skin));
  hatch.add(new Mesh(shaded(mergeGeometries([block, wedge]), tone), skin));
  // Bars before the opening in the leaning face
  const lean = Math.atan2(8.5, 10.5), grille: BufferGeometry[] = [bare(new BoxGeometry(6, 9.4, 0.2))];
  const plate = new Mesh(grille[0], dark), bars: BufferGeometry[] = [];
  for (let i = -4; i <= 4; i++) bars.push(bare(new BoxGeometry(0.22, 9.6, 0.3).translate(i * 0.72, 0, -0.12)));
  for (let i = -6; i <= 6; i++) bars.push(bare(new BoxGeometry(6.2, 0.16, 0.24).translate(0, i * 0.76, -0.1)));
  const grid = new Mesh(mergeGeometries(bars), iron), front = new Group(); front.add(plate, grid);
  front.position.set(0, 11.35, -4.86); front.rotation.x = lean; hatch.add(front);
  whole.add(hatch);
  // Drifts: low mounds blown against the base
  const mounds: BufferGeometry[] = [];
  const drift = (x: number, z: number, w: number, d: number, h: number, y = -0.3) => {
    // Highest in the middle and running out to nothing, like blown snow
    const ringed = new SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), p = ringed.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)); p.setY(i, (0.5 + 0.5 * Math.cos(Math.PI * r)) * (1 + 0.15 * Math.sin(p.getX(i) * 9 + z))); }
    ringed.scale(w, h, d); ringed.computeVertexNormals(); mounds.push(bare(ringed.translate(x, y, z)));
  };
  for (const [x, z, w, d, h] of [[-15, 4, 21, 19, 6.2], [15, 9, 20, 15, 5.2], [16, -9, 16, 13, 3], [-11, -14, 15, 11, 2.6], [0, 17, 26, 14, 4]]) drift(x, z, w, d, h);
  drift(-9, 4, 6, 5, 2, 6.3); drift(9, -4.5, 5.4, 5.4, 1.6, 6.3);
  whole.add(new Mesh(mergeGeometries(mounds), snow));

  // After the leader's bomb: the block is gone, a black hole gapes in the base, and pieces lie about.
  const chunk = (n: number, near: number, far: number, big: number, y: number) => {
    const all: BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, r = near + (far - near) * ((i * 0.618) % 1), s = big * (0.35 + 0.65 * ((i * 0.377) % 1)), g = slab([[-s, -s * 0.5], [s * 0.8, -s * 0.7], [s, s * 0.3], [0, s * 0.8], [-s * 0.9, s * 0.4]], s * 0.9);
      all.push(g.applyMatrix4(new Matrix4().compose(new Vector3(Math.cos(a) * r, y, Math.sin(a) * r), new Quaternion().setFromEuler(new Euler(a, a * 2.1, a * 3.3)), new Vector3(1, 1, 1))));
    }
    return shaded(mergeGeometries(all), () => 0.7);
  };
  const pit = new Mesh(new CircleGeometry(6.6, 9).rotateX(-Math.PI / 2).translate(0, 6.62, 0), dark);
  broken.add(pit, new Mesh(chunk(13, 6, 8, 2.2, 7), skin), new Mesh(chunk(16, 17, 42, 1.4, 0.4), skin)); whole.add(broken);
  // After the player's: a pit with a thrown-up rim
  const bowl = new BufferGeometry(), rings = [[0, 0.4], [14, 0.6], [26, 4.2], [33, 6.5], [42, 3.4], [54, 0.6], [62, -1.5]], n = 40, at: number[] = [], index: number[] = [];
  rings.forEach(([r, y], j) => { for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, k = 1 + 0.05 * Math.sin(a * 5) + 0.04 * Math.sin(a * 11 + 1), h = j > 1 && j < 6 ? 1 + 0.35 * Math.sin(a * 7 + j) : 1; at.push(Math.cos(a) * r * k, y * h, Math.sin(a) * r * k); } });
  for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
  bowl.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); bowl.setIndex(index); bowl.computeVertexNormals();
  crater.add(new Mesh(bowl, withAir(new MeshLambertMaterial({ color: '#3c3b3c', side: DoubleSide }))), new Mesh(chunk(46, 20, 95, 3, 1.4), skin));
  group.add(whole, crater);

  // Marks on the snow: the line of a buried trench, the ring that runs outwards, and the soot that stays
  const uniforms = { ...WEATHER, age: { value: -1 }, still: { value: 0 } };
  const marks = new Mesh(new BufferGeometry(), new ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -400, uniforms,
    vertexShader: 'varying vec2 q; varying vec3 w; uniform vec3 none; void main(){ q = position.xz; vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying vec2 q; varying vec3 w; uniform float age, still;
      ${AIR}
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        float r = length(q), a = atan(q.y, q.x); vec4 c = vec4(0.0);
        // The trench winds away from the back of the bunker.
        float x = 26.0 * sin(q.y / 34.0) + 12.0 * sin(q.y / 13.0 + 1.0) - 26.0 * sin(20.0 / 34.0), broken = ns(vec2(q.y / 5.0, 3.0)) * 0.7 + ns(q / 1.7) * 0.5;
        float line = smoothstep(2.3, 0.8, abs(q.x - x)) * step(20.0, q.y) * smoothstep(0.42, 0.62, broken) * smoothstep(${MARK}.0, 200.0, r);
        c = vec4(vec3(0.10, 0.11, 0.13), line * 0.85);
        if (age >= 0.0) {
          float ray = ns(vec2(a * 14.0, 1.7)) * 0.55 + ns(vec2(a * 41.0, r / 24.0)) * 0.6 + (ns(q / 6.0) - 0.5) * 0.3;
          // Rays of thrown earth shoot out first, then the whole field jumps and a wall of snow runs outwards.
          float reach = 190.0 * (1.0 - exp(-age * 5.0)), dirt = smoothstep(reach * (0.25 + ray), reach * (0.25 + ray) * 0.55, r) * smoothstep(0.34, 0.8, ray + 0.35 * smoothstep(70.0, 20.0, r));
          float front = 330.0 * (1.0 - exp(-age * 1.1)) * (0.86 + 0.28 * ns(vec2(a * 6.0, 4.0))), churn = smoothstep(front, front - 26.0, r) * smoothstep(front - 230.0, front - 20.0, r) * (0.25 + 0.75 * ns(q / 9.0 + age)) * exp(-age * 0.42);
          float soot = smoothstep(150.0, 25.0, r * (0.75 + 0.6 * ray)) * smoothstep(0.0, 1.0, age);
          c = mix(c, vec4(vec3(0.16, 0.18, 0.22) * (0.7 + ns(q / 4.0)), 1.0), churn * 0.7);
          c = mix(c, vec4(0.055, 0.053, 0.055, 1.0), max(dirt * (0.42 + 0.4 * exp(-age * 0.7)), soot * 0.88));
        } else if (still > 0.5) c = mix(c, vec4(0.06, 0.058, 0.06, 1.0), smoothstep(44.0, 14.0, r * (0.7 + 0.7 * ns(q / 7.0))) * (0.35 + 0.5 * ns(q / 2.3)));
        gl_FragColor = vec4(air(c.rgb, w - cameraPosition, cameraPosition.y), c.a * smoothstep(${MARK}.0, ${MARK - 40}.0, r));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  marks.renderOrder = 2; group.add(marks);
  return {
    group,
    /** Stands it whole on the ground of the mission. */
    place(p: Vector3) {
      group.position.copy(p);
      const rows = 44, turns = 64, v = new Float32Array((rows + 1) * (turns + 1) * 3), idx: number[] = [];
      for (let j = 0, k = 0; j <= rows; j++) for (let i = 0; i <= turns; i++, k += 3) {
        const a = i / turns * Math.PI * 2, r = j / rows * MARK, x = Math.cos(a) * r, z = Math.sin(a) * r;
        v[k] = x; v[k + 1] = groundHeight(p.x + x, p.z + z) - p.y + 0.25 + r * 0.004; v[k + 2] = z;
        if (i < turns && j < rows) { const o = j * (turns + 1) + i, q = o + turns + 1; idx.push(o, o + 1, q, o + 1, q + 1, q); }
      }
      marks.geometry.dispose(); const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(v, 3)); g.setIndex(idx); g.computeBoundingSphere(); marks.geometry = g;
      whole.visible = hatch.visible = true; broken.visible = crater.visible = false; uniforms.age.value = -1; uniforms.still.value = 0;
    },
    open() { hatch.visible = false; broken.visible = true; uniforms.still.value = 1; },
    destroy() { whole.visible = false; crater.visible = true; uniforms.age.value = 0; },
    update(dt: number) { if (uniforms.age.value >= 0) uniforms.age.value += dt; },
  };
}
