import { miles, pounds, pph } from '../ui/units';
import { FEET, KNOTS, clamp, type Flight } from '../sim/flight';
import { readings } from './readings';
import { messages } from './messages';
import { touch } from './touch';
import { BEARING } from '../world/air';
import type { DrawPanel, PanelSpec } from './cockpit';
import { fuelFlow, horizon } from './panorama';

/** The F/A-18E: head-up display on glass, touch panel below it, a square screen on each side, engine screen, colour map and four spare dials. */
export const HORNET: PanelSpec = {
  boresight: { x: 557, y: 625 }, windowBottom: 1150, screensBottom: 1738, focal: 1.2375, wide: { top: 425, bottom: 1425 }, dials: { top: 775, bottom: 1705 }, rails: 0, mirrors: true, lit: 'f18-lit.webp', screens: [[437, 1032, 244, 205], [139, 1117, 214, 213], [764, 1117, 220, 213], [205, 1444, 166, 139], [442, 1461, 235, 233]], sides: '44%',
  parts: { map: [442, 1461, 235, 233], fuel: [205, 1444, 166, 139], state: [139, 1117, 214, 213] },
  raise: 72,
  symbols: {
    sight: true,
    outline: [[436, 476], [683, 476], [784, 566], [768, 640], [742, 890], [590, 890], [588, 854], [528, 854], [526, 890], [374, 890], [350, 640], [332, 566]],
    left: 354, right: 762, top: 470, helmet: false, peak: true, bent: true,
  },
};

/** Nothing under the wings and the wheels in: then the left screen shows the flight controls by itself */
export const clean = (f: Flight) => !f.controls.gearDown && !f.onGround && f.stores === 0;

const DEG = 180 / Math.PI;
/** Where each pair of surfaces stands, left and right, in whole degrees, as the model outside moves them. Positive: trailing edge down, the leading edge too; rudders: to the right. */
export function deflections(f: Flight): [name: string, left: number, right: number][] {
  const { slat, flap, aileron, elevator, rudder } = f.surfaces, low = Math.max(f.spec.droop ?? 0, 0.36), d = (v: number) => Math.round(v * DEG) || 0;
  const pair = (at: (sign: number) => number): [number, number] => [d(at(-1)), d(at(1))];
  return [
    ['LEF', ...pair(() => Math.min(f.spec.lead, slat + f.against * 0.2))],
    ['TEF', ...pair((s) => Math.min(low, flap - s * aileron * 0.7 + f.against * 0.5))],
    ['AIL', ...pair((s) => Math.min(low, flap * (0.6 + 0.4 * f.flaps) - s * aileron - f.against * 0.6))],
    ['RUD', ...pair((s) => rudder + s * f.against * 0.45)],
    ['STAB', ...pair((s) => elevator - s * aileron * 0.35)],
  ];
}

const GREEN = '#5dff8c', DIM = '#2f9152', LINE = '#1f6b3b', AMBER = '#ffc145', RED = '#ff5340', WHITE = '#f0efe6';
type G = CanvasRenderingContext2D;

