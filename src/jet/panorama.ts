import { MILE, kilopounds, pounds, pph } from '../ui/units';
import { FEET, KNOTS, clamp } from '../sim/flight';
import { readings } from './readings';
import { touch } from './touch';
import { BEARING } from '../world/air';
import type { Flight } from '../sim/flight';
import type { createTactical } from '../ui/tactical';
import type { DrawPanel, PanelSpec } from './cockpit';

/** The F-35 has no head-up display: the symbols are in the helmet, so they may appear anywhere above the cowl. */
export const PANORAMA: PanelSpec = {
  boresight: { x: 557, y: 500 }, windowBottom: 1100, screensBottom: 1545, focal: 0.95, wide: { top: 345, bottom: 1326 }, dials: { top: 980, bottom: 1540 }, rails: -112, lit: 'f35-lit.webp', screens: [[202, 990, 354, 319], [561, 990, 354, 319]],
  parts: { map: [202, 1030, 356, 279], fuel: [409, 990, 96, 40], state: [559, 1229, 89, 80] },
  few: { state: [559, 1229, 237, 80] },
  symbols: {
    chevrons: true,
    outline: [[-900, 0], [2016, 0], [2016, 1060], [1046, 1060], [1017, 915], [785, 800], [334, 800], [109, 915], [70, 1060], [-900, 1060]],
    left: 280, right: 834, top: 362, helmet: true,
  },
};

const WHITE = '#eef4f6', GREEN = '#59f08a', CYAN = '#5fd4f5', BLUE = '#4aa3ff', AMBER = '#ffc145', RED = '#ff5340', VIOLET = '#c3a2ff', LINE = '#40505c', DIM = '#8fa3b0';
/** Two units of 10 by 8 inches side by side. An inch-high strip on top; below it one portal of 10 by 7 and two of 5 by 7, each 5 by 5 over two small ones. */
const X0 = 202, X1 = 915, Y0 = 990, Y1 = 1309, BAR = 1030, MID = 558.5, THIRD = 737, SUB = 1229;

/** Kilograms a minute, measured from the tank. */
export function fuelFlow() {
  let fuel = 0, seen = 0, flow = 0;
  return (f: Flight) => {
    const now = performance.now(), gap = (now - seen) / 1000;
    if (f.fuel > fuel || gap > 1) { fuel = f.fuel; seen = now; } else if (gap > 0.2) {
      const rate = (fuel - f.fuel) / gap * 60;
      flow = flow ? flow + (rate - flow) * 0.3 : rate; fuel = f.fuel; seen = now;
    }
    return flow;
  };
}

type Write = (s: string, x: number, y: number, size: number, color?: string, align?: CanvasTextAlign) => void;

/** What is wrong, in a word or two, and whether it is dangerous */
function alarm(f: Flight): [string, boolean] {
  const low = f.lowFuel, danger = f.pullUp || f.stalling || low || f.wheelsForgotten || f.gearTooFast || f.tooFast;
  return [f.pullUp ? 'PULL UP' : f.stalling ? 'STALL' : f.wheelsForgotten ? 'GEAR UP' : f.gearTooFast ? 'GEAR SPEED' : f.tooFast ? 'OVERSPEED' : f.gearJammed ? 'GEAR FAIL' : low ? 'FUEL LOW' : f.afterburner > 0.05 ? 'AFTERBURNER' : f.controls.brake ? 'SPD BRK' : '', danger];
}

