import { Matrix4, PerspectiveCamera, Plane, Scene, SRGBColorSpace, UnsignedByteType, Vector2, Vector3, Vector4, WebGLRenderTarget, LinearFilter, LinearMipmapLinearFilter, type Camera, type Object3D, type WebGLRenderer } from 'three';

/** From higher than this nobody can tell what the wet concrete mirrors. */
const HIGH = 45;

/** True where wet paving lies close enough below the eye to show what stands on it */
export const mirrors = (x: number, y: number, z: number, rain: number) => rain > 0.5 && y > 0.3 && y < HIGH && x > -320 && x < 760 && Math.abs(z) < 1700;

/** The eye as far below the ground as it was above it; its picture is the other way round from left to right. Nothing below the ground is drawn. */
export function mirrored(eye: Camera, into: PerspectiveCamera, ground = 0) {
  into.matrixWorld.copy(SIDE).premultiply(eye.matrixWorld).premultiply(DOWN.makeScale(1, -1, 1).setPosition(0, 2 * ground, 0));
  into.matrixWorldInverse.copy(into.matrixWorld).invert();
  into.projectionMatrix.copy(eye.projectionMatrix);
  const e = into.projectionMatrix.elements; e[8] *= -1;
  // The nearest plane laid along the ground (Lengyel, oblique view frustum)
  const { normal, constant } = plane.set(UP, -ground).applyMatrix4(into.matrixWorldInverse), c = cut.set(normal.x, normal.y, normal.z, constant);
  const q = far.set((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
  c.multiplyScalar(2 / c.dot(q));
  e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w;
  into.projectionMatrixInverse.copy(into.projectionMatrix).invert();
}
const SIDE = new Matrix4().makeScale(-1, 1, 1), DOWN = new Matrix4(), UP = new Vector3(0, 1, 0), plane = new Plane(), cut = new Vector4(), far = new Vector4();

/** What stands on the wet paving, drawn upside down into a small picture that the paving's shader looks up. */
export function createMirror() {
  const target = new WebGLRenderTarget(256, 256, { type: UnsignedByteType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true });
  // Drawn with the very programs of the picture itself, colours and all: three makes another set for every other kind of target, and that takes seconds.
  target.texture.colorSpace = SRGBColorSpace; (target as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
  const below = new PerspectiveCamera(), full = new Vector2(), seen: boolean[] = [];
  below.matrixAutoUpdate = below.matrixWorldAutoUpdate = false;
  const show = { value: 0 }, glass = { value: target.texture }, across = { value: new Vector2(1, 1) };
  let busy = false;
  return {
    uniforms: { glass, show, across },
    /** `things` are the only ones of the world that are mirrored; `home` is the group that some of them stand in. */
    draw(renderer: WebGLRenderer, world: Scene, eye: Camera, rain: number, home: Object3D, inHome: Object3D[], things: Object3D[]) {
      if (busy) return;
      const at = eye.matrixWorld.elements;
      show.value = home.visible && mirrors(at[12], at[13], at[14], rain) ? Math.min(1, (HIGH - at[13]) / 15) : 0;
      if (!show.value) return;
      renderer.getDrawingBufferSize(full); across.value.copy(full);
      const w = Math.ceil(full.x / 2.5), h = Math.ceil(full.y / 2.5);
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      mirrored(eye, below);
      // From the runway the buildings are 200 m away and more, too flat to be found in the water: only the jet is worth its triangles there.
      const close = at[12] > 60;
      busy = true;
      const all = [...world.children, ...home.children], was = renderer.getRenderTarget(), shadows = renderer.shadowMap.autoUpdate, auto = world.matrixWorldAutoUpdate, clear = renderer.getClearAlpha();
      all.forEach((o, i) => { seen[i] = o.visible; o.visible = o.visible && (o === home || (close && inHome.includes(o)) || things.includes(o) || (o as { isLight?: boolean }).isLight === true); });
      renderer.shadowMap.autoUpdate = false; world.matrixWorldAutoUpdate = false;
      renderer.setRenderTarget(target); renderer.setClearAlpha(0); renderer.clear(); renderer.render(world, below);
      renderer.setRenderTarget(was); renderer.setClearAlpha(clear); renderer.shadowMap.autoUpdate = shadows; world.matrixWorldAutoUpdate = auto;
      all.forEach((o, i) => { o.visible = seen[i]; });
      busy = false;
    },
  };
}