export function hornetPanel(map: HTMLCanvasElement): DrawPanel {
  const burn = fuelFlow();
  let wheels = false, held = 0, angles: ReturnType<typeof deflections> = [];
  return (g, f) => {
    const { pitch, bank, heading } = f.attitude();
    const kt = Math.max(f.indicated * KNOTS, f.spec.leastShown ?? 0), ft = f.altitude * FEET, course = heading + BEARING;
    const degrees = String(Math.round((course * 180 / Math.PI + 360) % 360) || 360).padStart(3, '0');
    const flow = burn(f), low = f.lowFuel, moving = f.gear > 0.01 && f.gear < 0.99;
    const text = (s: string, x: number, y: number, size: number, color = GREEN, align: CanvasTextAlign = 'center') => {
      g.font = `700 ${size}px Arial, sans-serif`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y);
    };
    const screen = (x: number, y: number, w: number, h: number, r: number, inside: () => void) => {
      g.save();
      g.beginPath(); g.roundRect(x, y, w, h, r); g.clip();
      g.fillStyle = '#040a07'; g.fillRect(x, y, w, h);
      if (f.power > 0) inside();
      if (f.power < 1) { g.fillStyle = `rgba(4,8,6,${1 - f.power})`; g.fillRect(x, y, w, h); }
      const s = g.createLinearGradient(x, y, x + w, y + h);
      s.addColorStop(0, 'rgba(200,220,255,.10)'); s.addColorStop(0.35, 'rgba(200,220,255,.03)'); s.addColorStop(0.36, 'rgba(0,0,0,0)');
      g.fillStyle = s; g.fillRect(x, y, w, h);
      g.restore();
    };
    g.textBaseline = 'middle'; g.lineCap = 'butt';

    // Lamps beside the head-up display, wheels out: a V when too slow, a ring when right, a roof when too fast
    if (f.controls.gearDown && !f.onGround) {
      const off = (f.alpha - f.spec.approach.angle) * 180 / Math.PI;
      g.lineWidth = 3.5;
      if (off > 1) { g.strokeStyle = '#46ff7e'; g.beginPath(); g.moveTo(316, 786); g.lineTo(323, 798); g.lineTo(330, 786); g.stroke(); }
      if (Math.abs(off) < 2) { g.strokeStyle = '#ffb52e'; g.beginPath(); g.arc(323, 817, 6.5, 0, 7); g.stroke(); }
      if (off < -1) { g.strokeStyle = '#ff4a36'; g.beginPath(); g.moveTo(316, 848); g.lineTo(323, 836); g.lineTo(330, 848); g.stroke(); }
    }

    // Two square lamps on the cowl: red for danger, amber for care
    const danger = f.pullUp || f.stalling || f.wheelsForgotten || f.gearTooFast || f.tooFast;
    if ((danger && performance.now() % 500 < 320) || low || f.gearJammed) for (const x of [246, 839]) {
      g.save(); g.shadowColor = g.fillStyle = danger ? '#ff3a28' : '#ffb52e'; g.shadowBlur = 26 * g.getTransform().a;
      g.beginPath(); g.roundRect(x, 995, 32, 31, 3); g.fill(); g.restore();
    }

    // Touch panel: what the pilot reads most, in big figures
    screen(437, 1032, 244, 205, 3, () => {
      const cell = (x: number, y: number, w: number, label: string, value: string, color = GREEN) => {
        g.strokeStyle = LINE; g.lineWidth = 2; g.strokeRect(x + 4, y + 4, w - 8, 60);
        text(label, x + 13, y + 17, 17, DIM, 'left'); text(value, x + w - 13, y + 43, value.length > 5 ? 28 : 34, color, 'right');
      };
      cell(437, 1032, 122, 'AIRSPEED', String(Math.round(kt)), f.tooFast || f.stalling ? RED : GREEN);
      cell(559, 1032, 122, 'ALTITUDE', String(Math.round(ft / 10) * 10));
      cell(437, 1100, 122, 'HEADING', degrees);
      const up = Math.round(f.vel.y * FEET * 60 / 100) * 100;
      cell(559, 1100, 122, 'VERT SPD', `${up > 0 ? '+' : ''}${up}`);
      cell(437, 1168, 122, 'FUEL', pounds(f.fuel), low ? RED : GREEN);
      cell(559, 1168, 122, 'LOAD (G)', readings.load.toFixed(1), Math.abs(readings.load) > 7 ? AMBER : GREEN);
    });

    // Left: the flight control page, and with something under the wings or the wheels out the jet from above with its bombs, wheels and flaps.
    // The page shows how far each surface is turned, a box for each channel of its servo valves (crossed out when it fails: none fails here) and the load
    // limit (aerofly.com/aircraft-tutorials/f18, forum.dcs.world/topic/178092). Where each thing stands and the arrows are from memory.
    if (f.controls.gearDown !== wheels) { wheels = f.controls.gearDown; touch.controls = null; }
    screen(139, 1117, 214, 213, 12, () => {
      if (touch.controls ?? clean(f)) {
        const now = performance.now(); if (now - held > 140 || now < held || !angles.length) { held = now; angles = deflections(f); }
        angles.forEach(([name, left, right], i) => {
          const y = 1138 + i * 33;
          text(name, 246, y, 18, DIM);
          for (const [v, side] of [[left, -1], [right, 1]] as const) {
            const x = 246 + side * 53;
            text(String(Math.abs(v)), x + (v ? 7 : 0), y, 27);
            // The arrow says which way the trailing edge went
            if (v) {
              g.save(); g.translate(x + 7 - (Math.abs(v) > 9 ? 25 : 18), y); g.rotate(name === 'RUD' ? Math.sign(v) * Math.PI / 2 : v > 0 ? Math.PI : 0);
              g.fillStyle = GREEN; g.beginPath(); g.moveTo(0, -8); g.lineTo(5.5, 5); g.lineTo(-5.5, 5); g.fill(); g.restore();
            }
            // Four channels move the flaps and the tail, two the rest
            const n = name === 'LEF' || name === 'AIL' || name === 'RUD' ? 2 : 4;
            g.strokeStyle = LINE; g.lineWidth = 2;
            for (let c = 0; c < n; c++) g.strokeRect(246 + side * 93 - 7 + (n === 4 ? (c % 2) * 9 - 4.5 : 0), y - 11 + (n === 4 ? c >> 1 : c) * 11, n === 4 ? 9 : 14, 11);
          }
        });
        // Cautions and advisories stand there, once there are any
        if (!f.controls.brake && f.afterburner <= 0.05 && !messages(f).some(([name, kind]) => kind === 'caution' || name === 'ENG FAIL')) text(`G-LIM ${f.spec.maxLoad.toFixed(1)} G`, 246, 1306, 21);
      } else {
        outline(g, 246, 1188, f);
        text('GEAR', 151, 1262, 19, DIM, 'left'); text(moving ? '...' : f.gear > 0.5 ? 'DOWN' : 'UP', 151, 1290, 27, moving ? AMBER : f.gear > 0.5 ? GREEN : DIM, 'left');
        text('FLAPS', 341, 1262, 19, DIM, 'right'); text(`${Math.round(f.flaps * 100)}%`, 341, 1290, 27, f.flaps > 0.01 ? GREEN : DIM, 'right');
      }
      // Cautions in large letters and one line of advisories cover the lower part of this screen, whatever it shows (forum.dcs.world/topic/208521); size and words by judgement.
      // What is dangerous at once has the red lamps and the head-up display instead.
      const cautions = messages(f).filter(([name, kind]) => kind === 'caution' || name === 'ENG FAIL').map(([name]) => name).slice(0, 3);
      const advisories = [f.controls.brake ? 'SPD BRK' : '', f.afterburner > 0.05 ? 'AB' : ''].filter(Boolean).join(',');
      if (advisories) { g.fillStyle = '#040a07'; g.fillRect(139, 1311, 214, 19); text(`ADV-${advisories}`, 149, 1320, 19, GREEN, 'left'); }
      cautions.forEach((name, i) => { const y = 1278 - 33 * (cautions.length - 1 - i); g.fillStyle = '#040a07'; g.fillRect(139, y, 214, 33); text(name, 149, y + 17, 31, AMBER, 'left'); });
    });

    // Right: where the runway lies. The rose turns, up is where the nose points.
    screen(764, 1117, 220, 213, 12, () => {
      const cx = 874, cy = 1227, r = 74;
      g.save(); g.translate(cx, cy); g.rotate(-course);
      g.strokeStyle = GREEN; g.fillStyle = GREEN; g.lineWidth = 2.5; g.textAlign = 'center'; g.font = '700 23px Arial, sans-serif';
      for (let i = 0; i < 36; i++) {
        g.beginPath(); g.moveTo(0, -r); g.lineTo(0, -r + (i % 3 ? 6 : 11)); g.stroke();
        if (i % 9 === 0) g.fillText(['N', 'E', 'S', 'W'][i / 9], 0, -r + 26);
        g.rotate(Math.PI / 18);
      }
      g.restore();
      const far = Math.hypot(f.pos.x, f.pos.z), turn = Math.atan2(-f.pos.x, f.pos.z) - heading;
      if (far > 300) {
        g.save(); g.translate(cx, cy); g.rotate(turn);
        g.fillStyle = AMBER; g.beginPath(); g.moveTo(0, -r - 17); g.lineTo(9, -r - 2); g.lineTo(-9, -r - 2); g.fill(); g.restore();
      }
      g.save(); g.translate(cx, cy); g.scale(0.32, 0.32); shape(g); g.fillStyle = GREEN; g.fill(); g.restore();
      text(degrees, 772, 1134, 23, GREEN, 'left');
      text(`${miles(far)} NM`, 978, 1314, 23, AMBER, 'right');
    });

    // Engines and fuel
    screen(205, 1444, 166, 139, 3, () => {
      text(pounds(f.fuel), 306, 1463, 32, low ? RED : GREEN, 'right'); text('lb', 312, 1466, 20, DIM, 'left');
      g.fillStyle = '#12321f'; g.fillRect(213, 1484, 150, 11); g.fillStyle = low ? RED : GREEN; g.fillRect(213, 1484, 150 * clamp(f.fuel / f.spec.fuel, 0, 1), 11);
      const rpm = String(Math.round(60 + 40 * f.rpm)), color = f.afterburner > 0.05 ? AMBER : GREEN;
      text('RPM', 288, 1514, 18, DIM); text(rpm, 236, 1514, 27, color); text(rpm, 340, 1514, 27, color);
      text('PPH', 213, 1543, 18, DIM, 'left'); text(pph(flow), 363, 1543, 25, GREEN, 'right');
      const left = flow > 1 ? f.fuel / flow : 0;
      text('min', 213, 1569, 18, DIM, 'left'); text(left > 0 && left < 100 ? String(Math.round(left)) : '--', 363, 1569, 25, low ? RED : GREEN, 'right');
    });

    // Lamps of the three wheels, flaps and brake in the narrow windows
    const wheel = moving ? AMBER : f.gear > 0.5 ? '#46ff7e' : '#17301f';
    g.fillStyle = wheel; for (const [x, y] of [[150, 1448], [141, 1466], [159, 1466]]) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
    g.fillStyle = f.flaps > 0.01 ? '#46ff7e' : '#17301f'; g.fillRect(137, 1508, 26, 12);
    g.fillStyle = f.controls.brake ? AMBER : '#2c2413'; g.fillRect(137, 1575, 26, 16);

    // Colour map
    screen(442, 1461, 235, 233, 12, () => g.drawImage(map, 442, 1461, 235, 233));

    // Spare dials, which work without the screens
    g.save(); g.beginPath(); g.arc(800, 1470, 46, 0, 7); g.clip();
    horizon(g, 754, 1424, 92, 92, 800, 1470, pitch, bank, 1.6); g.restore();
    glass(g, 800, 1470);
    dial(g, 920, 1470, ['0', '2', '4', '6', '8'], clamp(readings.kt / 1000, 0, 1)); text('kt', 920, 1489, 15, DIM);
    dial(g, 800, 1588, ['0', '2', '4', '6', '8'], (readings.ft % 1000) / 1000, readings.ft / 10_000); text('ft', 800, 1607, 15, DIM);
    dial(g, 920, 1587, ['0', '2', '4', '6', '4', '2'], clamp(readings.fpm / 12_000, -0.5, 0.5), undefined, -0.25); text('±', 920, 1606, 17, DIM);
  };
}

