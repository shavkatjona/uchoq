import { FEET, KNOTS, clamp } from '../sim/flight';
import { BEARING } from '../world/air';
import type { createMap } from '../ui/mfd';
import type { DrawPanel, PanelSpec } from './cockpit';

/** The F-35 has no head-up display: the symbols are in the helmet, so they may appear anywhere above the cowl. */
export const PANORAMA: PanelSpec = {
  boresight: { x: 557, y: 500 }, windowBottom: 1100, screensBottom: 1545, focal: 0.95, wide: { top: 345, bottom: 1326 }, dials: { top: 980, bottom: 1540 }, rails: -112,
  symbols: {
    outline: [[-900, 0], [2016, 0], [2016, 1060], [1046, 1060], [1017, 915], [785, 800], [334, 800], [109, 915], [70, 1060], [-900, 1060]],
    left: 280, right: 834, top: 362, helmet: true,
  },
};

const WHITE = '#eef4f6', GREEN = '#59f08a', CYAN = '#6fd7ff', AMBER = '#ffc145', RED = '#ff5340', LINE = '#33424d', DIM = '#8fa3b0';
const X0 = 202, X1 = 915, Y0 = 990, Y1 = 1309, BAR = 1028, MID = 540, THIRD = 728, SUB = 1226;

/** One 50 cm wide touch screen, split into portals: map, flight, engine and four small ones below. */
export function panoramaPanel(map: ReturnType<typeof createMap>): DrawPanel {
  return (g, f) => {
    const { pitch, bank, heading } = f.attitude();
    const kt = f.indicated * KNOTS, ft = f.altitude * FEET;
    const text = (s: string, x: number, y: number, size: number, color = WHITE, align: CanvasTextAlign = 'center') => {
      g.font = `600 ${size}px Arial, sans-serif`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y);
    };
    g.textBaseline = 'middle';

    g.save();
    g.beginPath(); g.roundRect(X0, Y0, X1 - X0, Y1 - Y0, 4); g.clip();
    g.fillStyle = '#04080b'; g.fillRect(X0, Y0, X1 - X0, Y1 - Y0);

    // Map portal
    g.drawImage(map.canvas, X0, BAR, MID - X0, Y1 - BAR);

    // Top strip: thrust, where 100 is full dry power and 150 the full burner, then fuel and warnings
    const thrust = Math.round(f.afterburner > 0 ? 100 + 50 * f.afterburner : Math.min(f.rpm / 0.92, 1) * 100);
    const y = (Y0 + BAR) / 2;
    g.fillStyle = '#0d151b'; g.fillRect(X0, Y0, X1 - X0, BAR - Y0);
    g.fillStyle = '#1d2a33'; g.fillRect(X0 + 78, y - 8, 120, 16);
    g.fillStyle = thrust > 100 ? AMBER : GREEN; g.fillRect(X0 + 78, y - 8, 120 * thrust / 150, 16);
    g.fillStyle = WHITE; g.fillRect(X0 + 157, y - 11, 2, 22);
    text(`${thrust}%`, X0 + 70, y, 25, WHITE, 'right');
    const low = f.fuel < f.spec.fuel * 0.15;
    text(`${(f.fuel / 1000).toFixed(1)} t`, X0 + 296, y, 25, low ? RED : WHITE, 'right');
    const warning = f.stalling ? 'TEZLIK KAM' : low ? "YOQILG'I KAM" : f.afterburner > 0.05 ? 'FORSAJ' : f.controls.brake ? 'TORMOZ' : '';
    if (warning) {
      g.fillStyle = f.stalling || low ? '#7c1710' : '#4a3506'; g.fillRect(X0 + 320, Y0 + 5, 188, BAR - Y0 - 10);
      text(warning, X0 + 414, y, 21, f.stalling || low ? '#fff' : AMBER);
    }
    const h = Math.round(((heading + BEARING) * 180 / Math.PI + 360) % 360) || 360;
    text(`${String(h).padStart(3, '0')}°`, X1 - 14, y, 25, CYAN, 'right');

    // Flight portal
    const cx = (MID + THIRD) / 2, cy = (BAR + SUB) / 2 - 14;
    horizon(g, MID, BAR, THIRD - MID, SUB - BAR, cx, cy, pitch, bank, 3.1);
    g.fillStyle = 'rgba(4,8,11,.72)'; g.fillRect(MID, SUB - 34, THIRD - MID, 34);
    text(`${Math.round(kt)} kt`, MID + 8, SUB - 17, 24, WHITE, 'left'); text(`${Math.round(ft / 10) * 10}`, THIRD - 8, SUB - 17, 24, WHITE, 'right');

    // Engine portal
    const ex = (THIRD + X1) / 2, ey = BAR + 88, r = 66, from = Math.PI * 0.75, sweep = Math.PI * 1.5;
    g.lineWidth = 11; g.lineCap = 'butt';
    g.strokeStyle = '#1d2a33'; g.beginPath(); g.arc(ex, ey, r, from, from + sweep); g.stroke();
    g.strokeStyle = thrust > 100 ? AMBER : GREEN; g.beginPath(); g.arc(ex, ey, r, from, from + sweep * thrust / 150 + 0.001); g.stroke();
    g.strokeStyle = WHITE; g.lineWidth = 3;
    const m = from + sweep * 2 / 3; g.beginPath(); g.moveTo(ex + Math.cos(m) * 57, ey + Math.sin(m) * 57); g.lineTo(ex + Math.cos(m) * 75, ey + Math.sin(m) * 75); g.stroke();
    text(String(thrust), ex, ey - 2, 42); text('TORTQI %', ex, ey + 32, 19, DIM);
    text('RPM', THIRD + 14, SUB - 22, 21, DIM, 'left'); text(`${Math.round(60 + 40 * f.rpm)}%`, X1 - 14, SUB - 22, 23, WHITE, 'right');

    // Four small portals
    const moving = f.gear > 0.01 && f.gear < 0.99, w = (X1 - MID) / 4;
    const cells: [string, string, string][] = [
      ['SHASSI', moving ? '...' : f.controls.gearDown ? 'OCHIQ' : 'YOPIQ', moving ? AMBER : f.controls.gearDown ? GREEN : WHITE],
      ['ZAKRILKA', `${Math.round(f.flaps * 100)}%`, f.flaps > 0.01 ? GREEN : WHITE],
      ['G', f.load.toFixed(1), Math.abs(f.load) > 7.5 ? AMBER : WHITE],
      ['MAX', f.mach.toFixed(2), f.mach > 1 ? CYAN : WHITE],
    ];
    cells.forEach(([label, value, color], i) => { const x = MID + w * (i + 0.5); text(label, x, SUB + 22, label.length > 7 ? 18 : 20, DIM); text(value, x, SUB + 55, value.length > 4 ? 25 : 31, color); });

    g.strokeStyle = LINE; g.lineWidth = 2.5;
    g.beginPath();
    for (const [a, b, c, d] of [[X0, BAR, X1, BAR], [MID, BAR, MID, Y1], [THIRD, BAR, THIRD, Y1], [MID, SUB, X1, SUB], [MID + w, SUB, MID + w, Y1], [MID + w * 3, SUB, MID + w * 3, Y1]]) { g.moveTo(a, b); g.lineTo(c, d); }
    g.stroke();
    // Daylight on the glass
    const s = g.createLinearGradient(X0, Y0, X1, Y1);
    s.addColorStop(0, 'rgba(190,215,255,.09)'); s.addColorStop(0.3, 'rgba(190,215,255,.025)'); s.addColorStop(0.301, 'rgba(0,0,0,0)');
    g.fillStyle = s; g.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
    g.restore();

    // Standby instrument with its own battery
    g.save();
    g.beginPath(); g.rect(489, 1389, 135, 139); g.clip();
    horizon(g, 489, 1389, 135, 139, 557, 1452, pitch, bank, 2.2);
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(489, 1499, 135, 29);
    text(String(Math.round(kt)), 495, 1514, 25, WHITE, 'left'); text(String(Math.round(ft / 10) * 10), 619, 1514, 25, WHITE, 'right');
    g.restore();
  };
}

function horizon(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cx: number, cy: number, pitch: number, bank: number, deg: number) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.translate(cx, cy); g.rotate(-bank);
  const y0 = clamp(pitch * 180 / Math.PI, -85, 85) * deg;
  g.fillStyle = '#2f79ad'; g.fillRect(-400, y0 - 900, 800, 900);
  g.fillStyle = '#6a4425'; g.fillRect(-400, y0, 800, 900);
  g.strokeStyle = '#fff'; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(-400, y0); g.lineTo(400, y0);
  for (let p = -80; p <= 80; p += 10) {
    const yy = y0 - p * deg;
    if (p && Math.abs(yy) < h * 0.6) { g.moveTo(-w * 0.13, yy); g.lineTo(w * 0.13, yy); }
  }
  g.stroke();
  g.restore();
  g.strokeStyle = '#ffd23c'; g.lineWidth = 4.5;
  g.beginPath(); g.moveTo(cx - w * 0.3, cy); g.lineTo(cx - w * 0.12, cy); g.lineTo(cx, cy + w * 0.07); g.lineTo(cx + w * 0.12, cy); g.lineTo(cx + w * 0.3, cy); g.stroke();
}
