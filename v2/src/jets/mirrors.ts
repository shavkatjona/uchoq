import { sheet } from '../world/weather';
import * as THREE from 'three';
import { PHONE } from '../util';
import type { JetModel } from './model';

/** One mirror on the bow: where it stands, where it looks (metres of the jet: x right, y up, 10 m behind), how wide. */
export interface Glass { face: THREE.Mesh; eye: [number, number, number]; aim: [number, number]; fov: number }
const W = 384, H = 128;
/** The F-14's mirrors show what is really behind: the back-seater, the fins, the wings as they swing, the sky and the ground.
 *  One of them is drawn again every few frames into a small picture of its own. That they bulge a little, and so show much, is a judgement. */
export class Mirrors {
  private all: (Glass & { rt: THREE.WebGLRenderTarget; done: boolean })[]; private cam = new THREE.PerspectiveCamera(20, W / H, .05, 1000); private n = 0; private turn = 0; private p = new THREE.Vector3();
  constructor(list: Glass[], private m: JetModel) {
    this.all = list.map((g) => {
      // drawn with the very programs of the screen: three.js gives those to a target that calls itself a headset's, so no shader is built twice
      const rt = new THREE.WebGLRenderTarget(W, H, { colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8', samples: 4, stencilBuffer: true }); (rt as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
      g.face.material = new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture }, on: { value: 0 }, uNight: sheet.uNight }, toneMapped: false,
        vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: 'varying vec2 v; uniform sampler2D t; uniform float on; uniform vec2 uNight; void main() { vec2 e = min(v, 1. - v) * vec2(3., 1.); float rim = smoothstep(0., .05, min(e.x, e.y)); vec3 c = mix(vec3(.30, .34, .37) * (1. - .96 * uNight.x), texture2D(t, vec2(1. - v.x, v.y)).rgb, on); gl_FragColor = vec4(c * vec3(.90, .93, .92) * mix(.45, 1., rim), 1.); }' });
      return { ...g, rt, done: false };
    });
  }
  /** After the picture of the screen: the shadows drawn for it are used once more. `every`: frames from one mirror to the next. */
  draw(gl: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.PerspectiveCamera, every: number, before: (c: THREE.PerspectiveCamera) => () => void) {
    const first = this.all.some((g) => !g.done); if (++this.n < (first ? 1 : every)) return; this.n = 0;
    for (let i = 0; i < this.all.length; i++) {
      const g = this.all[this.turn++ % this.all.length]; g.face.getWorldPosition(this.p).project(eye); if (g.done && (this.p.z > 1 || Math.abs(this.p.x) > 1.25 || Math.abs(this.p.y) > 1.15)) continue;
      const c = this.cam, r = this.m.root; c.fov = g.fov; c.far = eye.far; c.up.set(0, 1, 0).transformDirection(r.matrixWorld); r.localToWorld(c.position.set(...g.eye)); c.lookAt(r.localToWorld(this.p.set(g.aim[0], g.aim[1], g.eye[2] + 10))); c.updateProjectionMatrix(); c.updateMatrixWorld();
      const back = before(c), sh = gl.shadowMap.autoUpdate, up = scene.matrixWorldAutoUpdate, t = gl.getRenderTarget(); gl.shadowMap.autoUpdate = false; scene.matrixWorldAutoUpdate = false; gl.setRenderTarget(g.rt); gl.render(scene, c); gl.setRenderTarget(t); gl.shadowMap.autoUpdate = sh; scene.matrixWorldAutoUpdate = up; back();
      g.done = true; (g.face.material as THREE.ShaderMaterial).uniforms.on.value = 1; return;
    }
  }
  static every = PHONE ? 5 : 3;
}