/** Round face with figures; hands are given in turns from the zero mark, which sits `from` turns past the top. */
function dial(g: G, x: number, y: number, marks: string[], long: number, short?: number, from = 0) {
  g.save(); g.translate(x, y);
  g.strokeStyle = g.fillStyle = WHITE; g.font = '700 15px Arial, sans-serif'; g.textAlign = 'center';
  marks.forEach((m, i) => {
    const a = (i / marks.length + from) * Math.PI * 2, s = Math.sin(a), c = -Math.cos(a);
    g.lineWidth = 2.5; g.beginPath(); g.moveTo(s * 45, c * 45); g.lineTo(s * 39, c * 39); g.stroke();
    g.fillText(m, s * 29, c * 29 + 1);
  });
  const hand = (turn: number, l: number, w: number) => { g.save(); g.rotate((turn + from) * Math.PI * 2); g.beginPath(); g.moveTo(-w, 9); g.lineTo(-w, -l + 7); g.lineTo(0, -l); g.lineTo(w, -l + 7); g.lineTo(w, 9); g.fill(); g.restore(); };
  if (short !== undefined) hand(short, 25, 3.5);
  hand(long, 40, 2);
  g.fillStyle = '#26282b'; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill();
  g.restore();
  glass(g, x, y);
}

function glass(g: G, x: number, y: number) {
  const s = g.createLinearGradient(x - 46, y - 46, x + 23, y + 46);
  s.addColorStop(0, 'rgba(255,255,255,.15)'); s.addColorStop(0.42, 'rgba(255,255,255,.02)'); s.addColorStop(1, 'rgba(0,0,0,.25)');
  g.fillStyle = s; g.beginPath(); g.arc(x, y, 46, 0, 7); g.fill();
}

/** The Super Hornet from above, about 150 units long. */
function shape(g: G) {
  const half = [[0, -76], [5, -60], [8, -38], [20, -8], [50, 14], [52, 27], [19, 29], [18, 38], [36, 54], [36, 62], [12, 60], [10, 68], [0, 66]];
  g.beginPath();
  half.forEach(([x, y], i) => { if (i) g.lineTo(x, y); else g.moveTo(x, y); });
  half.reverse().forEach(([x, y]) => g.lineTo(-x, y));
  g.closePath();
}

function outline(g: G, x: number, y: number, f: Flight) {
  g.save(); g.translate(x, y); g.scale(0.95, 0.95);
  shape(g); g.fillStyle = '#0c2415'; g.fill(); g.strokeStyle = GREEN; g.lineWidth = 2.5; g.stroke();
  // Bombs still under the wings
  g.fillStyle = AMBER;
  for (let i = 0; i < f.stores; i++) { g.beginPath(); g.roundRect((i % 2 ? 1 : -1) * (30 + 12 * Math.floor(i / 2)) - 4, 2, 8, 26, 4); g.fill(); }
  g.restore();
}
