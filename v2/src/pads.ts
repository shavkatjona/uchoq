/** The controls on the screen: which of them the pilot needs now, and the page that shows where each one is. */
import { clamp } from './maths';

/** `gas` 1 open it, -1 close it. `stick` 1 move it all round, 2 pull it. */
export interface Ask { gas: -1 | 0 | 1; brake: boolean; stick: 0 | 1 | 2; }
export interface Now { step: string; /** knots over the ground and through the air */ gs: number; kt: number; lever: number; ground: boolean; agl: number; app: number; cruise: number; /** something else holds the speed */ held: boolean; braking: boolean; airbrake: boolean; /** metres to the stop line */ line: number; }
const GROUND = /^(taxi|line|vacate|home)$/;
export function asks(n: Now): Ask {
  const a: Ask = { gas: 0, brake: false, stick: 0 }, s = n.step, open = n.lever > .03;
  /** Too fast: first the throttle, and only once it is shut the brake. */
  const slower = (brake = true) => { if (open) a.gas = -1; else a.brake = brake; };
  if (s === 'check') a.stick = 1;
  else if (GROUND.test(s) && n.ground) { if (n.gs > 27) slower(); else if (n.gs < 3 && n.lever < .1) a.gas = 1; }
  else if (s === 'hold') { if (n.line > 45 && n.gs < 3 && n.lever < .1) a.gas = 1; else if (n.line < 45) { if (open) a.gas = -1; a.brake = true; } }
  else if (s === 'run') { a.brake = !n.braking; if (n.lever < .4) a.gas = 1; }
  else if (s === 'roll') { if (n.lever < .95) a.gas = 1; }
  else if (s === 'rotate') a.stick = 2;
  else if (s === 'slow' || s === 'stand') { if (open) a.gas = -1; a.brake = !n.braking; }
  else if (!n.ground && !n.held) {
    if (s === 'out') { if (n.kt < n.cruise - 90 && n.lever < .6) a.gas = 1; }
    else if (s === 'back' || s === 'down') { if (n.kt > (s === 'down' ? 250 : 320)) slower(!n.airbrake); else if (n.kt < n.app + 15 && n.lever < .5) a.gas = 1; }
    else if (s === 'final') { if (n.agl < 5) { if (open) a.gas = -1; } else if (n.kt > n.app + 14) slower(!n.airbrake); else if (n.kt < n.app - 7) a.gas = 1; }
  }
  return a;
}

/** One control on the page: its number stands on the control itself. */
export interface Spot { e: HTMLElement | null | undefined; name: string; text: string; key?: string; }
export function where(ui: HTMLElement, spots: Spot[], pc: boolean, done: () => void) {
  const s = document.createElement('div'); s.className = 'where'; const list = document.createElement('div'); list.className = 'in';
  const seen = spots.filter((p) => p.e && p.e.isConnected);
  list.innerHTML = `<h2>Tugmalar qayerda</h2><ol>${seen.map((p, i) => `<li><i>${i + 1}</i><span><b>${p.name}</b>${pc && p.key ? ` <kbd>${p.key}</kbd>` : ''} ${p.text}</span></li>`).join('')}</ol>`;
  const ok = document.createElement('button'); ok.className = 'go'; ok.textContent = 'Tushunarli'; list.append(ok); s.append(list);
  const marks: HTMLElement[] = seen.map((_, i) => { const m = document.createElement('i'); m.className = 'no'; m.textContent = String(i + 1); s.append(m); return m; });
  ui.append(s); const put = () => seen.forEach((p, i) => { const r = p.e!.getBoundingClientRect(); marks[i].style.left = `${clamp(r.left + 2, 14, innerWidth - 14)}px`; marks[i].style.top = `${clamp(r.top + 2, 14, innerHeight - 14)}px`; }); put(); addEventListener('resize', put);
  const shut = () => { removeEventListener('resize', put); s.remove(); done(); }; ok.addEventListener('click', shut); return shut;
}

/** How the player likes the controls, kept on the device. */
export interface Prefs { /** 0 soft, 1 even, 2 sharp */ sens: 0 | 1 | 2; /** stick under the left thumb, throttle under the right */ left: boolean; /** push the stick up to raise the nose */ flip: boolean; }
export const prefs: Prefs = { sens: 1, left: false, flip: false };
try { const q = JSON.parse(localStorage.getItem('v2-pads') ?? '{}'); if ([0, 1, 2].includes(q.sens)) prefs.sens = q.sens; prefs.left = q.left === true; prefs.flip = q.flip === true; } catch { /* nothing kept, or a private window */ }
export const keep = () => { try { localStorage.setItem('v2-pads', JSON.stringify(prefs)); } catch { /* private window */ } };
/** The stick's answer: all of it at full travel in each choice, the difference lies near the middle. */
export const shape = (x: number, sens = prefs.sens) => Math.sign(x) * Math.abs(x) ** [1.7, 1, .7][sens];

/** A game pad: left stick flies, right stick moves the throttle, A brake, B camera, X wheels, Y flaps, the two upper keys the rudder. Only pads that the browser knows by their layout. */
export interface Pad { x: number; y: number; gas: number; yaw: number; brake: boolean; hit: number[]; }
let down: boolean[] = []; const NONE: Pad = { x: 0, y: 0, gas: 0, yaw: 0, brake: false, hit: [] };
export function gamepad(): Pad {
  let g: Gamepad | null | undefined; try { g = [...navigator.getGamepads?.() ?? []].find((q) => q?.connected && q.mapping === 'standard'); } catch { /* not allowed here */ } if (!g) { down = []; return NONE; }
  const dead = (v = 0) => Math.abs(v) < .12 ? 0 : (v - Math.sign(v) * .12) / .88, now = g.buttons.map((b) => b.pressed), hit = now.flatMap((b, i) => b && !down[i] ? [i] : []); down = now;
  return { x: dead(g.axes[0]), y: dead(g.axes[1]), gas: -dead(g.axes[3]), yaw: +!!now[5] - +!!now[4], brake: !!now[0], hit };
}
