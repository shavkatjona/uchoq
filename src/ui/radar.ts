import type { Vector3 } from 'three';
import { clamp, type Flight } from '../sim/flight';
import { MILE } from './units';

const SEEN = 60 * Math.PI / 180, GREEN = '#5dff8c', CYAN = '#6fd7ff', WHITE = '#f2f6f2', S = 320;
/** From left to right and back takes the antenna this long, in seconds (by judgement) */
const SWEEP = 5;

/** Where something stands on the radar's picture, -1 to 1 across and 0 to 1 up; null: out of its sight */
export function echo(at: Vector3, f: Flight, reach: number): [number, number] | null {
  const { heading } = f.attitude(), dx = at.x - f.pos.x, dy = at.y - f.pos.y, dz = at.z - f.pos.z, flat = Math.hypot(dx, dz), far = Math.hypot(flat, dy);
  let side = Math.atan2(dx, -dz) - heading; side = Math.atan2(Math.sin(side), Math.cos(side));
  if (far > reach || Math.abs(side) > SEEN || Math.abs(Math.atan2(dy, flat)) > SEEN) return null;
  return [side / SEEN, far / reach];
}

/**
 * The F-16's radar in search: the angle to the side runs across, the distance up, so the whole lower edge is the jet itself. Range in the corner, what it finds as
 * white squares, a blue line where the antenna looks (codex.uoaf.net, "Air-to-air radar"). The words, the marks at the edges and the horizon line are from memory.
 */
export function radar(c: CanvasRenderingContext2D, f: Flight, list: readonly Vector3[], small: boolean) {
  // Target practice is flown within two miles; the real radar's shortest picture is longer, from memory five.
  const near = list.length > 0, miles = near ? 2 : 20, { pitch, bank } = f.attitude();
  const l = 18, r = S - 18, t = small ? 52 : 44, b = S - 30, cx = S / 2, cy = (t + b) / 2;
  c.fillStyle = '#050c08'; c.fillRect(0, 0, S, S);
  c.save(); c.beginPath(); c.rect(l, t, r - l, b - t); c.clip();
  // The blue line goes to and fro.
  const beat = (performance.now() / 1000 % SWEEP) / SWEEP, look = beat < 0.5 ? beat * 4 - 1 : 3 - beat * 4, x = cx + look * (r - l) / 2;
  c.strokeStyle = CYAN; c.lineWidth = small ? 4 : 2; c.beginPath(); c.moveTo(x, t); c.lineTo(x, b); c.stroke();
  // Horizon line with a gap for the jet, tips bent down
  c.save(); c.translate(cx, cy); c.rotate(-bank); c.translate(0, clamp(pitch * 180 / Math.PI, -40, 40) * 2.4);
  c.beginPath(); for (const s of [-1, 1]) { c.moveTo(s * 28, 0); c.lineTo(s * 96, 0); c.lineTo(s * 96, 13); } c.stroke(); c.restore();
  c.fillStyle = WHITE;
  for (const at of list) { const e = echo(at, f, miles * MILE); if (e) { const k = small ? 20 : 12; c.fillRect(cx + e[0] * (r - l) / 2 - k / 2, b - e[1] * (b - t) - k / 2, k, k); } }
  c.restore();
  // Marks for angle and distance along the edges
  c.strokeStyle = GREEN; c.lineWidth = small ? 3 : 2; c.beginPath();
  for (const s of [-0.5, 0, 0.5]) { const X = cx + s * (r - l) / 2; c.moveTo(X, b); c.lineTo(X, b - (s ? 9 : 15)); }
  for (const s of [0.25, 0.5, 0.75]) { const Y = b - s * (b - t); c.moveTo(r, Y); c.lineTo(r - 10, Y); c.moveTo(l, Y); c.lineTo(l + 10, Y); }
  c.stroke();
  // Where the antenna looks to the side, below the picture
  c.strokeStyle = CYAN; c.lineWidth = small ? 5 : 3; c.beginPath(); c.moveTo(x - 9, b + 15); c.lineTo(x + 9, b + 15); c.moveTo(x, b + 15); c.lineTo(x, b + 3); c.stroke();
  c.font = `700 ${small ? 42 : 24}px Arial, sans-serif`; c.fillStyle = GREEN; c.textAlign = 'left'; c.fillText(String(miles), l - 8, small ? 40 : 32);
  c.textAlign = 'right'; c.fillText(small ? 'RWS' : 'CRM  RWS', r + 8, small ? 40 : 32);
}
