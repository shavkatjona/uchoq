import { say } from '../words';
import { miles, range } from './units';
import { Quaternion, Vector3, type PerspectiveCamera } from 'three';
import { clamp, FEET, GEAR_LENGTH, KNOTS, type Flight } from '../sim/flight';
import { PEAK_FROM, readings } from '../jet/readings';
import { RUNWAY, inbound } from '../sim/terrain-height';
import { LOW, type Low } from '../sim/low';
import { FOES, REACH, CONE, type Duel } from '../sim/duel';
import type { Gun } from '../sim/gun';
import { RANGE, type Range } from '../sim/range';
import { floor, middle, RUN } from '../sim/gorge';
import type { Strike } from '../sim/strike';
import type { Meet } from '../sim/meet';
import { RACE, type Race } from '../sim/race';
import { HOOD, type View } from '../jet/cockpit';
import { BEARING, WEATHER } from '../world/air';

const DEG = Math.PI / 180;
/** The green of the symbols and its dark edge: deeper over snow, where the pale one would be lost */
const GREEN = { usual: ['#62ff9c', '#00240e', 4], snow: ['#4dff8e', '#001c0b', 5], /** In the dark they only add light: a faint glow, no dark edge that would put out the lamps of the runway behind them. */ night: ['#62ff9c', 'rgba(70,255,140,.3)', 3] } as const;
/** All symbols turn to this while a missile comes. */
const DANGER = ['#ff8168', '#3a0600', 5] as const;

/** Read-outs beside the green symbols: white words on dark glass, so that snow does not swallow them */
const WORDS = '"Barlow Semi Condensed","Roboto Condensed","Arial Narrow",Arial,sans-serif';
const INK = '#f1f4f5', DIM = '#aeb9c0', AMBER = '#ffb53d', RED = '#ff6a4a', OK = '#5be39a';
type Cell = { name: string; value: string; unit?: string; more?: string; color?: string };
const minutes = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** From where to where a glass reaches at one height: it narrows towards the hood */
export function across(outline: [number, number][], y: number): [number, number] {
  let from = Infinity, to = -Infinity;
  outline.forEach(([x0, y0], i) => {
    const [x1, y1] = outline[(i + 1) % outline.length];
    if (y0 === y1 || y < Math.min(y0, y1) || y > Math.max(y0, y1)) return;
    const x = x0 + (x1 - x0) * (y - y0) / (y1 - y0); from = Math.min(from, x); to = Math.max(to, x);
  });
  return from < to ? [from, to] : [-Infinity, Infinity];
}

/** The one warning that matters most now, and its size */
function warning(f: Flight): [string, number] {
  const blink = (ms: number) => Math.floor(performance.now() / ms) % 2 > 0;
  if (f.pullUp) return ['PULL UP', 18];
  if (f.stalling) return [blink(180) ? 'STALL' : '', 17];
  if (f.wheelsForgotten) return ['GEAR', 15];
  if (f.gearTooFast) return [`GEAR ${Math.round(f.spec.gearSpeed * KNOTS / 10) * 10} KT`, 15];
  if (f.tooFast) return [blink(250) ? 'OVERSPEED' : '', 16];
  // A dead engine is worse than little fuel; both stand low on the glass, clear of the way down.
  if ((f.flameout || f.starved) && !f.onGround) return [blink(700) ? 'ENG FAIL' : '', 13];
  if (f.lowFuel && !f.onGround) return [blink(700) ? 'FUEL LO' : '', 13];
  return ['', 0];
}

/**
 * How far apart the two arrows of the ground warning stand, 1 to 0; null: none to be seen. They run towards each other as the ground comes near
 * and meet, a big X, when it is time to pull (airandspaceforces.com, "The Science of Avoidance"; for the X github.com/NikolaiVChr/f16/wiki/HUD).
 * On final the ground is meant to come near. From how many seconds on they show, and that the F-35's look the same, is by judgement.
 */
export function closing(f: Pick<Flight, 'pullUp' | 'onGround' | 'vel' | 'heightAboveGround'> & { controls: { gearDown: boolean } }): number | null {
  if (f.onGround || f.controls.gearDown) return null;
  if (f.pullUp) return 0;
  // In a steep dive nine seconds before, in a gentle sink close to the ground only just before the X: whoever follows the ground down a hill is not warned all the time.
  const left = f.vel.y < -12 ? f.heightAboveGround / -f.vel.y : 99, from = 5.6 + 3.4 * clamp((-f.vel.y - 20) / 30, 0, 1);
  return left < from ? Math.max(0.04, (left - 5) / 4) : null;
}

/**
 * Symbols are conformal: the horizon line lies on the real horizon and the flight path marker
 * shows where the jet is actually going, because both are projected through the pilot's camera.
 */
