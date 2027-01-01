import { clamp } from './maths';
/** What a game controller or a flight stick asks for. `gas` is how fast the lever moves, `lever` where a stick's own lever stands. */
export interface Asked { on: boolean; x: number; y: number; yaw: number; gas: number; lever: number | null; lookX: number; lookY: number; brake: boolean; pressed: Act[]; name: string }
export type Act = 'switch' | 'gear' | 'flap' | 'camera' | 'speedbrake' | 'auto' | 'pause' | 'wing';
const dead = (v: number, d = .09) => { const a = Math.abs(v); return a < d ? 0 : Math.sign(v) * (a - d) / (1 - d); };
/** Buttons of a controller whose layout the browser knows, W3C's "standard gamepad". */
const KNOWN: Record<number, Act> = { 0: 'switch', 2: 'gear', 3: 'camera', 9: 'pause', 12: 'auto', 13: 'speedbrake', 14: 'flap', 15: 'wing' };
/** A flight stick has no agreed layout: the first ones are taken in this order, the trigger brakes. */
const STICK: Record<number, Act> = { 1: 'switch', 2: 'gear', 3: 'camera', 4: 'flap', 5: 'speedbrake', 6: 'auto', 7: 'wing', 8: 'pause' };
export class Gamepads {
  private was = new Map<number, boolean[]>(); private rest = new Map<number, number>(); private used = new Set<number>();
  read(list: (Gamepad | null)[]): Asked {
    const o: Asked = { on: false, x: 0, y: 0, yaw: 0, gas: 0, lever: null, lookX: 0, lookY: 0, brake: false, pressed: [], name: '' };
    for (const g of list) {
      if (!g || !g.connected) continue; const a = g.axes, b = g.buttons, known = g.mapping === 'standard', map = known ? KNOWN : STICK, old = this.was.get(g.index) ?? b.map(() => true); o.name = g.id;
      b.forEach((k, i) => { if (k.pressed && !old[i] && map[i]) o.pressed.push(map[i]); }); this.was.set(g.index, b.map((k) => k.pressed));
      o.x += dead(a[0] ?? 0); o.y += dead(a[1] ?? 0);
      if (known) { o.yaw += (b[5]?.pressed ? 1 : 0) - (b[4]?.pressed ? 1 : 0); o.gas += (b[7]?.value ?? 0) - (b[6]?.value ?? 0); o.brake ||= !!b[1]?.pressed; o.lookX += dead(a[2] ?? 0, .14); o.lookY += dead(a[3] ?? 0, .14); }
      else { const l = a.length > 3 ? 3 : 2; if (a.length > 3) o.yaw += dead(a[2], .16); const v = a[l]; if (v !== undefined) { /* the lever counts only once it has been moved */ if (!this.rest.has(g.index)) this.rest.set(g.index, v); if (Math.abs(v - this.rest.get(g.index)!) > .12) this.used.add(g.index); if (this.used.has(g.index)) o.lever = clamp((1 - v) / 2); } o.brake ||= !!b[0]?.pressed; }
    }
    o.x = clamp(o.x, -1, 1); o.y = clamp(o.y, -1, 1); o.yaw = clamp(o.yaw, -1, 1); o.on = Math.hypot(o.x, o.y) > 0; return o;
  }
}
