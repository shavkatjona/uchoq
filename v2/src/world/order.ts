import * as THREE from 'three';

const early = (i: THREE.RenderItem) => { const m = i.material, r = i.renderOrder; return r === 0 && m.depthWrite && m.depthTest && m.blending === THREE.NormalBlending ? -4 : r; };
/** The land marks where it can be seen; what lies flat on it (paving, lines, shadows) is painted there only, never over the foot or the roof of something that was drawn before. */
export const GROUND = { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp } as const;
export const LAID = { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc } as const;
/** What stands on the ground is drawn before the sky and the land (-10, -2.5, -2), nearest first, so that the ground behind it is never painted: the land is the dearest thing in the picture. */
export function frontFirst(gl: THREE.WebGLRenderer) {
  gl.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || early(a) - early(b) || a.material.id - b.material.id || a.materialVariant - b.materialVariant || a.z - b.z || a.id - b.id);
}
/** From low down a thing that lies flat on the ground is thinner than a dot of the picture a few hundred metres away: then it is left out, which saves phones a draw call each. */
export function lost(m: { renderOrder: number; geometry?: { boundingSphere: { radius: number } | null } }, at: { distanceTo(v: never): number }, eye: object, over: number) { return m.renderOrder < 0 && m.renderOrder > -1 && at.distanceTo(eye as never) - (m.geometry?.boundingSphere?.radius ?? 0) > 400 + over * 60; }