export function createHud(canvas: HTMLCanvasElement) {
  const g = canvas.getContext('2d')!;
  const v = new Vector3(), dir = new Vector3(), q = new Quaternion(), back = new Quaternion();
  let w = 0, h = 0, ink: string = GREEN.usual[0], edge: string = GREEN.usual[1], blur: number = GREEN.usual[2], snowy = false, outlined = false;

  const text = (s: string, x: number, y: number, align: CanvasTextAlign = 'center') => {
    g.textAlign = align;
    // By day the helmet's figures have no glass behind them that takes some light away: a thin dark line round each keeps it readable before a bright sky.
    if (outlined) { const [line, wide, join] = [g.strokeStyle, g.lineWidth, g.lineJoin]; g.strokeStyle = 'rgba(0,26,12,.6)'; g.lineWidth = 2.2; g.lineJoin = 'round'; g.strokeText(s, x, y); g.strokeStyle = line; g.lineWidth = wide; g.lineJoin = join; }
    g.fillText(s, x, y);
  };

  /** How far down the counters and alarms of a mission reach in this picture: what is said stands below them */
  let foot = 0, held = 0, heldAt = 0;
  const plate = (x: number, y: number, wide: number, tall: number) => { foot = Math.max(foot, y + tall);
    g.shadowBlur = 0;
    g.beginPath(); g.roundRect(x, y, wide, tall, 8); g.fillStyle = 'rgba(12,16,19,.72)'; g.fill();
    g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1; g.stroke();
  };

  /** A row of instruments in one plate: name, value, and under it the same in everyday units */
  const cells = (list: Cell[], x: number, y: number, each: number) => {
    const tall = list.some((c) => c.more) ? 54 : 40;
    plate(x, y, each * list.length, tall);
    list.forEach((c, i) => {
      const mid = x + each * (i + 0.5);
      if (i) { g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x + each * i, y + 8, 1, tall - 16); }
      g.fillStyle = DIM; g.font = `600 11px ${WORDS}`; text(say(c.name), mid, y + 14);
      g.font = `700 20px ${WORDS}`;
      const long = g.measureText(say(c.value)).width;
      g.font = `600 13px ${WORDS}`;
      const unit = c.unit ? g.measureText(c.unit).width + 4 : 0;
      g.fillStyle = DIM; if (c.unit) text(c.unit, mid + (long - unit) / 2 + 4, y + 33, 'left');
      g.fillStyle = c.color ?? INK; g.font = `700 20px ${WORDS}`; text(say(c.value), mid - (long + unit) / 2, y + 33, 'left');
      if (c.more) { g.fillStyle = DIM; g.font = `600 12px ${WORDS}`; text(c.more, mid, y + 48); }
    });
    return y + tall;
  };

  /** Where the counters of a mission stand: under the round buttons at the right, or in the middle of an upright phone. In the cockpit they keep off the
   *  figures of speed and height: on the dark hood under a helmet's picture, under a glass plate, on the panel's edge. */
  /** How far down an arrow may reach: on an upright phone the counters stand on the F-35's hood */
  const sill = (view: View) => { const end = view.top + Math.max(...view.symbols.outline.map((p) => p[1])) * view.scale - 42; return w > h || !view.symbols.helmet ? end : Math.min(end, view.top + HOOD * view.scale); };
  const corner = (across: number, top: number, view: View | null) => (w > h ? [w - 12 - across, top + 60] : [(w - across) / 2, !view ? top + 110 : view.symbols.helmet ? view.top + HOOD * view.scale - 2 : view.top + (Math.max(...view.symbols.outline.map((p) => p[1])) + 6) * view.scale]);

  type Place = (p: Vector3) => { x: number; y: number; behind: boolean };
  /** Where a point of the world is on the screen */
  const placing = (eye: PerspectiveCamera, high: number) => (p: Vector3) => {
    v.copy(p).applyMatrix4(eye.matrixWorldInverse);
    const behind = v.z > -1, far = -v.z;
    if (behind) v.z = -1;
    v.applyMatrix4(eye.projectionMatrix);
    return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * high, behind, far };
  };

  /** Funnel: as wide at every distance as something of this size, in metres, would look there. In straight flight it shrinks behind the ring and says nothing. */
  const funnel = (r: Gun, f: Flight, place: Place, size: number, pixels: number) => {
    const left: [number, number][] = [], right: [number, number][] = [];
    for (let s = 0.14; s < 0.9; s += 0.05) {
      if (!r.trace(s, dir)) break;
      const p = place(dir), half = size / dir.distanceTo(f.pos) * pixels;
      if (p.behind) continue;
      left.push([p.x - half, p.y]); right.push([p.x + half, p.y]);
    }
    const from = left[0], to = left[left.length - 1];
    if (from && Math.hypot(from[0] + right[0][0] - to[0] - right[right.length - 1][0], from[1] + right[0][1] - to[1] - right[right.length - 1][1]) > 60) for (const side of [left, right]) {
      g.beginPath(); side.forEach(([x, y], i) => { if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke();
    }
  };

  /** A cross where the gun points */
  const cross = (f: Flight, place: Place) => {
    const c = place(dir.set(0, 0, -2000).applyQuaternion(f.quat).add(f.pos));
    g.beginPath(); g.moveTo(c.x - 8, c.y); g.lineTo(c.x + 8, c.y); g.moveTo(c.x, c.y - 8); g.lineTo(c.x, c.y + 8); g.stroke();
    return c;
  };

  /** Ring and dot where the rounds go, and an arc that shortens as the distance does */
  const RING = 23;
  const ringAt = (a: { x: number; y: number }, share: number) => {
    g.beginPath(); g.arc(a.x, a.y, RING, 0, 7); g.stroke();
    g.beginPath(); g.arc(a.x, a.y, 2.2, 0, 7); g.fill();
    g.lineWidth = 4; g.beginPath(); g.arc(a.x, a.y, RING - 4, -Math.PI / 2, -Math.PI / 2 + clamp(share, 0, 1) * Math.PI * 2); g.stroke();
    g.lineWidth = 1.8; g.beginPath();
    for (let i = 0; i < 4; i++) { const q = i * Math.PI / 2; g.moveTo(a.x + Math.cos(q) * RING, a.y + Math.sin(q) * RING); g.lineTo(a.x + Math.cos(q) * (RING + 5), a.y + Math.sin(q) * (RING + 5)); }
    g.stroke();
  };

  /** A distance under a mark: the lines and figures of the ladder break off around it, or 5.7 km on a 5 cannot be read. Over speed and height it stays away. */
  let boxes: [number, number, number, number][] = [], scale = 0;
  /** Marks of a mission pass behind speed, height and the list under the speed, so that these can always be read. */
  const apart = () => { for (const [x, y, wide, tall] of boxes) g.rect(x, y, wide, tall); g.clip('evenodd'); };
  /** A real glass lets 70 to 80% of the light through (dtic.mil ADA047998). Lamps at night are far brighter than a screen can show, so they stay white behind it: here 88% passes then. The F-16's picture has that in it already. By day it is darker than a real one, because a phone cannot make the signs as bright as a real one does: a cleared spot on it gets that back. */
  let tint = '';
  let tinted: Path2D | null = null, swapped = false;
  const darken = (x: number, y: number, wide: number, tall: number, round = false) => {
    if (!tinted) return;
    g.save(); g.clip(tinted); if (round) { g.beginPath(); g.rect(0, 0, w, h); apart(); } g.globalCompositeOperation = 'destination-over'; g.shadowBlur = 0; g.fillStyle = tint;
    g.beginPath(); if (round) g.arc(x + wide / 2, y + tall / 2, wide / 2, 0, 7); else g.rect(x, y, wide, tall); g.fill(); g.restore();
  };
  const distance = (far: number, x: number, y: number, name = '') => {
    const word = name + range(far), half = g.measureText(word).width / 2 + 4;
    x = clamp(x, half + 4, w - half - 4);
    // Beside speed and height it moves down a little, and where that does not help either it stays away.
    const taken = (at: number) => boxes.some(([l, t, wide, tall]) => x + half > l && x - half < l + wide && at + 4 > t && at - 13 < t + tall);
    if (taken(y)) y += 30; if (taken(y)) return false;
    /* over snow the visor is dark: a cleared spot would be a bright box */ if (!(snowy && outlined)) g.clearRect(x - half, y - 13, half * 2, 17); darken(x - half, y - 13, half * 2, 17); text(word, x, y);
    return true;
  };

  /** Two squares, the outer one dashed, and the distance */
  const frame = (x: number, y: number, s: number, far: number, bold: boolean) => {
    g.lineWidth = bold ? 3.4 : 2.2; g.strokeRect(x - s, y - s, s * 2, s * 2);
    g.lineWidth = 1.6; g.setLineDash([7, 5]); g.strokeRect(x - s * 1.7, y - s * 1.7, s * 3.4, s * 3.4); g.setLineDash([]);
    g.font = '700 14px Arial, sans-serif'; distance(far, x, y + s * 1.7 + 17);
  };

  /** Only the corners of a square, so that the jet inside it is seen, and the distance */
  const corners = (x: number, y: number, s: number, far: number, bold: boolean, drawn: boolean) => {
    const k = s * 0.5; g.lineWidth = bold ? 2.4 : 1.5; g.beginPath();
    // Once a missile may go its diamond stands there instead.
    if (drawn) for (const i of [-1, 1]) for (const j of [-1, 1]) { g.moveTo(x + i * s, y + j * (s - k)); g.lineTo(x + i * s, y + j * s); g.lineTo(x + i * (s - k), y + j * s); }
    g.stroke(); g.font = '700 14px Arial, sans-serif'; distance(far, x, y + s * 1.7 + 17);
  };

  /** Out of sight: a line from the cross towards it, and by how many degrees to turn */
  /** `floor`: below it nothing is drawn. The arrow moves up until it and its figure are whole. */
  const pointer = (at: Vector3, f: Flight, from: { x: number; y: number }, floor = h) => {
    const q = v.copy(at).sub(f.pos).applyQuaternion(back.copy(f.quat).invert()), off = Math.acos(clamp(-q.z / q.length(), -1, 1)) / DEG;
    const way = Math.atan2(-q.y, q.x), sx = Math.cos(way), sy = Math.sin(way), tip = 92, under = Math.max(0, ...boxes.map((b) => b[1] + b[3]));
    // To a side it would run through the figures, so it lies below them.
    const c = { x: from.x, y: Math.min(under && Math.abs(sx) > 0.5 ? Math.max(from.y, under + 12 + Math.max(0, -sy) * (tip + 28)) : from.y, floor - 12 - Math.max(0, sy) * (tip + 28)) };
    g.lineWidth = 2.2; g.beginPath(); g.moveTo(c.x + sx * 34, c.y + sy * 34); g.lineTo(c.x + sx * tip, c.y + sy * tip); g.stroke();
    g.save(); g.translate(c.x + sx * tip, c.y + sy * tip); g.rotate(way);
    g.beginPath(); g.moveTo(12, 0); g.lineTo(-5, -7); g.lineTo(-5, 7); g.closePath(); g.fill(); g.restore();
    g.font = '700 15px Arial, sans-serif'; text(`${Math.round(off)}°`, c.x + sx * (tip + 28), c.y + sy * (tip + 28) + 5);
  };

  /**
   * The side a missile comes from: a red arc round the middle of the view, wider and thicker the nearer it is.
   * One from straight behind has no side, so the arc lies below.
   */
  const danger = (at: Vector3, far: number, f: Flight, eye: PerspectiveCamera, top: number, low: number) => {
    dir.copy(at).sub(f.pos).applyQuaternion(back.copy(eye.quaternion).invert()).normalize();
    const near = clamp(1 - far / 4500, 0, 1), rx = Math.min(w / 2 - 22, 330), ry = Math.min((low - top) / 2 - 14, 250), cy = (top + low) / 2 + 6;
    const a = Math.atan2(-dir.y + Math.max(0, dir.z) * 0.6, dir.x), t = Math.atan2(Math.sin(a) / ry, Math.cos(a) / rx), half = 0.24 + 0.42 * near;
    g.save(); g.strokeStyle = RED; g.lineCap = 'butt'; g.shadowColor = 'rgba(60,0,0,.8)'; g.shadowBlur = 8;
    g.globalAlpha = 0.62 + 0.24 * Math.sin(performance.now() / 170);
    g.lineWidth = 9 + 17 * near; g.beginPath(); g.ellipse(w / 2, cy, rx, ry, 0, t - half, t + half); g.stroke();
    // A thin line on its inner side keeps the shape clear over bright clouds.
    g.globalAlpha = 1; g.lineWidth = 2; const k = 12 + 9 * near; g.beginPath(); g.ellipse(w / 2, cy, rx - k, ry - k, 0, t - half, t + half); g.stroke();
    // An upright phone has no room for a plate that would not cover the symbols: there the distance stands inside the arc.
    if (h >= w) { g.fillStyle = '#fff'; g.font = `700 20px ${WORDS}`; text(range(far), w / 2 + Math.cos(t) * (rx - k - 34), cy + Math.sin(t) * (ry - k - 16) + 6); }
    g.restore();
  };

  /** A missile that comes: itself in a red diamond, the arc towards it, and in a plate how far it still is. Gives back how high that plate is. */
  const incoming = (at: Vector3, far: number, f: Flight, eye: PerspectiveCamera, place: Place, top: number, low: number, inside: boolean, x: number, under: number, across: number) => {
    const m = 40, p = place(at);
    g.strokeStyle = g.fillStyle = RED; g.lineWidth = 2.4; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 5;
    if (!p.behind && p.x > m && p.x < w - m && p.y > top && p.y < low) {
      g.beginPath(); g.moveTo(p.x, p.y - 15); g.lineTo(p.x + 15, p.y); g.lineTo(p.x, p.y + 15); g.lineTo(p.x - 15, p.y); g.closePath(); g.stroke();
    }
    // Outside there is no panel, so the arc keeps above the buttons.
    danger(at, far, f, eye, top, inside ? low : h * (h >= w ? 0.6 : h < 500 ? 0.5 : 0.8));
    if (h >= w) return 0;
    if (Math.floor(performance.now() / 160) % 4) cells([{ name: 'MISSILE [RAKETA]', value: miles(far), unit: 'NM', color: RED }], x, under, across);
    return 46;
  };

  /** The player's jet from above, its torn parts in colour, and how much of it is left */
  const PARTS = [
    [[0, -22], [4, -12], [5, -2], [-5, -2], [-4, -12]],
    [[-5, -5], [-21, 7], [-21, 11], [-5, 9]],
    [[5, -5], [21, 7], [21, 11], [5, 9]],
    [[-5, -2], [5, -2], [5, 11], [12, 18], [12, 21], [4, 19], [-4, 19], [-12, 21], [-12, 18], [-5, 11]],
  ];
  const wounds = (torn: readonly number[], left: number, x: number, y: number, wide: number) => {
    plate(x, y, wide, 54);
    PARTS.forEach((part, i) => {
      const t = torn[i];
      g.fillStyle = t <= 0 ? 'rgba(241,244,245,.34)' : t < 0.4 ? AMBER : RED;
      g.beginPath(); for (const [px, py] of part) g.lineTo(x + 36 + px, y + 28 + py); g.closePath(); g.fill();
    });
    g.fillStyle = DIM; g.font = `600 11px ${WORDS}`; text(say('YOUR JET [SAMOLYOTINGIZ]'), x + 72, y + 19, 'left');
    g.fillStyle = left <= 40 ? RED : AMBER; g.font = `700 22px ${WORDS}`; text(`${left}%`, x + 72, y + 42, 'left');
    const worst = torn.indexOf(Math.max(...torn));
    g.fillStyle = DIM; g.font = `600 13px ${WORDS}`; text(say(['nose [burun]', 'left wing [chap qanot]', "right wing [o'ng qanot]", 'tail [dum]'][worst]), x + 122, y + 41, 'left');
    return y + 54;
  };

  const places: Record<string, [number, number, number, number]> = {};
  return {
    resize(width: number, height: number, ratio: number) {
      w = width; h = height;
      canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
    },

    snow(on: boolean) { snowy = on; [ink, edge, blur] = GREEN[on ? 'snow' : WEATHER.uNight.value > 0 ? 'night' : 'usual']; },
    /** Red symbols while a missile comes */
    alarm(on: boolean) { [ink, edge, blur] = on ? DANGER : GREEN[snowy ? 'snow' : WEATHER.uNight.value > 0 ? 'night' : 'usual']; },

    clear() { g.clearRect(0, 0, w, h); },

    /** A round has struck the jet: for a moment the signs slip aside in strips. `k` from 1 to 0 */
    glitch(k: number) {
      const wide = canvas.width, high = canvas.height, strips = 9;
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.shadowBlur = 0; g.globalCompositeOperation = 'copy';
      for (let i = 0; i < strips; i++) {
        const y = Math.floor(i * high / strips), tall = Math.ceil(high / strips), off = Math.round((Math.random() - 0.5) * wide * 0.09 * k);
        if (i % 3 === 2 && k > 0.5 && Math.random() < 0.4) { g.clearRect(0, y, wide, tall); continue; }
        g.save(); g.beginPath(); g.rect(0, y, wide, tall); g.clip(); g.drawImage(canvas, 0, y, wide, tall, off, y, wide, tall); g.restore();
      }
      g.restore();
    },

    /** Without current the glass is empty; when it comes the symbols flicker up. */
    wake(power: number) { const o = power >= 1 ? '' : String(power * (Math.random() < 0.3 ? 0.5 : 1)); if (canvas.style.opacity !== o) canvas.style.opacity = o; },

    /** Dims all that stands on it so far */
    fade(left: number) { if (left < 1) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-in'; g.fillStyle = `rgba(0,0,0,${left.toFixed(2)})`; g.fillRect(0, 0, canvas.width, canvas.height); g.restore(); } },
    /** Plain numbers for the outside view: the same units as in the cockpit, and everyday ones below. */
    drawOutside(f: Flight, top: number) {
      boxes = []; foot = 0; tinted = null; outlined = false; g.clearRect(0, 0, w, h);
      const up = Math.round(f.vel.y * FEET * 60 / 50) * 50, wide = w > h;
      // Sideways they stand between the hint and the round buttons, upright under the radio.
      const from = wide ? 74 + Math.max(Math.min(w * 0.31, 420), Math.min(w * 0.34, w > 1000 ? 420 : 300)) : 10, to = w - (wide ? 118 : 10), each = Math.min(wide ? 122 : 130, (to - from) / 3);
      cells([
        { name: 'AIRSPEED [TEZLIK]', value: String(Math.round(f.indicated * KNOTS)), unit: 'kt', more: `${Math.round(f.indicated * 3.6)} km/h` },
        { name: 'ALTITUDE [BALANDLIK]', value: String(Math.round(f.altitude * FEET / 10) * 10), unit: 'ft', more: `${Math.round(f.altitude / 5) * 5} m` },
        { name: up < 0 ? 'DESCENT [PASAYISH]' : "CLIMB [KO'TARILISH]", value: String(Math.abs(up)), unit: 'ft/min', more: `${Math.abs(f.vel.y).toFixed(0)} m/s` },
      ], (from + to) / 2 - each * 1.5, wide ? top : top + 24, each);
      const [alarm] = warning(f);
      if (alarm) { g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 6; g.fillStyle = RED; g.font = `700 24px ${WORDS}`; text(alarm, w / 2, h * (wide ? 0.26 : 0.24)); g.shadowBlur = 0; }
    },

    /**
     * The F-35 has no head-up display: these symbols are in the pilot's helmet, all green. The square with a dashed one around it
     * and the weapon's lines follow pictures of that helmet. The gun's own symbols are not published for it, so they are those
     * of the family of sights it comes from: a cross where the gun points, a funnel along the path of the rounds, and a ring with
     * a dot at the balloon's distance, whose thick arc shortens as the balloon comes nearer.
     */
    drawHelmet(r: Range, f: Flight, place: Place, high: number, top: number, zoom: number, inside: boolean) {
      const near = r.marked(f), far = near.at.distanceTo(f.pos), t = place(near.at), m = 34, low = Math.min(high, h) - m;
      const ready = r.rounds > 0, good = ready && r.onTarget(near, f);
      g.strokeStyle = g.fillStyle = ink; g.lineWidth = 1.8; g.shadowColor = edge;
      if (inside) funnel(r, f, place, RANGE.radius, high / 2 * zoom);
      const c = cross(f, place), a = place(r.aim(f, clamp(far, 200, 1500), dir));
      ringAt(a, far / 1500);
      if (!t.behind && t.x > m && t.x < w - m && t.y > top + 16 && t.y < low) frame(t.x, t.y, Math.max(12, RANGE.radius * 1.25 / far * high / 2 * zoom), far, good);
      else pointer(near.at, f, c);
      if (good && Math.floor(performance.now() / 120) % 3) { g.font = '700 19px Arial, sans-serif'; text('SHOOT', a.x, a.y - RING - 12); }
    },

    /**
     * The gorge mission, in the helmet's green: frames to fly through, the target in its two squares, and a small circle where
     * a bomb let go now would fall, on a line from the point the jet is flying to. Over the target it says when to let go.
     */
    drawStrike(s: Strike, f: Flight, eye: PerspectiveCamera, high: number, top: number, view: View | null) {
      const place = placing(eye, high);
      g.save();
      g.beginPath(); g.rect(0, 0, w, view ? view.top + Math.max(...view.symbols.outline.map((p) => p[1])) * view.scale - 42 : high); apart();
      g.strokeStyle = g.fillStyle = ink; g.shadowColor = edge; g.shadowBlur = blur; g.lineJoin = 'round';
      const zoom = eye.projectionMatrix.elements[5], low = view ? view.top + Math.max(...view.symbols.outline.map((p) => p[1])) * view.scale - 62 : Math.min(high, h) - 34;
      if (s.phase === 'run') {
        for (let i = 1; i <= 4; i++) {
          // They stand still in the gorge, every 500 m.
          const z = (Math.floor(f.pos.z / 500) + i) * 500;
          if (z > RUN.ridge + 100) break;
          const p = place(dir.set(middle(z), floor(z) + 150, z)), half = 62 / Math.max(p.far, 1) * high / 2 * zoom;
          if (p.behind || p.far < 90) continue;
          g.globalAlpha = Math.min(1, (p.far - 90) / 250) * (1 - (i - 1) * 0.2); g.lineWidth = i === 1 ? 2.4 : 1.7;
          g.beginPath(); g.moveTo(p.x - half, p.y - half * 0.5); g.lineTo(p.x - half, p.y - half * 0.75); g.lineTo(p.x - half * 0.75, p.y - half * 0.75);
          g.moveTo(p.x + half, p.y - half * 0.5); g.lineTo(p.x + half, p.y - half * 0.75); g.lineTo(p.x + half * 0.75, p.y - half * 0.75);
          g.moveTo(p.x - half, p.y + half * 0.5); g.lineTo(p.x - half, p.y + half * 0.75); g.lineTo(p.x + half, p.y + half * 0.75); g.lineTo(p.x + half, p.y + half * 0.5); g.stroke();
        }
        g.globalAlpha = 1;
      }
      const far = s.target.distanceTo(f.pos), t = place(dir.copy(s.target).setY(s.target.y + 6)), ready = s.ready(f);
      if (((s.phase === 'attack' && !s.bombs.some((b) => b.own)) || (s.phase === 'run' && far < 5000)) && !t.behind) {
        const m = 30, x = clamp(t.x, m, w - m), y = clamp(t.y, top + 16, low), size = Math.max(13, 34 / far * high / 2 * zoom);
        g.lineWidth = ready ? 3.2 : 2; g.strokeRect(x - size, y - size, size * 2, size * 2);
        g.lineWidth = 1.5; g.setLineDash([7, 5]); g.strokeRect(x - size * 1.6, y - size * 1.6, size * 3.2, size * 3.2); g.setLineDash([]);
        g.font = '700 14px Arial, sans-serif'; text(range(far), x, y - size * 1.6 - 7);
        if (s.phase === 'attack' && s.carried) {
          s.fall(f, s.spot);
          const c = place(s.spot), to = place(dir.copy(f.vel).multiplyScalar(20).add(f.pos)), cy = Math.min(c.y, low);
          if (!c.behind) {
            g.lineWidth = 1.8; g.beginPath(); g.moveTo(to.x, to.y + 12); g.lineTo(c.x, cy - 13); g.stroke();
            g.lineWidth = 2.4; g.beginPath(); g.arc(c.x, cy, 13, 0, 7); g.stroke(); g.beginPath(); g.arc(c.x, cy, 2.4, 0, 7); g.fill();
          }
          if (ready && Math.floor(performance.now() / 120) % 3) { g.font = '700 22px Arial, sans-serif'; text('DROP', x, y + size * 1.6 + 26); }
        }
      }
      const togo = Math.max(0, Math.hypot(s.target.x - f.pos.x, s.target.z - f.pos.z)), clock = Math.ceil(s.left);
      // The counters stand over the glass's lower edge: they are not cut off with the signs of the world.
      g.restore(); g.save();
      const across = 184, [x, y] = corner(across, top, view);
      let under = 6 + (s.phase === 'home' ? cells([{ name: 'TARGET [NISHON]', value: 'Hit [Urildi]', color: OK }], x, y, across)
        : cells([{ name: 'TARGET [NISHON]', value: miles(togo), unit: 'NM' }, { name: 'TIME [VAQT]', value: minutes(clock), color: clock <= 20 ? AMBER : INK }], x, y, across / 2));
      const threat = s.threat(f);
      if (threat) under += incoming(threat.missile.at, threat.far, f, eye, place, top, low, !!view, x, under, across);
      if (s.seen > 0.02 && s.phase !== 'home') {
        const color = s.visible ? RED : AMBER, long = across - 78;
        plate(x, under, across, 26);
        g.fillStyle = color; g.font = `700 13px ${WORDS}`; text('RADAR', x + 10, under + 18, 'left');
        g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + 66, under + 9, long, 8); g.fillStyle = color; g.fillRect(x + 66, under + 9, long * s.seen, 8);
      }
      g.restore();
    },

    /** The race: a mark on the next ring, the clock, and after every ring how far the best flight is ahead or behind */
    drawRace(r: Race, f: Flight, eye: PerspectiveCamera, high: number, top: number, view: View | null) {
      const place = placing(eye, high), signed = (n: number) => `${n > 0 ? '+' : '-'}${Math.abs(n).toFixed(2)}`;
      g.save();
      g.beginPath(); g.rect(0, 0, w, view ? view.top + Math.max(...view.symbols.outline.map((p) => p[1])) * view.scale - 42 : high); apart();
      g.strokeStyle = g.fillStyle = '#ffa03a'; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 5; g.lineJoin = 'round';
      const p = place(r.ring.at), far = r.ring.at.distanceTo(f.pos), m = 30, low = Math.min(high, h) - 40;
      if (r.phase !== 'done') {
        if (p.behind || p.x < m || p.x > w - m || p.y < top + 20 || p.y > low) { const c = place(dir.copy(f.vel).multiplyScalar(20).add(f.pos)); pointer(r.ring.at, f, { x: clamp(c.x, 130, w - 130), y: clamp(c.y, top + (w > h ? 60 : 170), low - 120) }, view ? sill(view) : high); }
        // Sideways the big word of the last ring stands in the same place for a moment: first that, then the distance to the next.
        else if (far > 260 && !(w > h && r.next > 0 && r.since < 1.7 && Math.abs(p.x - w / 2) < 130)) {
          g.globalAlpha = Math.min(1, (far - 260) / 200); g.lineWidth = 2;
          const s = Math.max(13, r.ring.wide / far * high / 2 * eye.projectionMatrix.elements[5] + 9);
          g.beginPath(); for (const a of [-1, 1]) { g.moveTo(p.x + a * s, p.y - 7); g.lineTo(p.x + a * (s + 9), p.y); g.lineTo(p.x + a * s, p.y + 7); } g.stroke();
          g.font = '700 14px Arial, sans-serif'; 
          // Above the ring, or below it where the coach's and the radio's words, the heading scale or the edge of the screen are in the way.
          const over = p.y - s - 8, blocked = over < Math.max(30, view ? scale + 16 : 0) || w > h && p.x < 340 && over < 182;
          const under = p.y + s + 20, out = p.x < w / 2 ? -1 : 1;
          // Where the hood or the figures take the place below as well, it stands beside the ring, on the side away from the figures.
          if ((blocked || !distance(far, p.x, over)) && !(under < (view ? sill(view) : high) - 4 && distance(far, p.x, under))) distance(far, p.x + out * (s + 42), p.y + 5);
          g.globalAlpha = 1;
        }
      }
      const across = 246, [x, y] = corner(across, top, view);
      cells([{ name: 'TIME [VAQT]', value: r.time.toFixed(1) }, { name: 'GATE [HALQA]', value: `${Math.min(r.next + (r.phase === 'done' ? 0 : 1), RACE.rings)}/${RACE.rings}` }, { name: 'DELTA [FARQ]', value: r.gap === null ? '-' : signed(r.gap), color: r.gap === null ? DIM : r.gap <= 0 ? OK : AMBER }], x, y, across / 3);
      const last = r.rings[r.next - 1];
      if (last && r.since < 1.7) {
        const missed = last.state === 2, words = missed ? `+${RACE.fine} s` : r.gap === null ? r.time.toFixed(1) : signed(r.gap);
        g.globalAlpha = Math.min(1, (1.7 - r.since) * 3); g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 8;
        g.fillStyle = missed ? RED : r.gap === null ? INK : r.gap <= 0 ? OK : AMBER; g.font = `800 ${r.since < 0.14 ? 40 : 34}px ${WORDS}`;
        text(words, w / 2, high * 0.3);
      }
      g.restore();
    },

    /** Low flying: the points, by how much they are multiplied, how high above the ground, and the time */
    drawLow(l: Low, f: Flight, top: number, view: View | null) {
      g.save();
      const h_ = Math.max(0, Math.round(f.heightAboveGround)), across = 292, [x, y] = corner(across, top, view), left = Math.ceil(l.left);
      cells([{ name: 'SCORE [BALL]', value: String(Math.round(l.points)) }, { name: "MULTIPLIER [KO'PAYTMA]", value: `×${l.chain.toFixed(1)}`, color: l.chain >= 2 ? OK : INK },
        { name: 'HEIGHT [YERGACHA]', value: String(Math.round(h_ * FEET / 10) * 10), unit: 'ft', color: h_ < 30 ? RED : h_ < LOW.roof ? OK : AMBER }, { name: 'TIME [VAQT]', value: minutes(left), color: left <= 10 ? AMBER : INK }], x, y, across / 4);
      g.restore();
    },

    /** In fog the helmet draws the runway where it lies, until the eye can see it. */
    drawRunway(f: Flight, eye: PerspectiveCamera, high: number, view: View) {
      const far = Math.hypot(f.pos.x, f.pos.z);
      if (f.onGround || far > 14_000) return;
      const place = placing(eye, high), at = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => place(dir.set(a * RUNWAY.halfWidth, 0, b * RUNWAY.halfLength)));
      if (at.some((p) => p.behind)) return;
      g.save(); g.beginPath(); g.rect(0, 0, w, view.top + Math.max(...view.symbols.outline.map((p) => p[1])) * view.scale - 42); apart();
      g.strokeStyle = ink; g.shadowColor = edge; g.shadowBlur = blur; /* far off both sides fall together */ g.lineWidth = clamp(Math.hypot(at[1].x - at[0].x, at[1].y - at[0].y) / 5, 1, 2); g.lineJoin = 'round';
      g.beginPath(); at.forEach((p, i) => { if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); }); g.closePath(); g.stroke();
      g.restore();
    },

    /** Beside a big aircraft: where it is, how far, and near the place to be held three scales with a word for the hand */
    drawMeet(m: Meet, f: Flight, eye: PerspectiveCamera, high: number, top: number, view: View | null, aside = false) {
      const place = placing(eye, high), escort = m.kind === 'escort', bottom = view ? view.top + Math.max(...view.symbols.outline.map((p) => p[1])) * view.scale - 42 : high;
      g.save();
      g.beginPath(); g.rect(0, 0, w, bottom); apart();
      g.strokeStyle = g.fillStyle = ink; g.shadowColor = edge; g.shadowBlur = blur; g.lineJoin = 'round';
      const edgeX = 34, low = Math.min(bottom, high, h) - 44, seen = (p: { x: number; y: number; behind: boolean }) => !p.behind && p.x > edgeX && p.x < w - edgeX && p.y > top + 20 && p.y < low;
      const zoom = high / 2 * eye.projectionMatrix.elements[5], near = m.phase === 'hold' || m.phase === 'rock';
      const big = place(m.big.pos);
      if (m.phase !== 'follow' || escort) {
        if (!seen(big)) { if (m.far > 90) { const c = place(dir.copy(f.vel).multiplyScalar(20).add(f.pos)); pointer(m.big.pos, f, { x: clamp(c.x, 130, w - 130), y: clamp(c.y, top + (w > h ? 60 : 170), Math.max(top + 171, low - 120)) }, view ? sill(view) : high); } }
        else if (m.far > 250) {
          const s = Math.max(14, 21 / m.far * zoom); g.lineWidth = 2;
          g.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(big.x + a * s, big.y + b * s * 0.5); g.lineTo(big.x + a * s, big.y + b * s); g.lineTo(big.x + a * s * 0.5, big.y + b * s); } g.stroke();
          g.font = '700 14px Arial, sans-serif'; distance(m.far, big.x, view && big.y - s < scale + 20 ? big.y + s + 18 : big.y - s - 8, escort ? say("BOGEY [NOMA'LUM]") + '  ' : 'BULOQ  ');
        }
      }
      // The place beside the airliner, as a ring in the air
      if (escort && m.phase === 'hold' && !m.good) {
        const p = place(m.spot(dir)), far = dir.distanceTo(f.pos);
        if (seen(p) && far > 25) { g.strokeStyle = g.fillStyle = '#ffa03a'; g.lineWidth = 2.6; g.beginPath(); g.arc(p.x, p.y, clamp(16 / far * zoom, 10, 90), 0, 7); g.stroke(); g.font = '700 13px Arial, sans-serif'; text(say('HERE [SHU YERGA]'), p.x, p.y + clamp(16 / far * zoom, 10, 90) + 17); }
      }
      const across = 186, [x, y] = corner(across, top, view), hold = escort ? 20 : 20;
      const third = escort ? m.phase === 'follow' ? { name: 'FOLLOWING [ERGASHDI]', value: `${Math.round(m.along)}`, unit: 's' } : m.phase === 'rock' ? { name: 'ROCK WINGS [SILKITISH]', value: `${m.swings}/3` } : { name: 'ON STATION [YONIDA]', value: `${Math.floor(m.held)}/${hold}`, unit: 's' } : { name: 'FUEL [BAK]', value: `${Math.round(Math.min(1, m.held / hold) * 100)}`, unit: '%' };
      // Upright in the cockpit the three scales stand in the same place, with both figures beside the word.
      const scales = near && m.phase === 'hold' && m.missing.length() < (escort ? 300 : 90), together = scales && !!view && w <= h;
      // With the head turned the plate would hang slanted at the edge: the helmet says it then (`glance` in main.ts).
      const under = aside && scales ? 0 : together ? 0 : cells([{ name: 'RANGE [MASOFA]', value: m.far > 370 ? miles(m.far) : String(Math.round(m.far)), unit: m.far > 370 ? 'NM' : 'm' }, { ...third, color: m.good ? OK : INK }], x, y, across / 2);
      if (scales && !aside) {
        // Three scales: the dot has to come to the middle. Right and left, up and down, forward and back
        const word = say(m.sign()), wide = 210, cx = w / 2, cy = w > h ? Math.max(top + 118, high * 0.26, ...boxes.map((b) => b[1] + b[3] + 4)) : view ? bottom - 58 : under + 6;
        plate(cx - wide / 2, cy, wide, 46);
        g.fillStyle = m.good ? OK : AMBER; g.font = `800 17px ${WORDS}`; text(word, cx, cy + 20);
        if (together) { g.fillStyle = INK; g.font = `700 14px ${WORDS}`; text(`${Math.round(m.far)} m`, cx - wide / 2 + 10, cy + 19, 'left'); text(`${third.value}${third.unit === '%' ? '%' : ` ${third.unit ?? ''}`}`, cx + wide / 2 - 10, cy + 19, 'right'); }
        const reach = escort ? [120, 80, 140] : [24, 20, 45], room = escort ? [44, 30, 46] : [3.6, 3, 5], v3 = [m.missing.x, -m.missing.y, m.missing.z];
        for (let i = 0; i < 3; i++) {
          const mid = cx + (i - 1) * 66, half = 27, y0 = cy + 34;
          g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(mid - half, y0 - 1, half * 2, 2);
          // Far away the scale is coarse, near the middle it is fine.
          const squeeze = (n: number) => Math.sign(n) * Math.min(1, Math.sqrt(Math.abs(n) / reach[i])) * half, k = squeeze(room[i]);
          g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(mid - k, y0 - 5, 1.5, 10); g.fillRect(mid + k, y0 - 5, 1.5, 10);
          const at = squeeze(v3[i]); g.fillStyle = Math.abs(at) <= k ? OK : AMBER; g.beginPath(); g.arc(mid + at, y0, 4.5, 0, 7); g.fill();
        }
      }
      g.restore();
    },

    /** Target practice: a ring where the balls go, a mark on the nearest balloon, time and score. Drawn over either view. */
    drawRange(r: Range, f: Flight, eye: PerspectiveCamera, high: number, top: number, helmet = false, view: View | null = null) {
      const place = placing(eye, high);
      g.save();
      g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 5;
      if (helmet) this.drawHelmet(r, f, place, high, top, eye.projectionMatrix.elements[5], !!view); else {
      const near = r.marked(f), far = near.at.distanceTo(f.pos);
      const t = place(near.at), m = 34, low = Math.min(high, h) - m;
      g.strokeStyle = g.fillStyle = '#ffb53d'; g.lineWidth = 2;
      if (!t.behind && t.x > m && t.x < w - m && t.y > top + 60 && t.y < low) {
        const s = Math.max(15, RANGE.radius * 1.3 / far * high / 2 * eye.projectionMatrix.elements[5]);
        g.beginPath();
        for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          g.moveTo(t.x + x * s, t.y + y * s * 0.55); g.lineTo(t.x + x * s, t.y + y * s); g.lineTo(t.x + x * s * 0.55, t.y + y * s);
        }
        g.stroke();
        g.font = '700 14px Arial, sans-serif'; distance(far, t.x, t.y + s + 17);
      } else {
        // Out of sight: an arrow at the edge shows which way to turn.
        const a = Math.atan2(t.y - high / 2, t.x - w / 2);
        const k = Math.min((w / 2 - m) / Math.max(Math.abs(Math.cos(a)), 0.01), (low - top - 60) / 2 / Math.max(Math.abs(Math.sin(a)), 0.01));
        g.translate(w / 2 + Math.cos(a) * k, (low + top + 60) / 2 + Math.sin(a) * k); g.rotate(a);
        g.beginPath(); g.moveTo(14, 0); g.lineTo(-8, -11); g.lineTo(-8, 11); g.closePath(); g.fill();
        g.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      }
      r.aim(f, clamp(far, 200, 1500), dir);
      const a = place(dir), good = r.rounds > 0 && r.onTarget(near, f);
      g.strokeStyle = g.fillStyle = ink; g.lineWidth = good ? 3.6 : 2;
      g.beginPath(); g.arc(a.x, a.y, 17, 0, 7); g.stroke();
      if (good && Math.floor(performance.now() / 120) % 3) { g.font = '700 19px Arial, sans-serif'; text('SHOOT', a.x, a.y - 28); }
      g.beginPath(); g.arc(a.x, a.y, 2, 0, 7); g.fill();
      }
      const left = Math.ceil(r.left), [x, y] = corner(168, top, view);
      cells([{ name: 'BALLOONS [SHARLAR]', value: String(r.burst) }, { name: 'TIME [VAQT]', value: minutes(left), color: left <= 10 ? AMBER : INK }], x, y, 84);
      g.restore();
    },

    /**
     * The fight, in the same green. Radar missile: a dot that has to stay inside the steering circle. Heat missile: the small circle
     * of its seeker, which wanders from the nose to the jet and settles on it. Beside them a scale: how far the jet is, and from
     * where a missile reaches it and from where it can hardly miss. Near enough for the gun the ring, which has to lie on the jet.
     */
    drawDuel(d: Duel, f: Flight, eye: PerspectiveCamera, high: number, top: number, view: View | null) {
      const place = placing(eye, high), zoom = eye.projectionMatrix.elements[5], pixels = high / 2 * zoom, m = 34, now = performance.now();
      const end = view ? view.top + Math.max(...view.symbols.outline.map((p) => p[1])) * view.scale : high, low = view ? end - 62 : Math.min(high, h) - m;
      const seen = (p: { x: number; y: number; behind: boolean }) => !p.behind && p.x > m && p.x < w - m && p.y > top + 16 && p.y < low;
      g.save();
      g.beginPath(); g.rect(0, 0, w, view ? end - 42 : high); g.clip();
      g.strokeStyle = g.fillStyle = ink; g.shadowColor = edge; g.shadowBlur = blur; g.lineJoin = 'round'; g.lineWidth = 1.8;
      const c = cross(f, place), blink = Math.floor(now / 120) % 3 > 0;
      // Friends: a round mark with the name
      const friend = (at: Vector3, name: string, size: number, bad: boolean) => {
        const p = place(at), far = at.distanceTo(f.pos); if (!seen(p) || far < 90) return;
        // Height and speed have the say over a friend's name.
        if (boxes.some(([l, t, wide, tall]) => p.x + 22 > l && p.x - 22 < l + wide && p.y + 4 > t && p.y - 28 < t + tall)) return;
        // One behind the other: the enemy's frame has the say.
        if (d.target) { const q = place(d.target.pos); if (!q.behind && Math.hypot(q.x - p.x, q.y - p.y) < 62) return; }
        const s = Math.max(11, size / far * pixels); g.save(); if (bad) g.strokeStyle = g.fillStyle = AMBER; g.lineWidth = 1.5;
        g.beginPath(); g.arc(p.x, p.y, s, Math.PI, 0); g.stroke(); g.font = '700 13px Arial, sans-serif'; text(name, p.x, p.y - s - 6); if (far > 400) distance(far, p.x, p.y + 17); g.restore();
      };
      friend(d.plane.pos, 'HUMO', 20, d.plane.shotAt); if (d.mate.life > 0) friend(d.mate.pos, 'BURGUT', 8, d.role === 'chased');
      const title = (e: Duel['foes'][number]) => (e.ace ? "QUZG'UN" : '');
      for (const e of d.alive) {
        if (e === d.target) continue;
        const p = place(e.pos), s = Math.max(9, 8 / e.pos.distanceTo(f.pos) * pixels);
        if (seen(p)) { g.lineWidth = 1.6; g.strokeRect(p.x - s, p.y - s, s * 2, s * 2); g.font = '700 13px Arial, sans-serif'; distance(e.pos.distanceTo(f.pos), p.x, p.y + s + 15); if (e.ace) text(title(e), p.x, p.y - s - 6); }
      }
      const e = d.target;
      if (e) {
        const z = d.zone(f, e), far = z.far, p = place(e.pos), good = d.onTarget(f), held = d.lock >= 1, s = Math.max(13, 9 / far * pixels), ready = d.ready(f),
          // While a missile may go the gun's ring would only hide the jet; whoever shoots all the same gets it.
          gun = far < REACH * 1.15 && f.vel.dot(dir.copy(e.pos).sub(f.pos)) > 0 && (!ready || d.firing || good);
        // The ladder and the heading tape leave the jet free. Over snow the dark shade would get a hole.
        if (view && !snowy && seen(p)) { g.save(); g.beginPath(); g.rect(0, 0, w, h); apart(); g.globalCompositeOperation = 'destination-out'; g.shadowBlur = 0; g.fillStyle = '#000'; g.beginPath(); g.arc(p.x, p.y, s * 1.9, 0, 7); g.fill(); g.restore(); darken(p.x - s * 1.9, p.y - s * 1.9, s * 3.8, s * 3.8, true); }
        if (gun && view) funnel(d, f, place, 6, pixels);
        if (gun) ringAt(place(d.lead(f, e, dir)), far / REACH);
        const nose = place(dir.set(0, 0, -4000).applyQuaternion(f.quat).add(f.pos)), off = Math.acos(Math.min(1, dir.sub(f.pos).normalize().dot(v.copy(e.pos).sub(f.pos).normalize())));
        const R = Math.min(112, Math.min(w, low - top) * 0.24, view ? (view.left + view.symbols.right * view.scale - view.boresight.x) * 0.55 : 112, view || w > h ? 112 : Math.max(44, nose.y - top - 160)), a = p.behind ? Math.atan2(nose.y - p.y, nose.x - p.x) : Math.atan2(p.y - nose.y, p.x - nose.x);
        if (d.left[d.chosen] && !nose.behind && d.lock > 0) {
          if (d.chosen === 'radar') {
            g.lineWidth = held ? 2.2 : 1.6; if (!held) g.setLineDash([9, 8]);
            g.beginPath(); g.arc(nose.x, nose.y, R, 0, 7); g.stroke(); g.setLineDash([]);
            const k = Math.min(1.12, off / CONE('radar')) * R; g.beginPath(); g.arc(nose.x + Math.cos(a) * k, nose.y + Math.sin(a) * k, 4.5, 0, 7); g.fill();
          } else if (!held) {
            // The seeker looks about until it has the jet's heat; then the diamond stands for it.
            const k = Math.min(1, d.lock * 1.1), stray = (1 - d.lock) * 26, x = nose.x + ((p.behind ? nose.x : p.x) - nose.x) * k + Math.sin(now / 90) * stray, y = nose.y + ((p.behind ? nose.y : p.y) - nose.y) * k + Math.cos(now / 67) * stray;
            g.lineWidth = 1.8; g.setLineDash([6, 5]); g.beginPath(); g.arc(x, y, Math.max(22, s * 1.7), 0, 7); g.stroke(); g.setLineDash([]);
          }
          // The scale: the bracket is where a missile reaches, its thick part where it can hardly miss.
          const side = view ? Math.max(nose.x + R + 24, view.left + view.symbols.right * view.scale + 26) : nose.x + R + 24, x = Math.min(w - 58, side), tall = Math.min(150, R * 1.5), y0 = (view ? view.boresight.y + 20 : nose.y) + tall / 2, full = z.most * 1.2, at = (n: number) => y0 - Math.min(1, n / full) * tall;
          g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 - tall); g.stroke();
          g.beginPath(); for (const n of [z.least, z.most]) { g.moveTo(x, at(n)); g.lineTo(x + 11, at(n)); } g.stroke();
          g.lineWidth = 4.5; g.beginPath(); g.moveTo(x + 9, at(z.least)); g.lineTo(x + 9, at(z.sure)); g.stroke();
          const y = at(far); g.beginPath(); g.moveTo(x - 2, y); g.lineTo(x - 13, y - 6); g.lineTo(x - 13, y + 6); g.closePath(); g.fill();
          g.font = '700 13px Arial, sans-serif'; text(d.chosen === 'radar' ? 'RADAR' : 'HEAT', x + 4, y0 - tall - 8); text((far / 1000).toFixed(1), x + 34, y + 5);
        }
        const meets = d.meets;
        if (meets !== null) { g.font = '700 17px Arial, sans-serif'; text(`IMPACT ${Math.ceil(meets)} s`, nose.behind ? w / 2 : nose.x, nose.behind ? high / 2 : Math.min(low - 6, nose.y + R + 22)); }
        if (seen(p)) {
          corners(p.x, p.y, s, far, good, gun || !held || !d.left[d.chosen]); if (e.ace && meets === null) { g.font = '700 14px Arial, sans-serif'; text(title(e), p.x, p.y + s + 50); }
          if (held && !gun && d.left[d.chosen]) { const k = s * 2.1; g.save(); g.beginPath(); g.rect(0, 0, w, h); apart(); g.lineWidth = 1.7; g.beginPath(); g.moveTo(p.x, p.y - k); g.lineTo(p.x + k, p.y); g.lineTo(p.x, p.y + k); g.lineTo(p.x - k, p.y); g.closePath(); g.stroke(); g.restore(); }
          const fired = d.missiles.some((x) => x.own && x.foe === e && !x.after), say = good ? 'SHOOT' : d.waiting ? '' : ready && !fired ? 'FIRE' : '';
          // Steady: it reaches. Flashing: now.
          if (say && (blink || (say === 'FIRE' && far > z.sure))) { g.font = `700 ${far > z.sure && !good ? 16 : 21}px Arial, sans-serif`;
            // On a free spot, or the heading's figures run through it
            const half = g.measureText(say).width / 2 + 3, y = p.y - s * 2.1 - 12; if (view && !snowy) { g.clearRect(p.x - half, y - 17, half * 2, 20); darken(p.x - half, y - 17, half * 2, 20); } text(say, p.x, y); }
        } else pointer(e.pos, f, c, view ? sill(view) : high);
      }
      // On a narrow phone the button for looking at the jet stands at the left edge, beside the figures.
      const across = 222, [mid, y] = corner(across, top, view), x = view && w < 460 && h > w ? Math.max(mid, w - 12 - across) : mid, hurt = Math.round(d.health * 100), plane = Math.round(d.plane.health * 100);
      const friendly = d.role === 'chased' ? { name: 'BURGUT', value: `${d.mateLeft} s`, color: d.mateLeft < 20 ? RED : AMBER }
        : plane < 100 || d.plane.shotAt ? { name: 'HUMO', value: `${plane}%`, color: d.plane.shotAt || plane < 45 ? RED : AMBER } : { name: 'TIME [VAQT]', value: minutes(Math.floor(d.time)) };
      let under = 6 + cells([{ name: 'KILLS [URILDI]', value: `${d.downed} / ${FOES}` }, { name: 'SCORE [BALL]', value: String(d.points) }, friendly], x, y, across / 3);
      if (hurt < 100) under = 6 + wounds(d.torn, hurt, x, under, across);
      const threat = d.threat(f);
      if (threat) under += incoming(threat.missile.at, threat.far, f, eye, place, top, low, !!view, x, under, across);
      else if (d.behind(f) && blink) cells([{ name: 'BANDIT [RAQIB]', value: 'On your six [Orqangizda]', color: RED }], x, under, across);
      else if (d.spiked && blink) cells([{ name: 'WARNING [DIQQAT]', value: 'Locking on to you [Nishonga olyapti]', color: AMBER }], x, under, across);
      g.restore();
    },

    /** Where the signs stood when last drawn: x, y, width, height. The lesson points at them. */
    places,

    /** The lowest edge of the counters and alarms; for a moment longer than they stand there, because an alarm blinks */
    foot() { const now = performance.now(); if (foot >= held || now - heldAt > 1500) { held = foot; heldAt = now; } return held; },

    draw(f: Flight, eye: PerspectiveCamera, view: View, range?: Gun & { missilesLeft?: number }) {
      g.clearRect(0, 0, w, h);
      const project = (direction: Vector3) => {
        v.copy(direction).applyQuaternion(q.copy(eye.quaternion).invert());
        const d = view.focal / Math.max(-v.z, 0.05);
        return { x: view.boresight.x + v.x * d, y: view.boresight.y - v.y * d };
      };

      g.save();
      const glass = view.symbols, pane = new Path2D();
      glass.outline.forEach(([x, y], i) => {
        if (i) pane.lineTo(view.left + x * view.scale, view.top + y * view.scale); else pane.moveTo(view.left + x * view.scale, view.top + y * view.scale);
      });
      // The glass itself reaches down to the hood, the signs end a little above it.
      const plate = glass.foot ? new Path2D() : pane;
      if (glass.foot) { const all = [...glass.outline.filter(([, y]) => y < 800), ...glass.foot]; all.sort((a, b) => Math.atan2(a[1] - 700, a[0] - 557) - Math.atan2(b[1] - 700, b[0] - 557)); all.forEach(([x, y], i) => { if (i) plate.lineTo(view.left + x * view.scale, view.top + y * view.scale); else plate.moveTo(view.left + x * view.scale, view.top + y * view.scale); }); }
      // By day the plate's cut edge catches the light. At night there is none to catch.
      if (glass.rim && WEATHER.uNight.value > 0) {
        const edges = new Path2D(); glass.rim.forEach(([x, y], i) => { if (i) edges.lineTo(view.left + x * view.scale, view.top + y * view.scale); else edges.moveTo(view.left + x * view.scale, view.top + y * view.scale); });
        g.fillStyle = 'rgba(3,5,8,.6)'; g.fill(edges);
      }
      g.clip(pane);

      const tl = { x: view.left + glass.left * view.scale, y: view.top + glass.top * view.scale };
      const br = { x: view.left + glass.right * view.scale };
      const gw = br.x - tl.x, plain = gw / (glass.helmet ? 220 : 182);
      // On an upright phone the F-22's and F/A-18E's glass is a thumb wide: the figures stay large enough to read, and there are fewer of them.
      const tight = !glass.helmet && plain < 0.78, u = tight ? 0.8 : plain;
      const night = WEATHER.uNight.value > 0;
      outlined = glass.helmet && !night;
      tint = `rgba(6,14,12,${night ? 0.055 : tight ? 0.2 : 0.238})`;
      tinted = tight || !glass.helmet && !night ? plate : null;
      const cx = (tl.x + br.x) / 2;
      g.strokeStyle = g.fillStyle = ink;
      g.lineWidth = Math.max(1.4, 1.7 * u);
      // Green on a white cloud needs a dark edge.
      g.shadowColor = edge; g.shadowBlur = blur;
      const font = (size: number, weight = 600) => { g.font = `${weight} ${Math.round(size * u)}px Arial, sans-serif`; };

      const { pitch, bank, heading } = f.attitude();
      const nose = project(dir.set(0, 0, -1).applyQuaternion(f.quat));

      // Pitch ladder
      const flatHeading = new Quaternion().setFromAxisAngle(v.set(0, 1, 0), -heading);
      const at = (deg: number, side: number) =>
        // To the side by the same width at every height: measured along the horizon the lines would close up near the vertical.
        project(dir.set(Math.tan(side * DEG), Math.sin(deg * DEG), -Math.cos(deg * DEG)).applyQuaternion(flatHeading).normalize());
      const centre = Math.round(pitch / DEG / 5) * 5;
      font(11);
      const span = glass.helmet ? 10 : 15;
      // With room for everything the ladder breaks off at the boxes, the lists, the glide path, the landing word and a warning.
      const keep: number[][] = [];
      if (!tight && !glass.helmet) {
        const down = f.controls.gearDown, low = f.heightAboveGround < 450;
        keep.push([tl.x + 3 * u, nose.y - 24 * u, 38 * u, 36 * u], [tl.x + 3 * u, nose.y + 12 * u, 50 * u, (down ? 30 : 43) * u], [br.x - 47 * u, nose.y - 24 * u, 46 * u, 36 * u], [br.x - 47 * u, nose.y + 12 * u, 46 * u, (low ? 30 : 16) * u]);
        if (down && !f.onGround) {
          const p = project(dir.copy(f.vel).normalize()), off = (f.alpha - f.spec.approach.angle) / DEG, mid = p.y - clamp(off * 5.2, -30, 30) * u;
          keep.push([br.x - 62 * u, nose.y - 31 * u, 16 * u, 62 * u], [p.x - 66 * u, mid - 14 * u, 54 * u, 28 * u]);
        }
        if (warning(f)[1] >= 15) keep.push([cx - 42 * u, Math.max(nose.y - 34 * u, tl.y + 48 * u) - 18 * u, 84 * u, 24 * u]);
      }
      const kept = (x: number, y: number) => keep.some(([a, b, wide, tall]) => x > a - 8 * u && x < a + wide + 8 * u && y > b - 6 * u && y < b + tall + 6 * u);
      g.save();
      for (const [a, b, wide, tall] of keep) { g.beginPath(); g.rect(0, 0, w, h); g.rect(a, b, wide, tall); g.clip('evenodd'); }
      const beside = (y: number) => tight && y > nose.y - 24 * u && y < nose.y + 44 * u;
      for (let d = centre - span; d <= centre + span; d += 5) {
        if (Math.abs(d) > 85) continue;
        const inner = d === 0 ? 1.4 : glass.helmet ? 2 : 1.5, outer = d === 0 ? glass.helmet ? 15 : 9 : glass.helmet ? 5 : 3.4;
        for (const s of [1, -1]) {
          // On the F/A-18 the outer ends lean to the horizon by half the angle of the line, so that even without it in sight the way back is seen.
          const a = at(d, s * inner), b = at(glass.bent ? d - Math.tan(d * DEG / 2) * (outer - inner) : d, s * outer);
          if (Math.min(a.y, b.y) < tl.y + 52 * u) continue;
          g.setLineDash(d < 0 ? [4 * u, 3 * u] : []);
          g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y);
          if (d) {
            const down = Math.sign(d) * 5 * u;
            g.lineTo(b.x - Math.sin(-bank) * down, b.y + Math.cos(bank) * down);
          }
          g.stroke();
          // The figures lie along their line, so upside down they stand on their heads.
          if (d && !beside(b.y) && !kept(b.x + Math.cos(bank) * s * 8 * u, b.y - Math.sin(bank) * s * 8 * u)) { g.save(); g.translate(b.x, b.y); g.rotate(Math.atan2((b.y - a.y) * s, (b.x - a.x) * s)); text(String(Math.abs(d)), s * 8 * u, 4 * u); g.restore(); }
        }
      }
      g.restore(); g.setLineDash([]);

      { const a = at(0, 0); places.horizon = [cx - gw * 0.42, a.y - 9 * u, gw * 0.84, 18 * u]; places.nose = [nose.x - 11 * u, nose.y - 6 * u, 22 * u, 14 * u]; }

      // Nose cross; the gun has one of its own
      if (!range) {
      g.beginPath();
      g.moveTo(nose.x - 9 * u, nose.y); g.lineTo(nose.x - 4 * u, nose.y); g.lineTo(nose.x, nose.y + 4 * u);
      g.lineTo(nose.x + 4 * u, nose.y); g.lineTo(nose.x + 9 * u, nose.y);
      g.stroke();
      }

      // Words that must stay legible are written last, on a cleared spot.
      let last = () => {}, held = false, said: [number, number, number, number] | null = null;
      // Flight path marker
      if (f.speed > 15) {
        const p = project(dir.copy(f.vel).normalize());
        const r = 5.5 * u;
        // Where the glass ends the marker stops and flashes: it no longer tells the true way.
        if (!glass.helmet) {
          const low = view.top + Math.max(...glass.outline.map(([, y]) => y)) * view.scale - 5 * r, y = clamp(p.y, tl.y + 34 * u, low), [from, to] = across(glass.outline, (y - view.top) / view.scale), x = clamp(p.x, Math.max(tl.x, view.left + from * view.scale) + 3.2 * r, Math.min(br.x, view.left + to * view.scale) - 3.2 * r);
          held = Math.hypot(p.x - x, p.y - y) > 1; p.x = x; p.y = y;
        }
        places.path = [p.x - 2.8 * r, p.y - 2.2 * r, 5.6 * r, 3.6 * r];
        if (!held || Math.floor(performance.now() / 160) % 4) {
        g.beginPath(); g.arc(p.x, p.y, r, 0, 7);
        g.moveTo(p.x - r, p.y); g.lineTo(p.x - 2.6 * r, p.y);
        g.moveTo(p.x + r, p.y); g.lineTo(p.x + 2.6 * r, p.y);
        g.moveTo(p.x, p.y - r); g.lineTo(p.x, p.y - 2 * r);
        g.stroke();
        }
        // Wheels out: a bracket at the marker's left wing. In its middle the angle to the air is right for landing; above it the jet is too slow, below too fast.
        if (f.controls.gearDown && !f.onGround) {
          const off = (f.alpha - f.spec.approach.angle) / DEG, tall = 11 * u, mid = p.y - clamp(off * 5.2, -30, 30) * u, good = Math.abs(off) < 2, word = good ? 'ON SPEED' : off > 0 ? 'SLOW' : 'FAST';
          // With the wind from the right the marker stands near the left edge of a narrow glass: bracket and word go over to its other side, or they would be cut and lie on it.
          // The longest word decides, and a little slack, so that they do not jump to and fro.
          font(10.5, 700); const [edge_] = glass.helmet ? [tl.x] : across(glass.outline, (mid - view.top) / view.scale).map((v) => Math.max(tl.x, view.left + v * view.scale));
          const room = p.x - 3.4 * r - 9 * u - g.measureText('ON SPEED').width - edge_; swapped = room < (swapped ? 8 * u : 0);
          const side = swapped ? 1 : -1, x = p.x + 3.4 * r * side, wide = g.measureText(word).width + 4 * u, left = swapped ? x + 3 * u : x - 7 * u - wide;
          places.bracket = [swapped ? x - 8 * u : x - 46 * u, mid - tall - 2 * u, 54 * u, 2 * tall + 4 * u];
          g.save(); g.lineWidth *= good ? 1.7 : 1;
          g.beginPath(); g.moveTo(x - 5 * u * side, mid - tall); g.lineTo(x, mid - tall); g.lineTo(x, mid + tall); g.lineTo(x - 5 * u * side, mid + tall); g.moveTo(x, mid); g.lineTo(x - 5 * u * side, mid); g.stroke(); g.restore();
          said = [left + wide / 2, mid, wide * 0.72, 15 * u];
          last = () => { font(10.5, 700); g.clearRect(left, mid - 7 * u, wide + 4 * u, 14 * u); text(word, x + 5 * u * side, mid + 4 * u, swapped ? 'left' : 'right'); };
        }
      }

      // Glide slope and centre line, when lined up for landing
      const { togo, side, dir: way, lined } = inbound(f.pos, f.vel, heading), coming = way > 0 ? Math.abs(side) < togo * 0.5 && Math.cos(heading) > 0.5 : lined;
      if (togo > 300 && togo < 16_000 && coming && !f.onGround && f.controls.gearDown) {
        const vertical = Math.atan2(f.pos.y - GEAR_LENGTH, togo) / DEG - 3;
        const lateral = Math.atan2(side, togo + 1500) / DEG;
        const clip = (x: number, m: number) => Math.max(-m, Math.min(m, x));
        const span = 26 * u;
        const gx = br.x - 54 * u, gy = nose.y;
        const ly = tl.y + 42 * u;
        places.slope = [gx - 8 * u, gy - span - 5 * u, 16 * u, 2 * span + 10 * u]; places.centre = [cx - span - 5 * u, ly - 8 * u, 2 * span + 10 * u, 16 * u];
        g.beginPath();
        for (const i of [-1, -0.5, 0.5, 1]) {
          g.moveTo(gx + 1.5 * u, gy + i * span); g.arc(gx, gy + i * span, 1.5 * u, 0, 7);
          g.moveTo(cx + i * span + 1.5 * u, ly); g.arc(cx + i * span, ly, 1.5 * u, 0, 7);
        }
        g.moveTo(gx - 5 * u, gy); g.lineTo(gx + 5 * u, gy);
        g.moveTo(cx, ly - 5 * u); g.lineTo(cx, ly + 5 * u);
        g.stroke();
        const diamond = (x: number, y: number) => {
          g.beginPath(); g.moveTo(x, y - 5 * u); g.lineTo(x + 4 * u, y); g.lineTo(x, y + 5 * u); g.lineTo(x - 4 * u, y); g.closePath(); g.fill();
        };
        diamond(gx, gy + clip(vertical / 1.2, 1) * span);
        diamond(cx - clip(lateral / 2.5, 1) * span, ly);
      }

      // Speed and height boxes
      const boxY = nose.y;
      const box = (x: number, value: string, bw: number) => {
        g.clearRect(x, boxY - 10 * u, bw, 20 * u);
        if (outlined) { const wide = g.lineWidth; g.save(); g.strokeStyle = 'rgba(0,26,12,.55)'; g.lineWidth = wide + 2; g.strokeRect(x, boxY - 10 * u, bw, 20 * u); g.restore(); }
        g.strokeRect(x, boxY - 10 * u, bw, 20 * u);
        font(14, 700); text(value, x + bw / 2, boxY + 5 * u);
      };
      const lx = tl.x + (tight ? 0 : 5 * u), rx = br.x - (tight ? 43 : 47) * u;
      box(lx, String(Math.round(Math.max(readings.speed * KNOTS, f.spec.leastShown ?? 0))), 34 * u);
      box(rx + 2 * u, String(Math.round(readings.height * FEET / 10) * 10), 42 * u);
      places.speed = [lx, boxY - 25 * u, 34 * u, 36 * u]; places.height = [rx + 2 * u, boxY - 25 * u, 42 * u, 36 * u]; boxes = [places.speed, places.height, [lx, boxY + 14 * u, 46 * u, (glass.helmet && range ? 96 : 54) * u], [rx, boxY + 12 * u, 46 * u, (f.heightAboveGround < 450 ? 30 : 16) * u]]; scale = tl.y + 32 * u;
      places.climb = [br.x - 42 * u, boxY + 14 * u, 40 * u, 14 * u]; places.list = [lx - 1 * u, boxY + 14 * u, 44 * u, 40 * u];
      places.heading = [cx - gw * 0.32, tl.y + 2 * u, gw * 0.64, 30 * u]; places.alarm = [cx - gw * 0.3, tl.y + 34 * u, gw * 0.6, 22 * u];
      font(11.5);
      text('kt', lx + 17 * u, boxY - 14 * u);
      text('ft', rx + 23 * u, boxY - 14 * u);
      // The ladder breaks off around the list, or its figures get lost between the lines in a bank.
      // Gear down the Mach number goes: it tells nothing then, and the landing word stands there.
      const wheels = !glass.helmet && f.controls.gearDown;
      g.clearRect(lx - 2 * u, boxY + 15 * u, 42 * u, (glass.helmet ? 53 : tight ? glass.peak && readings.peak >= PEAK_FROM ? 26 : 13 : wheels ? 26 : 39) * u);
      text(`G ${readings.load.toFixed(1)}`, lx, boxY + 25 * u, 'left');
      if (!tight) { text(`α ${Math.round(readings.alpha / DEG) || 0}°`, lx, boxY + 38 * u, 'left'); if (!wheels) text(`M ${readings.mach.toFixed(2)}`, lx, boxY + 51 * u, 'left'); }
      // The F-16 and the F/A-18 keep the hardest pull of the flight on the glass.
      if (glass.peak && readings.peak >= PEAK_FROM) text(`MAX ${readings.peak.toFixed(1)}`, lx, boxY + (tight ? 38 : 64) * u, 'left');
      if (glass.helmet) {
        text(`GS ${Math.round(readings.ground * KNOTS)}`, lx, boxY + 64 * u, 'left');
        // Weapon, rounds, and whether it may fire
        if (range) [['A-A'], ...(range.missilesLeft === undefined ? [] : [[`AAM ${range.missilesLeft}`]]), [`GUN ${range.rounds}`], [range.loading ? `WAIT ${Math.ceil(range.loading)}` : 'RDY']].slice(0, range.missilesLeft === undefined || range.loading ? 4 : 3).forEach(([s], i) => text(s, lx, boxY + (84 + i * 13) * u, 'left'));
        // Bank scale below, with a pointer. It gives way where the flight path marker comes, and is gone on the way to land: there the runway shows behind it.
        const by = nose.y + 30 * u, br_ = 66 * u, mark = places.path, mx = mark ? mark[0] + mark[2] / 2 - nose.x : 0, my = mark ? mark[1] + mark[3] / 2 - by : 0;
        const clear = f.controls.gearDown && !f.onGround ? 0 : my < 0.5 * Math.abs(mx) ? 1 : clamp((Math.abs(Math.hypot(mx, my) - br_) / u - 15) / 9, 0, 1);
        if (clear > 0.02) {
        g.save(); g.globalAlpha *= clear; g.beginPath();
        for (const d of [-45, -30, -20, -10, 0, 10, 20, 30, 45]) {
          const a = Math.PI / 2 + d * DEG, l = d % 30 ? 4 * u : 7 * u;
          g.moveTo(nose.x + Math.cos(a) * br_, by + Math.sin(a) * br_); g.lineTo(nose.x + Math.cos(a) * (br_ + l), by + Math.sin(a) * (br_ + l));
        }
        const a = Math.PI / 2 + clamp(bank, -50 * DEG, 50 * DEG), px = nose.x + Math.cos(a) * (br_ - 2 * u), py = by + Math.sin(a) * (br_ - 2 * u);
        g.moveTo(px, py); g.lineTo(px - Math.cos(a - 0.5) * 8 * u, py - Math.sin(a - 0.5) * 8 * u); g.lineTo(px - Math.cos(a + 0.5) * 8 * u, py - Math.sin(a + 0.5) * 8 * u); g.closePath();
        g.stroke(); g.restore();
        }
      }
      const vs = Math.round(readings.climb * FEET * 60 / 50) * 50;
      text(`${vs > 0 ? '+' : ''}${vs}`, br.x - 5 * u, boxY + 25 * u, 'right');
      // Radar height: straight down to the ground below, which is not always as low as the runway.
      // On a narrow glass it goes over to the left while the runway or the flight path marker is where it stands.
      if (f.heightAboveGround < 450) {
        const under = (d: Vector3) => { const p = project(d); return d.dot(f.vel) > 0 && p.x > br.x - 58 * u && p.y > boxY + 16 * u && p.y < boxY + 62 * u; };
        const away = tight && f.controls.gearDown && !f.onGround && (under(dir.copy(f.vel).normalize()) || [1, -1].some((end) => under(dir.set(0, 0, RUNWAY.halfLength * end).sub(f.pos).normalize())));
        const words = `R ${Math.round(Math.max(0, readings.above) * FEET)}`, y = boxY + (away && glass.peak && readings.peak >= PEAK_FROM ? 51 : 38) * u;
        if (away) { g.clearRect(lx - 2 * u, y - 11 * u, 42 * u, 13 * u); text(words, lx, y, 'left'); } else text(words, br.x - 5 * u, y, 'right');
      }

      // Heading tape
      const top = tl.y + 22 * u, deg = (heading + BEARING) / DEG;
      font(11.5);
      g.beginPath();
      for (let d = Math.ceil((deg - 14) / 5) * 5; d <= deg + 14; d += 5) {
        const x = cx + (d - deg) * 4.6 * u;
        const ten = d % 10 === 0;
        g.moveTo(x, top); g.lineTo(x, top - (ten ? 6 : 3.5) * u);
        if (ten) text(String(((d + 360) % 360) / 10).padStart(2, '0'), x, top - 8 * u);
      }
      g.moveTo(cx, top + 2 * u); g.lineTo(cx - 3.5 * u, top + 8 * u); g.lineTo(cx + 3.5 * u, top + 8 * u); g.closePath();
      g.stroke();

      last();
      // Below the heading tape, even when the nose points at it
      const gap = glass.chevrons ? closing(f) : null;
      if (gap !== null) {
        const k = (tight ? 0.7 : 1) * u, far = cx - gap * 40 * k, y = Math.max(nose.y, tl.y + 74 * u), a = 30 * k, b = 24 * k;
        g.save(); g.beginPath(); g.rect(0, 0, w, h); apart(); g.lineWidth = (gap ? 2 : 3.2) * u; g.beginPath();
        for (const s of [1, -1]) { const tip = cx - (cx - far) * s; g.moveTo(tip - a * s, y - b); g.lineTo(tip, y); g.lineTo(tip - a * s, y + b); }
        if (gap || Math.floor(performance.now() / 140) % 3) g.stroke();
        g.restore();
      }
      const [alarm, size] = warning(f);
      if (alarm) {
        font(size, 700);
        // Little fuel or a dead engine is no matter of seconds: the word stands lower, clear of what flies ahead.
        const y = size === 13 ? Math.max(nose.y, tl.y + 82 * u) + (tight ? 62 : 84) * u : Math.max(nose.y - 34 * u, tl.y + 48 * u), half = g.measureText(alarm).width / 2 + 4 * u;
        g.clearRect(cx - half, y - size * u, half * 2, (size + 5) * u); text(alarm, cx, y);
      }
      // Behind everything written so far, so that a cleared spot is shaded as well
      g.globalCompositeOperation = 'destination-over'; g.shadowBlur = 0;
      // Against snow a pilot lowers the dark visor: a shade behind the signs, without an edge, so that green can be read on white.
      if (snowy) {
        const r = gw * 0.72, y = view.boresight.y + 32 * u, shade = g.createRadialGradient(cx, y, r * 0.35, cx, y, r);
        // At dawn and over fog a light one does, and on final next to none: it would turn the runway's lamps grey.
        const pale = WEATHER.uDawn.value + WEATHER.uFog.value > 0, deep = !pale ? 0.42 : f.controls.gearDown ? 0.05 : WEATHER.uFog.value > 0 ? 0.36 : 0.18;
        shade.addColorStop(0, `rgba(6,16,20,${deep})`); shade.addColorStop(1, 'rgba(6,16,20,0)');
        g.save(); g.translate(0, y * 0.2); g.scale(1, 0.8); g.fillStyle = shade; g.fillRect(cx - r, y - r, 2 * r, 2 * r); g.restore();
        // On final that is too little for the figures before a bright sky. Soft shade behind them and the landing word only: the runway between them keeps its lamps.
        // A real display is turned up instead; here green cannot get brighter than the screen.
        if (pale && f.controls.gearDown && !glass.helmet) for (const [x, y, a, b] of [[lx + 22 * u, boxY + (tight ? 8 : 12) * u, 46 * u, (tight ? 34 : 46) * u], [rx + 23 * u, boxY + 8 * u, 46 * u, 46 * u], [cx, tl.y + 20 * u, gw * 0.42, 22 * u], ...(said ? [said] : [])]) {
          const soft = g.createRadialGradient(0, 0, 0.45, 0, 0, 1); for (const [d, part] of [[0, 1], [0.35, 0.82], [0.7, 0.3], [1, 0]]) soft.addColorStop(d, `rgba(6,16,20,${0.22 * part})`);
          g.save(); g.translate(x, y); g.scale(a * 1.25, b * 1.25); g.fillStyle = soft; g.fillRect(-1, -1, 2, 2); g.restore();
        }
      }

      g.restore();
      // The plate takes a little of the daylight, and the signs stand out by it.
      if (tinted) { g.save(); g.clip(tinted); g.globalCompositeOperation = 'destination-over'; g.fillStyle = tint; g.fillRect(0, 0, w, h); g.restore(); }
    },
  };
}
