import { Quaternion, Vector3 } from 'three';
import { FEET, KNOTS, clamp, type Flight } from '../sim/flight';
import { BEARING, SUN_DIR } from '../world/air';

/** The cockpit picture is measured on a 1116 x 2000 grid; all positions below are on it. */
const GRID = { w: 1116, h: 2000 };
/** Where straight ahead is, how low the windows reach, and the lower edge of the screens. */
const BORESIGHT = { x: 557, y: 700 }, WINDOW_BOTTOM = 1235, SCREENS_BOTTOM = 1738;
/** Focal length as a share of the picture's width: a 44 degree wide view. */
const FOCAL = 1.2375;
/** Held sideways, only this part of the picture fits: the head-up display and the first row of gauges. */
const WIDE = { top: 470, bottom: 1432 };
const DIALS = { top: 1110, bottom: 1890 };

export const GLASS: [number, number][] = [
  [452, 509], [668, 509], [774, 642], [750, 760], [735, 900], [722, 1044], [592, 1044], [586, 1010], [530, 1010], [524, 1044], [396, 1044], [382, 900], [364, 760], [342, 642],
];

export interface View {
  scale: number;
  left: number;
  top: number;
  boresight: { x: number; y: number };
  focal: number;
  /** Height of the part of the screen where the world can be seen. */
  bottom: number;
}