/** The F-35's screen: strip, tactical picture, flight and engine, in the sizes published for the real one. */
export function panoramaPanel(map: ReturnType<typeof createTactical>): DrawPanel {
  const burn = fuelFlow();
  return (g, f, small) => {
    const { pitch, bank, heading } = f.attitude();
    const kt = f.indicated * KNOTS, ft = f.altitude * FEET;
    const text: Write = (s, x, y, size, color = WHITE, align = 'center') => {
      g.font = `600 ${size}px Arial, sans-serif`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y);
    };
    g.textBaseline = 'middle';

    const flow = burn(f);

    g.save();
    g.beginPath(); g.roundRect(X0, Y0, X1 - X0, Y1 - Y0, 4); g.clip();
    g.fillStyle = '#04080b'; g.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
    g.drawImage(map.canvas, X0, BAR, MID - X0, Y1 - BAR);

    if (small) few(g, f, text, flow);
    else {
    // Strip: thrust, where 100 is full dry power and 150 the full burner, then fuel, wheels, warnings and the way home
    const thrust = Math.round(f.afterburner > 0 ? 100 + 50 * f.afterburner : Math.min(f.rpm / 0.92, 1) * 100);
    const y = (Y0 + BAR) / 2;
    g.fillStyle = '#0d151b'; g.fillRect(X0, Y0, X1 - X0, BAR - Y0);
    if (thrust > 100) {
      // The engine's box gets a striped edge while the burner is lit.
      g.strokeStyle = '#f2c21c'; g.lineWidth = 5; g.setLineDash([9, 7]); g.strokeRect(X0 + 4, Y0 + 4, 197, BAR - Y0 - 8); g.setLineDash([]);
    }
    g.fillStyle = '#1d2a33'; g.fillRect(X0 + 78, y - 8, 114, 16);
    g.fillStyle = thrust > 100 ? AMBER : GREEN; g.fillRect(X0 + 78, y - 8, 114 * thrust / 150, 16);
    g.fillStyle = WHITE; g.fillRect(X0 + 153, y - 11, 2, 22);
    text(`${thrust}%`, X0 + 70, y, 25, WHITE, 'right');
    const low = f.lowFuel;
    text(kilopounds(f.fuel), X0 + 296, y, 25, low ? RED : WHITE, 'right');

    g.fillStyle = '#1d2a33'; g.fillRect(X0 + 212, BAR - 8, 86, 4);
    g.fillStyle = low ? RED : VIOLET; g.fillRect(X0 + 212, BAR - 8, 86 * clamp(f.fuel / f.spec.fuel, 0, 1), 4);
    const moving = f.gear > 0.01 && f.gear < 0.99;
    for (const [dx, dy] of [[0, -8], [-11, 8], [11, 8]]) {
      g.beginPath(); g.arc(X0 + 331 + dx, y + dy, 6, 0, 7);
      if (f.gear > 0.99) { g.fillStyle = GREEN; g.fill(); } else { g.strokeStyle = moving ? AMBER : '#4a5a66'; g.lineWidth = 2.5; g.stroke(); }
    }
    const [warning, danger] = alarm(f);
    if (warning) {
      g.fillStyle = danger ? '#a01b12' : '#4a3506'; g.fillRect(MID + 5, Y0 + 5, THIRD - MID - 10, BAR - Y0 - 10);
      text(warning, (MID + THIRD) / 2, y, 20, danger ? '#fff' : AMBER);
    } else text('NO ADVISORIES', (MID + THIRD) / 2, y, 18, DIM);
    const h = Math.round(((heading + BEARING) * 180 / Math.PI + 360) % 360) || 360;
    text('R', THIRD + 10, y, 18, DIM, 'left'); text(f.heightAboveGround < 1500 ? String(Math.round(Math.max(0, f.heightAboveGround) * FEET / 10) * 10) : '----', THIRD + 92, y, 22, GREEN, 'right');
    text(`${String(h).padStart(3, '0')}°`, X1 - 12, y, 24, CYAN, 'right');

    const w = (X1 - MID) / 4;
    if (touch.page !== 'flight') page(g, f, text, flow);
    else {
    // Flight portal: horizon, heading on top, speed and height below
    const cx = (MID + THIRD) / 2, cy = (BAR + SUB) / 2 - 2;
    horizon(g, MID, BAR, THIRD - MID, SUB - BAR, cx, cy, pitch, bank, 3.1);
    g.save();
    g.strokeStyle = WHITE; g.lineWidth = 2.5; g.beginPath();
    for (const d of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
      const a = d * Math.PI / 180, r = 66, l = d % 30 ? 5 : 10;
      g.moveTo(cx + Math.sin(a) * r, cy - Math.cos(a) * r); g.lineTo(cx + Math.sin(a) * (r + l), cy - Math.cos(a) * (r + l));
    }
    g.stroke();
    const b = clamp(-bank, -1.15, 1.15);
    g.translate(cx, cy); g.rotate(b); g.fillStyle = '#ffd23c'; g.beginPath(); g.moveTo(0, -64); g.lineTo(6, -53); g.lineTo(-6, -53); g.fill();
    g.restore();
    g.fillStyle = 'rgba(4,8,11,.8)'; g.fillRect(MID, SUB - 32, THIRD - MID, 32);
    text(`${Math.round(kt)} kt`, MID + 9, SUB - 16, 23, WHITE, 'left'); text(`${Math.round(ft / 10) * 10}`, THIRD - 9, SUB - 16, 23, WHITE, 'right');

    // Engine portal
    const ex = (THIRD + X1) / 2, ey = BAR + 74, r = 56, from = Math.PI * 0.75, sweep = Math.PI * 1.5;
    g.lineWidth = 10; g.lineCap = 'butt';
    g.strokeStyle = '#1d2a33'; g.beginPath(); g.arc(ex, ey, r, from, from + sweep); g.stroke();
    g.strokeStyle = thrust > 100 ? AMBER : GREEN; g.beginPath(); g.arc(ex, ey, r, from, from + sweep * thrust / 150 + 0.001); g.stroke();
    g.strokeStyle = WHITE; g.lineWidth = 3;
    const m = from + sweep * 2 / 3; g.beginPath(); g.moveTo(ex + Math.cos(m) * 48, ey + Math.sin(m) * 48); g.lineTo(ex + Math.cos(m) * 65, ey + Math.sin(m) * 65); g.stroke();
    text(String(thrust), ex, ey - 6, 38); text('ETR', ex, ey + 27, 16, DIM);
    text('RPM', THIRD + 12, SUB - 43, 19, DIM, 'left'); text(`${Math.round(f.turns())}%`, X1 - 12, SUB - 43, 21, WHITE, 'right');
    text('PPH', THIRD + 12, SUB - 17, 19, DIM, 'left'); text(pph(flow), X1 - 12, SUB - 17, 21, VIOLET, 'right');

    // Four small portals
    const at = (i: number) => MID + w * (i + 0.5);
    text('GEAR', at(0), SUB + 13, 16, DIM); text(moving ? '...' : f.gear > 0.5 ? 'DOWN' : 'UP', at(0), SUB + 32, 21, moving ? AMBER : f.gear > 0.5 ? GREEN : WHITE);
    text('FLAPS', at(0), SUB + 51, 15, DIM); text(`${Math.round(f.flaps * 100)}%`, at(0), SUB + 69, 21, f.flaps > 0.01 ? GREEN : WHITE);
    text('G', MID + w + 10, SUB + 25, 20, DIM, 'left'); text(readings.load.toFixed(1), MID + w * 2 - 9, SUB + 25, 27, Math.abs(readings.load) > 7.5 ? AMBER : WHITE, 'right');
    text('M', MID + w + 10, SUB + 57, 20, DIM, 'left'); text(readings.mach.toFixed(2), MID + w * 2 - 8, SUB + 57, 25, f.mach > 1 ? CYAN : WHITE, 'right');
    // Fuel: how full the tanks are, and how many minutes that lasts at this rate
    const left = flow > 1 ? f.fuel / flow : 0;
    g.fillStyle = '#1d2a33'; g.fillRect(MID + w * 2 + 10, SUB + 11, 14, 58);
    const full = 58 * clamp(f.fuel / f.spec.fuel, 0, 1);
    g.fillStyle = low ? RED : VIOLET; g.fillRect(MID + w * 2 + 10, SUB + 69 - full, 14, full);
    text(left > 0 && left < 100 ? String(Math.round(left)) : '--', MID + w * 2 + 56, SUB + 32, 29, low ? RED : WHITE); text('min', MID + w * 2 + 56, SUB + 60, 17, DIM);
    surfaces(g, at(3), SUB + 41, f);
    }

    g.strokeStyle = LINE; g.lineWidth = 2.5;
    g.beginPath();
    for (const [a, b, c, d] of [[X0, BAR, X1, BAR], [X0 + 205, Y0, X0 + 205, BAR], [X0 + 305, Y0, X0 + 305, BAR], [THIRD, Y0, THIRD, touch.page === 'flight' ? Y1 : BAR], [THIRD + 100, Y0, THIRD + 100, BAR], ...(touch.page === 'flight' ? [[MID, SUB, X1, SUB], [MID + w, SUB, MID + w, Y1], [MID + w * 3, SUB, MID + w * 3, Y1]] : [])]) { g.moveTo(a, b); g.lineTo(c, d); }
    g.stroke();
    // Hash marks: blue on a portal that can grow, yellow on the one in use
    g.lineWidth = 3;
    for (const [a, b, c, d, color] of [[X0, BAR, MID, Y1, '#ffd23c'], ...(touch.page === 'flight' ? [[MID, BAR, THIRD, SUB, BLUE], [THIRD, BAR, X1, SUB, BLUE]] : [[MID, BAR, X1, Y1, BLUE]])] as [number, number, number, number, string][]) {
      g.strokeStyle = color; g.beginPath();
      for (const [x, y, sx, sy] of [[a, b, 1, 1], [c, b, -1, 1], [a, d, 1, -1], [c, d, -1, -1]]) { g.moveTo(x + sx * 4, y + sy * 15); g.lineTo(x + sx * 4, y + sy * 4); g.lineTo(x + sx * 15, y + sy * 4); }
      g.stroke();
    }
    }
    // Where a finger touched the glass, a ring spreads for a moment.
    const since = (performance.now() - touch.at) / 320;
    if (since < 1) { g.strokeStyle = `rgba(238,244,246,${(0.9 * (1 - since)).toFixed(2)})`; g.lineWidth = 4; g.beginPath(); g.arc(touch.x, touch.y, 14 + 34 * since, 0, 7); g.stroke(); }
    // The seam between the two units
    g.fillStyle = '#000'; g.fillRect(MID - 2, Y0, 4, Y1 - Y0);
    if (f.power < 1) { g.fillStyle = `rgba(3,6,8,${1 - f.power})`; g.fillRect(X0, Y0, X1 - X0, Y1 - Y0); }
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

/**
 * The same screen on a phone, where all of it is as wide as two thumbs: the same places, but only what is read in flight,
 * in figures about 11 pixels high.
 */
function few(g: CanvasRenderingContext2D, f: Flight, text: Write, flow: number) {
  const { pitch, bank, heading } = f.attitude(), y = (Y0 + BAR) / 2 + 1, low = f.lowFuel, moving = f.gear > 0.01 && f.gear < 0.99;
  const thrust = Math.round(f.afterburner > 0 ? 100 + 50 * f.afterburner : Math.min(f.rpm / 0.92, 1) * 100);
  g.fillStyle = '#0d151b'; g.fillRect(X0, Y0, X1 - X0, BAR - Y0);
  g.fillStyle = '#1d2a33'; g.fillRect(X0 + 98, y - 9, 96, 18);
  g.fillStyle = thrust > 100 ? AMBER : GREEN; g.fillRect(X0 + 98, y - 9, 96 * thrust / 150, 18);
  text(`${thrust}%`, X0 + 90, y, 34, WHITE, 'right');
  text(kilopounds(f.fuel), X0 + 296, y, 34, low ? RED : WHITE, 'right');
  for (const [dx, dy] of [[0, -9], [-12, 9], [12, 9]]) {
    g.beginPath(); g.arc(X0 + 331 + dx, y + dy, 7.5, 0, 7);
    if (f.gear > 0.99) { g.fillStyle = GREEN; g.fill(); } else { g.strokeStyle = moving ? AMBER : '#4a5a66'; g.lineWidth = 3; g.stroke(); }
  }
  const [warning, danger] = alarm(f);
  if (warning) {
    g.fillStyle = danger ? '#a01b12' : '#4a3506'; g.fillRect(MID + 4, Y0 + 3, X1 - MID - 8, BAR - Y0 - 6);
    text(warning, (MID + X1) / 2, y, 34, danger ? '#fff' : AMBER);
  } else {
    const h = Math.round(((heading + BEARING) * 180 / Math.PI + 360) % 360) || 360;
    text('HDG', MID + 14, y, 28, DIM, 'left'); text(`${String(h).padStart(3, '0')}°`, X1 - 12, y, 35, CYAN, 'right');
  }
  if (touch.page !== 'flight') {
    page(g, f, text, flow);
    g.strokeStyle = LINE; g.lineWidth = 3; g.beginPath();
    for (const [a, b, c, d] of [[X0, BAR, X1, BAR], [X0 + 205, Y0, X0 + 205, BAR], [X0 + 305, Y0, X0 + 305, BAR]]) { g.moveTo(a, b); g.lineTo(c, d); }
    g.stroke(); return;
  }
  horizon(g, MID, BAR, THIRD - MID, SUB - BAR, (MID + THIRD) / 2, (BAR + SUB) / 2 - 16, pitch, bank, 3.1);
  g.fillStyle = 'rgba(4,8,11,.8)'; g.fillRect(MID, SUB - 42, THIRD - MID, 42);
  const up = Math.round(f.altitude * FEET / 10) * 10, size = up < 10_000 ? 35 : 30;
  text(String(Math.round(f.indicated * KNOTS)), MID + 7, SUB - 20, size, WHITE, 'left'); text(String(up), THIRD - 7, SUB - 20, size, WHITE, 'right');
  const ex = (THIRD + X1) / 2, ey = BAR + 96, r = 72, from = Math.PI * 0.75, sweep = Math.PI * 1.5;
  g.lineWidth = 14; g.lineCap = 'butt'; g.strokeStyle = '#1d2a33'; g.beginPath(); g.arc(ex, ey, r, from, from + sweep); g.stroke();
  g.strokeStyle = thrust > 100 ? AMBER : GREEN; g.beginPath(); g.arc(ex, ey, r, from, from + sweep * thrust / 150 + 0.001); g.stroke();
  text(String(thrust), ex, ey, 54); text('ETR', ex, SUB - 23, 29, DIM);
  const w = (X1 - MID) / 3, at = (i: number) => MID + w * (i + 0.5);
  text('GEAR', at(0), SUB + 20, 26, DIM); text(moving ? '...' : f.gear > 0.5 ? 'DOWN' : 'UP', at(0), SUB + 54, 33, moving ? AMBER : f.gear > 0.5 ? GREEN : WHITE);
  text('FLAPS', at(1), SUB + 20, 26, DIM); text(`${Math.round(f.flaps * 100)}%`, at(1), SUB + 54, 36, f.flaps > 0.01 ? GREEN : WHITE);
  text('G', at(2), SUB + 20, 26, DIM); text(readings.load.toFixed(1), at(2), SUB + 54, 38, Math.abs(readings.load) > 7.5 ? AMBER : WHITE);
  g.strokeStyle = LINE; g.lineWidth = 3; g.beginPath();
  for (const [a, b, c, d] of [[X0, BAR, X1, BAR], [X0 + 205, Y0, X0 + 205, BAR], [X0 + 305, Y0, X0 + 305, BAR], [THIRD, BAR, THIRD, SUB], [MID, SUB, X1, SUB], [MID + w, SUB, MID + w, Y1], [MID + w * 2, SUB, MID + w * 2, Y1]]) { g.moveTo(a, b); g.lineTo(c, d); }
  g.stroke();
}

/** The right half when a touch has turned it: engine and fuel, or the weapons in the bays. Large enough for a phone. */
function page(g: CanvasRenderingContext2D, f: Flight, text: Write, flow: number) {
  const wide = X1 - MID, low = f.lowFuel;
  if (touch.page === 'stores') {
    const row = (Y1 - BAR) / Math.max(touch.stores.length, 3);
    touch.stores.forEach((s, i) => {
      const y = BAR + row * (i + 0.5), color = !s.left ? RED : s.left <= s.of / 4 ? AMBER : WHITE;
      text(s.name, MID + 14, y + 2, 30, DIM, 'left'); text(String(s.left), X1 - 14, y + 2, 44, color, 'right');
      // One mark for each, or a bar where there are too many to count
      const x = MID + 134, room = 128;
      if (s.of > 12) { g.fillStyle = '#1d2a33'; g.fillRect(x, y - 8, room, 16); g.fillStyle = color === WHITE ? GREEN : color; g.fillRect(x, y - 8, room * s.left / s.of, 16); }
      else for (let n = 0; n < s.of; n++) { g.fillStyle = n < s.left ? color === WHITE ? GREEN : color : '#1d2a33'; g.fillRect(x + n * room / s.of, y - 14, Math.min(room / s.of - 5, 14), 28); }
      if (i) { g.strokeStyle = LINE; g.lineWidth = 2; g.beginPath(); g.moveTo(MID, y - row / 2); g.lineTo(X1, y - row / 2); g.stroke(); }
    });
    return;
  }
  const thrust = Math.round(f.afterburner > 0 ? 100 + 50 * f.afterburner : Math.min(f.rpm / 0.92, 1) * 100), left = flow > 1 ? f.fuel / flow : 0, far = left * 60 * Math.hypot(f.vel.x, f.vel.z) / MILE;
  const cells: [string, string, string][] = [
    ['ETR %', String(thrust), thrust > 100 ? AMBER : GREEN], ['RPM %', String(Math.round(f.turns())), WHITE],
    ['FUEL lb', pounds(f.fuel), low ? RED : WHITE], ['FLOW PPH', pph(flow), VIOLET],
    // How long and how far the fuel lasts if nothing changes
    ['TIME min', left > 0 && left < 600 ? String(Math.round(left)) : '--', low ? RED : WHITE], ['RANGE NM', left > 0 && f.speed > 40 && far < 2700 ? String(Math.round(far / 10) * 10) : '--', CYAN],
  ];
  const w = wide / 2, h = (Y1 - BAR) / 3;
  cells.forEach(([name, value, color], i) => { const x = MID + w * (i % 2 + 0.5), y = BAR + h * Math.floor(i / 2); text(name, x, y + 23, 25, DIM); text(value, x, y + 61, 46, color); });
  g.strokeStyle = LINE; g.lineWidth = 2.5; g.beginPath();
  for (const [a, b, c, d] of [[MID + w, BAR, MID + w, Y1], [MID, BAR + h, X1, BAR + h], [MID, BAR + 2 * h, X1, BAR + 2 * h]]) { g.moveTo(a, b); g.lineTo(c, d); }
  g.stroke();
}

/** The jet from above. A bar by each moving surface shows which way it is turned, and how far. */
function surfaces(g: CanvasRenderingContext2D, x: number, y: number, f: Flight) {
  g.save();
  g.translate(x, y); g.scale(1.12, 1.12);
  g.fillStyle = '#24323c'; g.strokeStyle = '#6d818f'; g.lineWidth = 1.6;
  g.beginPath();
  [[0, -32], [4, -20], [8, -10], [30, 6], [30, 11], [9, 14], [19, 25], [18, 29], [6, 26]].forEach(([a, b], i) => { if (i) g.lineTo(a, b); else g.moveTo(a, b); });
  [[6, 26], [18, 29], [19, 25], [9, 14], [30, 11], [30, 6], [8, -10], [4, -20]].forEach(([a, b]) => g.lineTo(-a, b));
  g.closePath(); g.fill(); g.stroke();
  const s = f.surfaces;
  g.fillStyle = '#59f08a';
  const bar = (at: number, from: number, turn: number, w: number) => { const l = clamp(turn * 34, -12, 12); g.fillRect(at - w / 2, from + Math.min(0, l) - 1, w, Math.abs(l) + 2); };
  bar(-20, 13, s.flap + s.aileron, 11); bar(20, 13, s.flap - s.aileron, 11);
  bar(-13, 27, s.elevator, 9); bar(13, 27, s.elevator, 9);
  g.restore();
}

export function horizon(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cx: number, cy: number, pitch: number, bank: number, deg: number) {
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
