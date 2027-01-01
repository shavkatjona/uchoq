import { kilopounds, pounds, pph } from '../ui/units';
import { clamp, type Flight } from '../sim/flight';
import { readings } from './readings';
import type { DrawPanel, PanelSpec } from './cockpit';
import { fuelFlow, horizon } from './panorama';

/** The F-22: head-up display on one curved glass, keypad below it, two small screens, one large with a smaller one on each side and below. No canopy bow. */
export const RAPTOR: PanelSpec = {
  boresight: { x: 557, y: 625 }, windowBottom: 1150, screensBottom: 1700, focal: 1.2375, wide: { top: 425, bottom: 1425 }, dials: { top: 960, bottom: 1680 }, rails: 0, lit: 'f22-lit.webp', screens: [[556, 966, 100, 97], [304, 1064, 112, 88], [700, 1064, 112, 88], [447, 1184, 222, 223], [226, 1215, 173, 173], [717, 1215, 174, 173], [471, 1499, 174, 175]], sides: '44%', glass: '19.5%',
  parts: { map: [447, 1185, 221, 221], fuel: [471, 1500, 173, 173], state: [718, 1215, 172, 172] },
  symbols: {
    // As wide as tools/glass22.py makes the glass
    outline: [[258, 515], [310, 489], [400, 470], [500, 462], [614, 462], [714, 470], [804, 489], [856, 515], [862, 540], [853, 905], [261, 905], [252, 540]],
    left: 296, right: 818, top: 474, helmet: false,
  },
};

const WHITE = '#eef2ee', DIM = '#8fa3a0', LINE = '#33464a', GREEN = '#4dff88', AMBER = '#ffc145', RED = '#ff5340', BLUE = '#62b8ff';
type G = CanvasRenderingContext2D;

/** Everything the jet has to say, the worst first: warnings, cautions, advisories */
export function messages(f: Flight): [string, 'warning' | 'caution' | 'advisory'][] {
  const list: [string, 'warning' | 'caution' | 'advisory'][] = [];
  if (f.pullUp) list.push(['PULL UP', 'warning']);
  if (f.flameout || f.starved) list.push(['ENG FAIL', 'warning']);
  if (f.stalling) list.push(['STALL', 'warning']);
  if (f.wheelsForgotten) list.push(['GEAR UP', 'warning']);
  if (f.tooFast) list.push(['OVRSPD', 'warning']);
  if (f.gearJammed) list.push(['GEAR', 'caution']); else if (f.gearTooFast) list.push(['GEAR SPD', 'caution']);
  if (f.lowFuel) list.push(['FUEL LO', 'caution']);
  if (f.controls.brake && !f.onGround) list.push(['SPD BRK', 'advisory']);
  return list;
}