export function createCockpit(url: string, left: HTMLCanvasElement, right: HTMLCanvasElement) {
  const root = document.getElementById('cockpit')!;
  const image = document.getElementById('panel') as HTMLImageElement;
  const shade = document.getElementById('shade')!, glow = document.getElementById('glow')!, sweep = document.getElementById('sweep')!;
  const rails = document.getElementById('rails')!;
  const canvas = document.getElementById('dials') as HTMLCanvasElement;
  const g = canvas.getContext('2d')!;
  image.src = url;
  for (const e of [shade, glow]) {
    e.style.maskImage = e.style.webkitMaskImage = `url("${url}")`;
  }

  let k = 1;
  const inv = new Quaternion(), sun = new Vector3();
  let lastShade = -1;

  function needle(x: number, y: number, r: number, angle: number, color = '#f2f0e4', width = 5, tail = 0.22) {
    g.save();
    g.translate(x, y); g.rotate(angle);
    g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 5 * k; g.shadowOffsetY = 4 * k;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(-width / 2, r * tail); g.lineTo(-width / 2, -r * 0.72); g.lineTo(0, -r * 0.86); g.lineTo(width / 2, -r * 0.72); g.lineTo(width / 2, r * tail);
    g.fill();
    g.restore();
  }

  function hub(x: number, y: number) {
    g.fillStyle = '#26282b';
    g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.12)';
    g.beginPath(); g.arc(x - 2, y - 3, 5, 0, 7); g.fill();
  }

  /** Light falling on the domed glass of a gauge. */
  function dome(x: number, y: number, r: number) {
    const s = g.createLinearGradient(x - r, y - r, x + r * 0.5, y + r);
    s.addColorStop(0, 'rgba(255,255,255,.13)'); s.addColorStop(0.42, 'rgba(255,255,255,.02)'); s.addColorStop(1, 'rgba(0,0,0,.22)');
    g.fillStyle = s;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }

  function horizon(x: number, y: number, r: number, pitch: number, bank: number) {
    g.save();
    g.beginPath(); g.arc(x, y, r, 0, 7); g.clip();
    g.translate(x, y); g.rotate(-bank);
    const deg = r / 28, y0 = clamp(pitch * 180 / Math.PI, -85, 85) * deg;
    g.fillStyle = '#4d8fb8'; g.fillRect(-2 * r, -200 * deg + y0, 4 * r, 200 * deg);
    g.fillStyle = '#5b3a22'; g.fillRect(-2 * r, y0, 4 * r, 200 * deg);
    g.strokeStyle = g.fillStyle = '#f1f3f0';
    g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(-2 * r, y0); g.lineTo(2 * r, y0); g.stroke();
    g.lineWidth = 1.8;
    g.font = '700 13px Arial, sans-serif'; g.textBaseline = 'middle';
    for (let p = -80; p <= 80; p += 5) {
      const yy = y0 - p * deg;
      if (!p || Math.abs(yy) > r * 0.9) continue;
      const w = p % 10 ? 8 : 18;
      g.beginPath(); g.moveTo(-w, yy); g.lineTo(w, yy); g.stroke();
      if (p % 10 === 0) { g.textAlign = 'right'; g.fillText(String(Math.abs(p)), -w - 4, yy); g.textAlign = 'left'; g.fillText(String(Math.abs(p)), w + 4, yy); }
    }
    g.fillStyle = '#ffd23c';
    g.beginPath(); g.moveTo(0, -r + 3); g.lineTo(7, -r + 15); g.lineTo(-7, -r + 15); g.fill();
    g.restore();
    const s = g.createRadialGradient(x - r * 0.3, y - r * 0.45, r * 0.1, x, y, r);
    s.addColorStop(0, 'rgba(255,255,255,.2)'); s.addColorStop(0.6, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,.62)');
    g.fillStyle = s; g.beginPath(); g.arc(x, y, r + 0.5, 0, 7); g.fill();
    g.strokeStyle = '#ffb52e'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x - 38, y); g.lineTo(x - 14, y); g.lineTo(x, y + 11); g.lineTo(x + 14, y); g.lineTo(x + 38, y); g.stroke();
  }

  function compass(x: number, y: number, r: number, heading: number) {
    g.save();
    g.translate(x, y);
    g.save(); g.rotate(-heading);
    g.strokeStyle = g.fillStyle = '#eceade'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 72; i++) {
      g.lineWidth = i % 2 ? 1.2 : 2;
      g.beginPath(); g.moveTo(0, -r); g.lineTo(0, -r + (i % 2 ? 5 : 9)); g.stroke();
      if (i % 6 === 0) { g.font = '700 14px Arial, sans-serif'; g.fillText(['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'][i / 6], 0, -r + 19); }
      g.rotate(Math.PI / 36);
    }
    // The runway's direction
    g.rotate(BEARING);
    g.fillStyle = '#ffc13d';
    g.beginPath(); g.moveTo(0, -r + 28); g.lineTo(6, -r + 40); g.lineTo(2, -r + 40); g.lineTo(2, r - 30); g.lineTo(-2, r - 30); g.lineTo(-2, -r + 40); g.lineTo(-6, -r + 40); g.fill();
    g.restore();
    g.fillStyle = '#f3f2ea';
    g.fillRect(-1.5, -14, 3, 32); g.fillRect(-13, -1, 26, 3); g.fillRect(-6, 14, 12, 3);
    g.restore();
    dome(x, y, r);
  }

  return {
    show(on: boolean) { root.hidden = !on; },

    /** Fits the picture so that its screens sit right above the touch controls. */
    layout(width: number, height: number, controlsTop: number, ratio: number, wide: boolean): View {
      const scale = wide ? height / (WIDE.bottom - WIDE.top) : width / GRID.w;
      const top = wide ? -WIDE.top * scale : Math.min(controlsTop - SCREENS_BOTTOM * scale, 80);
      const left = (width - GRID.w * scale) / 2;
      root.classList.toggle('wide', wide);
      rails.style.display = wide ? 'block' : 'none';
      root.style.left = `${left}px`;
      root.style.width = `${GRID.w * scale}px`;
      root.style.transform = `translateY(${top}px)`;
      root.style.height = `${GRID.h * scale}px`;
      canvas.style.top = `${DIALS.top * scale}px`;
      canvas.style.height = `${(DIALS.bottom - DIALS.top) * scale}px`;
      k = scale * ratio;
      canvas.width = Math.round(GRID.w * k);
      canvas.height = Math.round((DIALS.bottom - DIALS.top) * k);
      return {
        scale, left, top, focal: FOCAL * GRID.w * scale, bottom: wide ? height : Math.ceil(top + WINDOW_BOTTOM * scale),
        boresight: { x: left + BORESIGHT.x * scale, y: top + BORESIGHT.y * scale },
      };
    },

    draw(f: Flight) {
      const { pitch, bank, heading } = f.attitude();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.setTransform(k, 0, 0, k, 0, -DIALS.top * k);

      const kt = f.indicated * KNOTS, ft = f.pos.y * FEET, fpm = f.vel.y * FEET * 60;
      const T = Math.PI;
      needle(136, 1356, 57, clamp(kt / 900, 0, 1) * T * 2 * 0.9); hub(136, 1356);
      needle(287, 1356, 40, (ft / 10_000) * T * 2, '#f2f0e4', 8); needle(287, 1356, 57, ((ft % 1000) / 1000) * T * 2, '#f2f0e4', 4); hub(287, 1356);
      needle(285, 1205, 56, clamp(fpm / 6000, -1, 1) * T * 0.75 - T / 2); hub(285, 1205);
      needle(828, 1357, 57, (-0.75 + 1.5 * (0.6 + 0.4 * f.rpm)) * T); hub(828, 1357);
      needle(980, 1355, 57, (-0.75 + 1.5 * clamp(f.fuel / 3000, 0, 1)) * T, f.fuel < 500 ? '#ff6a4a' : undefined); hub(980, 1355);
      for (const [x, y] of [[136, 1356], [287, 1356], [285, 1205], [828, 1357], [980, 1355]]) dome(x, y, 57);

      horizon(557, 1578, 68, pitch, bank);
      compass(555, 1807, 75, heading + BEARING);

      g.drawImage(left, 106, 1483, 226, 244);
      g.drawImage(right, 785, 1483, 226, 244);
      for (const x of [105, 784]) {
        const s = g.createLinearGradient(x, 1481, x + 230, 1729);
        s.addColorStop(0, 'rgba(200,220,255,.10)'); s.addColorStop(0.35, 'rgba(200,220,255,.03)'); s.addColorStop(0.36, 'rgba(0,0,0,0)');
        g.fillStyle = s; g.fillRect(x, 1481, 228, 248);
      }

      // Small display above the right-hand gauges
      g.font = '700 17px "Courier New", monospace'; g.textAlign = 'left'; g.textBaseline = 'middle';
      const moving = f.gear > 0.01 && f.gear < 0.99;
      g.fillStyle = moving ? '#ffb52e' : f.controls.gearDown ? '#4dff7c' : '#2f7f48';
      for (const x of [812, 834, 823]) { g.beginPath(); g.arc(x, x === 823 ? 1139 : 1157, 7, 0, 7); g.fill(); }
      g.fillStyle = f.flaps > 0.01 ? '#4dff7c' : '#2f7f48'; g.fillText(`FLP${String(Math.round(f.flaps * 100)).padStart(3)}`, 858, 1139);
      g.fillStyle = f.controls.brake ? '#ffb52e' : '#2f7f48'; g.fillText('BRAKE', 858, 1159);
    },

    /** The sun stands still in the world, so its light moves over the panel as the jet turns. */
    light(quat: Quaternion) {
      sun.copy(SUN_DIR).applyQuaternion(inv.copy(quat).invert());
      const lit = clamp(sun.y * 0.9 + 0.15, 0, 1) * clamp(0.75 + sun.z * 0.45, 0.25, 1);
      const dark = Math.round((0.34 - 0.34 * lit) * 100) / 100;
      if (dark !== lastShade) { shade.style.opacity = String(dark); lastShade = dark; }
      glow.style.opacity = (0.75 * lit).toFixed(2);
      sweep.style.transform = `translate(${(-sun.x * 45).toFixed(1)}%,${(-sun.z * 12).toFixed(1)}%)`;
    },
  };
}
