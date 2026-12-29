import {
  AmbientLight, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, CylinderGeometry,
  DirectionalLight, ExtrudeGeometry, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, Quaternion, Scene, Shape, SRGBColorSpace, TubeGeometry, Vector3,
} from 'three';
import { SUN_COLOR, SUN_DIR } from '../world/palette';

/** Corners of the head-up display glass in cockpit space; the HUD canvas is clipped to them. */
export const HUD_GLASS = {
  z: -0.86,
  corners: [[-0.165, 0.235], [0.165, 0.235], [0.19, 0.16], [0.19, -0.2], [-0.19, -0.2], [-0.19, 0.16]] as [number, number][],
};

const PANEL = { y: -0.252, z: -0.85, tilt: -0.16 };

function grain() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#808080'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 5000; i++) {
    const v = 96 + Math.random() * 64;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(Math.random() * 128, Math.random() * 128, 1.3, 1.3);
  }
  return new CanvasTexture(c);
}

export function createCockpit(leftScreen: HTMLCanvasElement, rightScreen: HTMLCanvasElement) {
  const scene = new Scene();
  const bump = grain();
  const cloth = new MeshStandardMaterial({ color: 0x1b1d1f, roughness: 0.95, bumpMap: bump, bumpScale: 0.6 });
  const paint = new MeshStandardMaterial({ color: 0x3a4146, roughness: 0.7, bumpMap: bump, bumpScale: 0.3 });
  const frame = new MeshStandardMaterial({ color: 0x23272a, roughness: 0.6, metalness: 0.2 });
  const bezel = new MeshStandardMaterial({ color: 0x111315, roughness: 0.55 });
  const key = new MeshStandardMaterial({ color: 0x50565a, roughness: 0.6 });
  const steel = new MeshStandardMaterial({ color: 0x9a9fa3, roughness: 0.35, metalness: 0.8 });

  // Canopy bow and side rails
  const bow = new CatmullRomCurve3([
    [-0.66, -0.55, -0.95], [-0.62, -0.05, -1.02], [-0.5, 0.3, -1.08], [-0.27, 0.49, -1.12], [0, 0.55, -1.13],
    [0.27, 0.49, -1.12], [0.5, 0.3, -1.08], [0.62, -0.05, -1.02], [0.66, -0.55, -0.95],
  ].map((p) => new Vector3(...(p as [number, number, number]))));
  scene.add(new Mesh(new TubeGeometry(bow, 60, 0.024, 10), frame));
  for (const s of [1, -1]) {
    const rail = new Mesh(new BoxGeometry(0.16, 0.08, 1.6), frame);
    rail.position.set(s * 0.56, -0.36, -0.6);
    scene.add(rail);
  }

  // Glare shield: a padded hood that arches over the panel
  const hood = new Shape();
  hood.moveTo(-0.6, -0.42);
  hood.bezierCurveTo(-0.5, -0.27, -0.34, -0.235, -0.2, -0.228);
  hood.lineTo(0.2, -0.228);
  hood.bezierCurveTo(0.34, -0.235, 0.5, -0.27, 0.6, -0.42);
  hood.lineTo(0.6, -0.5); hood.lineTo(0.5, -0.36);
  hood.bezierCurveTo(0.4, -0.28, 0.3, -0.262, 0.2, -0.258);
  hood.lineTo(-0.2, -0.258);
  hood.bezierCurveTo(-0.3, -0.262, -0.4, -0.28, -0.5, -0.36);
  hood.lineTo(-0.6, -0.5);
  const hoodMesh = new Mesh(new ExtrudeGeometry(hood, { depth: 0.36, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 16 }), cloth);
  hoodMesh.position.z = -1.22;
  scene.add(hoodMesh);

  // Instrument panel
  const panel = new Group();
  panel.position.set(0, PANEL.y, PANEL.z);
  panel.rotation.x = PANEL.tilt;
  const board = new Mesh(new BoxGeometry(1.2, 0.9, 0.03), paint);
  board.position.set(0, -0.43, -0.02);
  panel.add(board);

  const screens = [leftScreen, rightScreen].map((canvas, i) => {
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    const size = 0.212, x = (i ? 1 : -1) * 0.137, y = -0.148;
    const body = new Mesh(new BoxGeometry(size + 0.052, size + 0.052, 0.03), bezel);
    body.position.set(x, y, 0.005);
    const glass = new Mesh(new PlaneGeometry(size, size), new MeshBasicMaterial({ map: texture, toneMapped: false }));
    glass.position.set(x, y, 0.0215);
    panel.add(body, glass);
    for (let k = 0; k < 5; k++) {
      const o = (k - 2) * 0.04;
      for (const [bx, by, w, h] of [
        [x + o, y + size / 2 + 0.013, 0.022, 0.012], [x + o, y - size / 2 - 0.013, 0.022, 0.012],
        [x - size / 2 - 0.013, y + o, 0.012, 0.022], [x + size / 2 + 0.013, y + o, 0.012, 0.022]]) {
        const b = new Mesh(new BoxGeometry(w, h, 0.012), key);
        b.position.set(bx, by, 0.022);
        panel.add(b);
      }
    }
    return texture;
  });

  // Three gear lights and a few switches between and below the screens
  const lamps = [-1, 0, 1].map((i) => {
    const lamp = new Mesh(new CylinderGeometry(0.0085, 0.0085, 0.012, 14).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: 0x102010 }));
    lamp.position.set(i * 0.026, -0.31 + (i ? -0.012 : 0.01), 0.004);
    panel.add(lamp);
    return lamp.material as MeshBasicMaterial;
  });
  for (let i = 0; i < 12; i++) {
    const x = (i < 6 ? -0.27 + i * 0.036 : 0.09 + (i - 6) * 0.036);
    const base = new Mesh(new CylinderGeometry(0.009, 0.009, 0.006, 12).rotateX(Math.PI / 2), bezel);
    base.position.set(x, -0.315, 0);
    const lever = new Mesh(new CylinderGeometry(0.0025, 0.004, 0.026, 8), steel);
    lever.position.set(x, -0.315 + (i % 3 ? 0.006 : -0.006), 0.014);
    lever.rotation.x = i % 3 ? 0.7 : 2.3;
    panel.add(base, lever);
  }
  scene.add(panel);

  // Head-up display: projector housing, posts and tinted glass
  const { z, corners } = HUD_GLASS;
  const housing = new Mesh(new BoxGeometry(0.25, 0.05, 0.2), bezel);
  housing.position.set(0, -0.225, z - 0.12);
  scene.add(housing);
  for (const s of [1, -1]) {
    const post = new Mesh(new BoxGeometry(0.009, 0.4, 0.02), frame);
    post.position.set(s * 0.195, -0.03, z);
    scene.add(post);
  }
  const pos = new Float32Array(corners.flatMap(([x, y]) => [x, y, z]));
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setIndex([0, 5, 1, 1, 5, 2, 5, 4, 2, 2, 4, 3]);
  const glass = new Mesh(g, new MeshBasicMaterial({ color: 0x0a2418, transparent: true, opacity: 0.2, depthWrite: false }));
  scene.add(glass);
  const rim = [5, 0, 1, 2].map((i) => new Vector3(corners[i][0], corners[i][1], z));
  scene.add(new Mesh(new TubeGeometry(new CatmullRomCurve3(rim, false, 'catmullrom', 0.05), 40, 0.0035, 6), frame));

  const sun = new DirectionalLight(SUN_COLOR, 3.2);
  scene.add(sun, sun.target, new HemisphereLight(0xbfd6f2, 0x4a4238, 1.1), new AmbientLight(0xffffff, 0.25));

  const inv = new Quaternion();
  return {
    scene, screens,
    update(quat: Quaternion, gear: number, gearDown: boolean) {
      // The sun stays put in the world, so its light sweeps the cockpit as the jet turns.
      sun.position.copy(SUN_DIR).applyQuaternion(inv.copy(quat).invert());
      const moving = gear > 0.01 && gear < 0.99;
      for (const l of lamps) l.color.setHex(moving ? 0xff3b1f : gearDown ? 0x35ff62 : 0x0e1a10);
    },
  };
}