export function raptorPanel(map: HTMLCanvasElement): DrawPanel {
  const burn = fuelFlow();
  return (g, f, few) => {
    const { pitch, bank, heading } = f.attitude();
    const flow = burn(f), low = f.lowFuel, moving = f.gear > 0.01 && f.gear < 0.99;
    const text = (s: string, x: number, y: number, size: number, color = WHITE, align: CanvasTextAlign = 'center') => {
      g.font = `700 ${size}px Arial, sans-serif`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y);
    };
    const screen = (x: number, y: number, w: number, h: number, inside: () => void) => {
      g.save();
      g.beginPath(); g.rect(x, y, w, h); g.clip();
      g.fillStyle = '#04080a'; g.fillRect(x, y, w, h);
      if (f.power > 0) inside();
      if (f.power < 1) { g.fillStyle = `rgba(4,7,9,${1 - f.power})`; g.fillRect(x, y, w, h); }
      const s = g.createLinearGradient(x, y, x + w, y + h);
      s.addColorStop(0, 'rgba(200,220,255,.09)'); s.addColorStop(0.35, 'rgba(200,220,255,.03)'); s.addColorStop(0.36, 'rgba(0,0,0,0)');
      g.fillStyle = s; g.fillRect(x, y, w, h);
      g.restore();
    };
    g.textBaseline = 'middle'; g.lineCap = 'butt';

    // Window of the keypad: load and speed against sound
    screen(556, 966, 100, 97, () => {
      text('G', 564, 990, 19, DIM, 'left'); text(readings.load.toFixed(1), 648, 990, 33, Math.abs(readings.load) > 8 ? AMBER : GREEN, 'right');
      g.fillStyle = LINE; g.fillRect(560, 1013, 92, 2);
      text('M', 564, 1039, 19, DIM, 'left'); text(readings.mach.toFixed(2), 648, 1039, 33, GREEN, 'right');
    });

    // Two small screens beside it. Left: the standby flight group, a small horizon of its own with speed and height. Right: what is wrong, all of it at once; else the fuel.
    // That these screens show just this, twelve messages at most, is known (oocities.org/southbeach/bay/8200/Cockpit.htm); which side shows what, and the names, are by judgement.
    screen(304, 1064, 112, 88, () => {
      horizon(g, 304, 1064, 112, 88, 360, 1097, pitch, bank, 1.1);
      g.fillStyle = 'rgba(3,7,9,.86)'; g.fillRect(304, 1123, 112, 29);
      const size = few ? 25 : 22; text(String(Math.round(readings.kt)), 308, 1139, size, f.tooFast || f.stalling ? RED : WHITE, 'left'); text(String(Math.round(readings.ft / 10) * 10), 412, 1139, size, WHITE, 'right');
    });
    screen(700, 1064, 112, 88, () => {
      const list = messages(f);
      if (!list.length) {
        text('FUEL', 708, 1081, 19, DIM, 'left'); text(kilopounds(f.fuel), 756, 1111, 38, WHITE);
        g.fillStyle = LINE; g.fillRect(708, 1136, 96, 8); g.fillStyle = GREEN; g.fillRect(708, 1136, 96 * clamp(f.fuel / f.spec.fuel, 0, 1), 8);
        return;
      }
      const shown = list.slice(0, few ? 3 : 4), tall = few ? 29 : 22, flash = performance.now() % 500 < 320;
      shown.forEach(([name, kind], i) => {
        const y = 1064 + tall * i;
        if (kind === 'warning') { g.fillStyle = flash ? '#a31c0e' : '#4a0d06'; g.fillRect(700, y, 112, tall - 1); }
        text(name, 705, y + tall / 2 + 1, few ? 23 : 18, kind === 'warning' ? '#fff' : kind === 'caution' ? AMBER : GREEN, 'left');
      });
    });

    // Large screen: the land below, the jet in the middle, the way to the runway and how far it is
    screen(447, 1184, 222, 223, () => g.drawImage(map, 447, 1184, 222, 223));

    // Left: artificial horizon under a rose that shows the runway
    screen(226, 1215, 173, 173, () => {
      const cx = 312, cy = 1301;
      horizon(g, 226, 1215, 173, 173, cx, cy, pitch, bank, 2.1);
      g.strokeStyle = AMBER; g.lineWidth = 4; g.beginPath(); g.moveTo(cx - 46, cy); g.lineTo(cx - 16, cy); g.lineTo(cx - 16, cy + 8); g.moveTo(cx + 46, cy); g.lineTo(cx + 16, cy); g.lineTo(cx + 16, cy + 8); g.stroke();
      if (Math.hypot(f.pos.x, f.pos.z) > 300) {
        g.save(); g.translate(cx, cy); g.rotate(Math.atan2(-f.pos.x, f.pos.z) - heading);
        g.fillStyle = GREEN; g.beginPath(); g.moveTo(0, -80); g.lineTo(9, -63); g.lineTo(-9, -63); g.fill(); g.restore();
      }
    });

    // Right: the jet from above with its wheels, flaps, brake and burner
    screen(717, 1215, 174, 173, () => {
      if (few) {
        // On an upright phone the lower screen lies behind the buttons and this one is a thumb wide: what it has to say in four large lines
        const row = (i: number, name: string, value: string, color: string) => { const y = 1237 + 43.2 * i; text(name, 724, y + 1, 21, DIM, 'left'); text(value, 885, y, 32, color, 'right'); if (i) { g.fillStyle = LINE; g.fillRect(722, y - 22, 164, 2); } };
        row(0, 'FUEL', kilopounds(f.fuel), low ? RED : WHITE);
        row(1, f.afterburner > 0.05 ? 'AB' : 'RPM', String(Math.round(60 + 40 * f.rpm)), f.afterburner > 0.05 ? AMBER : WHITE);
        row(2, 'GEAR', moving ? '...' : f.gear > 0.5 ? 'DN' : 'UP', moving ? AMBER : f.gear > 0.5 ? GREEN : WHITE);
        if (f.controls.brake) row(3, 'BRK', 'ON', AMBER); else row(3, 'FLAP', `${Math.round(f.flaps * 100)}%`, f.flaps > 0.01 ? GREEN : WHITE);
        return;
      }
      g.save(); g.translate(804, 1272); g.scale(0.62, 0.62); shape(g); g.fillStyle = '#12262e'; g.fill(); g.strokeStyle = BLUE; g.lineWidth = 3; g.stroke();
      if (f.afterburner > 0.05) { g.fillStyle = AMBER; for (const x of [-8, 8]) { g.beginPath(); g.moveTo(x - 5, 66); g.lineTo(x + 5, 66); g.lineTo(x, 72 + 14 * f.afterburner); g.fill(); } }
      g.restore();
      if (f.controls.brake) text('SPD BRK', 725, 1228, 15, AMBER, 'left');
      if (f.afterburner > 0.05) text('AB', 883, 1228, 15, AMBER, 'right');
      text('GEAR', 725, 1341, 15, DIM, 'left'); text(moving ? '...' : f.gear > 0.5 ? 'DOWN' : 'UP', 725, 1366, 22, moving ? AMBER : f.gear > 0.5 ? GREEN : DIM, 'left');
      text('FLAPS', 883, 1341, 15, DIM, 'right'); text(`${Math.round(f.flaps * 100)}%`, 883, 1366, 22, f.flaps > 0.01 ? GREEN : DIM, 'right');
    });

    // Below: both engines and the fuel
    screen(471, 1499, 174, 175, () => {
      const rpm = Math.round(60 + 40 * f.rpm), lit = f.afterburner > 0.05;
      for (const cx of [514, 602]) {
        g.lineWidth = 7; g.strokeStyle = LINE; g.beginPath(); g.arc(cx, 1540, 30, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
        g.strokeStyle = lit ? AMBER : GREEN; g.beginPath(); g.arc(cx, 1540, 30, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * clamp(f.rpm * 0.8 + 0.2, 0, 1))); g.stroke();
        text(String(rpm), cx, 1541, 23, lit ? AMBER : WHITE);
      }
      text('RPM', 558, 1564, 14, DIM);
      text('FUEL', 479, 1590, 15, DIM, 'left'); text(`${pounds(f.fuel)} lb`, 637, 1590, 23, low ? RED : WHITE, 'right');
      g.fillStyle = LINE; g.fillRect(479, 1606, 158, 9); g.fillStyle = low ? RED : GREEN; g.fillRect(479, 1606, 158 * clamp(f.fuel / f.spec.fuel, 0, 1), 9);
      const left = flow > 1 ? f.fuel / flow : 0;
      text('PPH', 479, 1633, 15, DIM, 'left'); text(pph(flow), 637, 1633, 20, WHITE, 'right');
      text('min', 479, 1658, 15, DIM, 'left'); text(left > 0 && left < 100 ? String(Math.round(left)) : '--', 637, 1658, 20, low ? RED : WHITE, 'right');
    });
  };
}

/** The F-22 from above, about 150 units long. */
function shape(g: G) {
  const half = [[0, -76], [4, -62], [7, -42], [16, -32], [17, -24], [54, 27], [49, 37], [18, 45], [35, 58], [34, 68], [26, 71], [15, 62], [9, 57], [0, 60]];
  g.beginPath();
  half.forEach(([x, y], i) => { if (i) g.lineTo(x, y); else g.moveTo(x, y); });
  half.reverse().forEach(([x, y]) => g.lineTo(-x, y));
  g.closePath();
}
