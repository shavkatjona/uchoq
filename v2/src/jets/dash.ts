import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tinted } from './gear';
import type { JetId } from './model';

const SEAM = 0x121416, LIFT = 0x4b5155, STEEL = 0x92979a, SLOT = 0x22252a, DARK = 0x191b1d, MARK = 0xd8d8cf;
type Q = [number, number, number, number];
/** What covers the front panel between its instruments: sheets with seams and quick fasteners, flanges under the dials, blank plates, knobs for the
 *  lights, printed plates. All in the panel's own plane, its front at z = 0. Places by judgement, so that nothing lies under a screen; the speeds are the game's own limits. */
export function dash(id: JetId, gearMax: number, flapMax: number) {
  const l: THREE.BufferGeometry[] = [], add = (g: THREE.BufferGeometry, c: number, x: number, y: number, z = 0) => l.push(tinted(g.translate(x, y, z), c)), quads: THREE.BufferGeometry[] = [], c = document.createElement('canvas'); c.width = 1024; c.height = 512; const d = c.getContext('2d')!; let row = 0;
  const screw = (x: number, y: number, r = .0036) => { const a = (Math.abs(x * 733 + y * 911) % 1) * 3.1; add(new THREE.CylinderGeometry(r, r * 1.12, .0022, 12).rotateX(Math.PI / 2), STEEL, x, y, .0016); add(new THREE.BoxGeometry(r * 1.5, r * .32, .0006).rotateZ(a), SLOT, x, y, .0028); add(new THREE.RingGeometry(r * 1.12, r * 1.4, 14), SEAM, x, y, .0004); };
  const seam = (x0: number, y0: number, x1: number, y1: number) => add(new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0), .0013, .0007).rotateZ(Math.atan2(y1 - y0, x1 - x0)), SEAM, (x0 + x1) / 2, (y0 + y1) / 2, .0002);
  /** A plate screwed on, with its shadow gap. */
  const plate = ([x, y, w, h]: Q, n = 2, colour = LIFT) => { add(new RoundedBoxGeometry(w + .0026, h + .0026, .001, 1, .0004), SEAM, x, y, .0002); add(new RoundedBoxGeometry(w, h, .0036, 2, .0012), colour, x, y, .0008); for (let i = 0; i < n; i++) for (const q of [-1, 1]) screw(x - w / 2 + .008 + (w - .016) * i / (n - 1), y + q * (h / 2 - .008), .0030); };
  const flange = (x: number, y: number, r: number) => { add(new RoundedBoxGeometry(r * 2.06, r * 2.06, .003, 2, .0012), LIFT, x, y, .0005); for (const a of [-1, 1]) for (const b of [-1, 1]) screw(x + a * r * .86, y + b * r * .86, .0029); };
  const words = (x: number, y: number, w: number, lines: string[], back: string | null, ink: string) => { const H = 30 * lines.length + 12; d.font = '700 24px "Arial Narrow", Arial, sans-serif'; const px = Math.max(...lines.map((s) => d.measureText(s).width)) + 20; if (back) { d.fillStyle = back; d.fillRect(0, row, px, H); d.strokeStyle = ink; d.lineWidth = 2; d.strokeRect(4, row + 4, px - 8, H - 8); } d.fillStyle = ink; d.textAlign = 'center'; d.textBaseline = 'middle'; lines.forEach((s, i) => d.fillText(s, px / 2, row + 6 + 30 * (i + .5)));
    const g = new THREE.PlaneGeometry(w, w * H / px).translate(x, y, .0040), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i) * px / 1024, 1 - (row + (1 - u.getY(i)) * H) / 512); quads.push(g); row += H + 4; };
  const knobs: { x: number; y: number; cap: THREE.BufferGeometry }[] = [];
  /** A knob on its plate; the cap is a piece of its own, since it turns. */
  const knob = (x: number, y: number, name: string) => { const own: THREE.BufferGeometry[] = [], cap = (g: THREE.BufferGeometry, c: number, z: number) => own.push(tinted(g.translate(0, 0, z), c)); add(new THREE.CylinderGeometry(.0135, .0135, .002, 24).rotateX(Math.PI / 2), DARK, x, y, .0032); cap(new THREE.CylinderGeometry(.0078, .0092, .013, 20).rotateX(Math.PI / 2), DARK, .0095); for (let i = 0; i < 10; i++) cap(new THREE.BoxGeometry(.0016, .0016, .011).translate(0, .0088, 0).rotateZ(i * .628), DARK, .0092); cap(new THREE.BoxGeometry(.0013, .0078, .0006).translate(0, .0036, 0), MARK, .0163); knobs.push({ x, y, cap: mergeGeometries(own)! }); for (let i = 0; i < 7; i++) { const a = -2.2 + i * .733; add(new THREE.BoxGeometry(.0008, .0024, .0005).translate(0, .0158, 0).rotateZ(a), MARK, x, y, .0029); } words(x, y - .0225, .036, [name], null, '#d8d8cf'); };
  const limits = (x: number, y: number, w: number) => words(x, y, w, ['MAX SPEED', `GEAR DOWN ${gearMax} KIAS`, ...(flapMax < 999 ? [`FLAPS DOWN ${flapMax} KIAS`] : [])], '#17191b', '#e4e3da');
  if (id === 'f14') {
    for (const [x, y, r] of [[-.298, .172, .044], [-.197, .168, .052], [-.195, .053, .052], [-.197, -.062, .052], [-.385, -.025, .031], [-.295, -.060, .031], [.275, .170, .050], [.255, .027, .053], [.318, -.078, .038]]) flange(x, y, r);
    seam(-.338, -.122, -.118, -.122); seam(.118, -.148, .50, -.148); seam(-.125, .22, -.125, -.222); seam(.128, -.145, .128, -.222); seam(.145, .075, .145, -.030);
    plate([-.232, -.172, .195, .080], 3); knob(-.292, -.164, 'LIGHTS'); knob(-.246, -.164, 'DISPLAY'); limits(-.176, -.172, .058);
    /* the two windows that repeat the radios, each with its knob for the light; order as in the manual, sizes by judgement */ for (const [x, t] of [[.1925, 'UHF 1'], [.2975, 'V/UHF 2']] as const) { plate([x, -.184, .1035, .058], 2, DARK); add(new THREE.CylinderGeometry(.0068, .0078, .011, 18).rotateX(Math.PI / 2), SLOT, x + .0345, -.179, .0080); add(new THREE.BoxGeometry(.0012, .0062, .0006).translate(0, .003, 0).rotateZ(-.9), MARK, x + .0345, -.179, .0137); words(x - .012, -.1605, t.length > 5 ? .019 : .014, [t], null, '#d6dad6'); words(x + .0345, -.1645, .012, ['BRT'], null, '#d6dad6'); words(x + .0345, -.194, .014, ['TEST'], null, '#d6dad6'); } plate([.425, -.150, .115, .100], 2); words(.4525, -.140, .050, ['COMPASS CARD', 'N  33  W  24  S  15  E  06', '360 327 268 241 181 148 092 061'], '#d6d3c4', '#23231f');
    for (let i = 0; i < 7; i++) for (const q of [-1, 1]) screw(q * (.14 + i * .060), -.222);
  } else if (id === 'f35') {
    for (const q of [-1, 1]) { plate([q * .180, -.064, .205, .092], 4); seam(q * .068, -.004, q * .068, -.140); seam(q * .298, -.010, q * .298, -.140); for (let i = 0; i < 6; i++) screw(q * (.080 + i * .052), -.134); for (const y of [-.075, -.122]) screw(q * .40, y); seam(q * .30, .112, q * .47, .112); screw(q * .345, .215); screw(q * .345, .125); screw(q * .440, .125); }
    seam(-.298, -.122, .298, -.122); knob(-.128, -.056, 'LIGHTS'); knob(.128, -.056, 'DISPLAY'); limits(-.215, -.060, .072); words(.220, -.060, .080, ['CABIN AIR', 'ACCESS'], null, '#aeb2b0');
  } else {
    for (const q of [-1, 1]) { seam(q * .162, -.170, q * .162, .130); for (const y of [-.155, .125]) screw(q * .152, y); for (let i = 0; i < 5; i++) screw(q * (.175 + i * .066), -.168); seam(q * .17, -.128, q * .44, -.128); screw(q * .462, .14); screw(q * .462, -.14); }
    knob(-.272, -.146, 'LIGHTS'); knob(-.204, -.146, 'DISPLAY'); /* where the side screens do not hide them */ limits(.208, -.148, .060); words(.300, -.148, .070, ['CABIN AIR  ACCESS'], null, '#aeb2b0');
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { things: mergeGeometries(l)!, signs: mergeGeometries(quads)!, sheet: t, /** first the lights, then the screens */ knobs };
}
