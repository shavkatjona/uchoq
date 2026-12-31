import '../flight.css';
import { AB_GATE, clamp, type Controls } from '../sim/flight';
import { thump } from '../telegram';
import { en, put } from '../words';
import { urgent } from './coach';
import { gated, keyed, meant } from './stick';

const $ = (id: string) => document.getElementById(id)!;
/** Height of the throttle's grip in pixels, as in flight.css */
const GRIP = 42;

/** Touch controls and keyboard. Writes straight into the flight's controls. */
export function createControls(get: () => Controls, turned: () => boolean, active: () => boolean, onCamera: () => void, onPause: () => void, shooting: () => boolean, bank: () => number | null = () => null, wheels: () => number = () => Number(get().gearDown), /** 1: down lifts the nose, -1: up does */ lift: () => number = () => 1) {
  const throttle = $('throttle'), lever = $('lever'), stick = $('stick'), knob = $('knob');
  const gear = $('gear'), flaps = $('flaps'), brake = $('brake');
  // When the game is drawn a quarter turn round, so are the finger's movements.
  const across = (e: PointerEvent) => (turned() ? e.clientY : e.clientX), down = (e: PointerEvent) => (turned() ? -e.clientX : e.clientY);
  const held = new Set<string>();
  let drag: { id: number; x: number; y: number; r: number } | null = null;
  const pad = { x: 0, y: 0 }; let rim = false;

  // Fine control near the centre, full deflection at the edge
  const curve = (v: number, power = 1.6) => Math.sign(v) * Math.abs(v) ** power;

  stick.addEventListener('pointerdown', (e) => {
    stick.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: across(e), y: down(e), r: stick.clientWidth * 0.36 };
  });
  const follow = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = (across(e) - drag.x) / drag.r, dy = (down(e) - drag.y) / drag.r;
    const k = Math.max(1, Math.hypot(dx, dy));
    pad.x = dx / k; pad.y = dy / k;
    // The stick meets its stop.
    const stop = k > 1.02; if (stop && !rim && e.pointerType !== 'mouse') thump('light'); if (stop || k * Math.hypot(pad.x, pad.y) < 0.9) rim = stop;
    // A thumb that slid on past the edge takes the middle of the stick along: the way back counts from its first millimetre.
    if (k > 1.08 && e.pointerType !== 'mouse') { const over = (k - 1.08) / k * drag.r; drag.x += dx * over; drag.y += dy * over; }
  };
  stick.addEventListener('pointermove', follow);
  const release = (e: PointerEvent) => {
    if (drag && e.pointerId === drag.id) { drag = null; rim = false; pad.x = pad.y = 0; }
  };
  stick.addEventListener('pointerup', release);
  stick.addEventListener('pointercancel', release);

  const setThrottle = (e: PointerEvent) => {
    const r = throttle.getBoundingClientRect();
    const [up, length] = turned() ? [e.clientX - r.left, r.width] : [r.bottom - e.clientY, r.height];
    const at = (up - GRIP / 2) / (length - GRIP), c = get(), was = c.throttle;
    // Taken by its handle the lever stays where it is, wherever on the handle the finger lies.
    if (e.type === 'pointerdown') { const off = was - at; hold = Math.abs(off) * (length - GRIP) < GRIP * 0.75 ? off : 0; if (hold) return; }
    aim = gated(was, at + hold); of = c;
  };
  // The lever goes to the thumb at the speed of a hand, never in a jump. `aim`: where the thumb has it now
  let hold = 0, aim: number | null = null, of: Controls | null = null;
  const shove = (dt: number) => {
    const c = get();
    // A new flight has its own lever: the last push is not for it.
    if (c !== of) aim = null;
    if (aim === null) return;
    const was = c.throttle, step = 4 * dt;
    c.throttle = Math.abs(aim - was) <= step ? aim : was + Math.sign(aim - was) * step;
    if (was > AB_GATE !== c.throttle > AB_GATE) thump('medium');
    else if (c.throttle !== was && (c.throttle === AB_GATE || c.throttle === 0 || c.throttle === 1)) thump('light');
    if (c.throttle === aim) aim = null;
  };
  throttle.addEventListener('pointerdown', (e) => { throttle.setPointerCapture(e.pointerId); setThrottle(e); });
  throttle.addEventListener('pointermove', (e) => { if (throttle.hasPointerCapture(e.pointerId)) setThrottle(e); });

  // The pedals spring back as soon as the thumb leaves them.
  const pedals = $('pedals'), bar = $('bar');
  let push: { id: number; x: number } | null = null, foot = 0;
  const travel = () => pedals.clientWidth / 2 - bar.offsetWidth / 2 - 3;
  // Sizes are asked for only when they change: asked in every frame, the browser would lay the page out anew each time.
  const size = { lever: 0, stick: 0, foot: 0 }, measure = () => { size.lever = throttle.clientHeight; size.stick = stick.clientWidth; size.foot = Math.max(0, travel()); };
  const watch = new ResizeObserver(measure); for (const e of [throttle, stick, pedals, bar]) watch.observe(e);
  pedals.addEventListener('pointerdown', (e) => { pedals.setPointerCapture(e.pointerId); push = { id: e.pointerId, x: across(e) }; });
  pedals.addEventListener('pointermove', (e) => { if (push?.id === e.pointerId) foot = clamp((across(e) - push.x) / travel(), -1, 1); });
  for (const kind of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) pedals.addEventListener(kind, (e) => { if (push?.id === e.pointerId) { push = null; foot = 0; } });

  const look = { x: 0, y: 0 };
  let glance: { id: number; x: number; y: number } | null = null;
  // With a mouse: press anywhere on the view and drag, as if holding the stick there. The wheel moves the throttle.
  const stage = $('stage'), grip = $('grip'), reach = 130;
  const seize = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || !active() || !stage.classList.contains('desk') || (e.target as Element).closest('button,#throttle')) return;
    stage.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, r: reach };
    const r = stage.getBoundingClientRect();
    grip.style.left = `${e.clientX - r.left}px`; grip.style.top = `${e.clientY - r.top}px`;
    grip.hidden = false;
  };
  stage.addEventListener('pointerdown', (e) => { if (!e.button) seize(e); });
  // With one mouse button down the browser reports the other only as a movement. While the right one looks around, the stick stays where it is.
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !stage.hasPointerCapture(e.pointerId)) return;
    const left = (e.buttons & 1) > 0, right = (e.buttons & 2) > 0;
    if (right && !glance) glance = { id: e.pointerId, x: across(e), y: down(e) };
    else if (!right && glance) { glance = null; look.x = look.y = 0; if (drag) { drag.x = across(e) - pad.x * drag.r; drag.y = down(e) - pad.y * drag.r; } }
    if (left && !drag) seize(e); else if (!left && drag) { release(e); grip.hidden = true; }
    if (!right) follow(e);
  });
  stage.addEventListener('lostpointercapture', (e) => { release(e); grip.hidden = true; });
  stage.addEventListener('wheel', (e) => {
    if (active()) get().throttle = clamp(get().throttle - clamp(e.deltaY, -60, 60) * 0.0008, 0, 1);
  }, { passive: true });

  // Looking around: a finger on the open view, or the right mouse button. Let go, and the head comes back.
  stage.addEventListener('pointerdown', (e) => {
    const mouse = e.pointerType === 'mouse';
    if (!active() || glance || (mouse ? e.button !== 2 : (e.target as Element).closest('button,#throttle,#stick,#pedals'))) return;
    glance = { id: e.pointerId, x: across(e), y: down(e) };
    if (mouse) stage.setPointerCapture(e.pointerId);
  });
  addEventListener('pointermove', (e) => { if (glance?.id === e.pointerId) { look.x = across(e) - glance.x; look.y = down(e) - glance.y; } });
  for (const kind of ['pointerup', 'pointercancel'] as const) addEventListener(kind, (e) => { if (glance?.id === e.pointerId) { glance = null; look.x = look.y = 0; } });
  stage.addEventListener('contextmenu', (e) => e.preventDefault());

  // A browser makes no click of a finger that taps while another one lies on the glass. With the thumb on the stick the buttons
  // would be dead, so such a tap is turned into a click here; if the browser sends its own after all, that one is dropped.
  const fingers = new Map<number, HTMLElement | null>(); let made: { on: HTMLElement; at: number } | null = null;
  addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') fingers.set(e.pointerId, (e.target as Element).closest?.<HTMLElement>('#flight button, #lesson button') ?? null); }, true);
  addEventListener('pointerup', (e) => {
    const on = fingers.get(e.pointerId), alone = fingers.size < 2 && e.isPrimary; fingers.delete(e.pointerId);
    if (!on || alone || !on.isConnected || !on.contains(document.elementFromPoint(e.clientX, e.clientY))) return;
    on.click(); made = { on, at: e.timeStamp };
  }, true);
  addEventListener('pointercancel', (e) => { fingers.delete(e.pointerId); }, true);
  addEventListener('click', (e) => { if (e.isTrusted && made?.on.contains(e.target as Node) && e.timeStamp - made.at < 500) { e.stopImmediatePropagation(); e.preventDefault(); made = null; } }, true);

  const act: Record<string, () => void> = {
    gear: () => { get().gearDown = !get().gearDown; },
    flaps: () => { const c = get(); c.flaps = c.flaps >= 1 ? 0 : c.flaps + 0.5; },
    brake: () => { get().brake = !get().brake; },
  };
  gear.addEventListener('click', act.gear);
  flaps.addEventListener('click', act.flaps);
  brake.addEventListener('click', act.brake);
  $('camera').addEventListener('click', onCamera);
  $('pause').addEventListener('click', onPause);

  const trigger = $('fire'), rocket = $('rocket'), tip = $('hint');
  let told = '';
  let pressed = false;
  trigger.addEventListener('pointerdown', (e) => { trigger.setPointerCapture(e.pointerId); pressed = true; });
  for (const kind of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) trigger.addEventListener(kind, () => { pressed = false; });

  // Held, the head or the camera stays on the enemy; after a short tap it stays there until the next touch.
  let following = false, kept = false, since = 0;
  const track = $('track');
  track.addEventListener('pointerdown', (e) => { track.setPointerCapture(e.pointerId); since = kept ? -1 : e.timeStamp; kept = false; following = true; track.classList.remove('on'); });
  for (const kind of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) track.addEventListener(kind, (e) => { if (!following) return; following = false; kept = kind === 'pointerup' && since >= 0 && e.timeStamp - since < 300; track.classList.toggle('on', kept); });
  let wanted = false;
  rocket.addEventListener('pointerdown', () => { wanted = true; });
  let thrown = false;
  $('decoy').addEventListener('pointerdown', () => { thrown = true; });

  const keys: Record<string, () => void> = {
    KeyR: () => { wanted = shooting(); }, KeyT: () => { thrown = shooting(); },
    KeyG: act.gear, KeyF: act.flaps, KeyB: act.brake, KeyC: onCamera, Space: () => { if (!shooting()) act.brake(); },
  };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey) return;
    if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) onPause();
    if (!active()) return;
    if (!e.repeat) keys[e.code]?.();
    held.add(e.code);
    // Arrows would scroll the page, and Space would press the last button again.
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  });
  // A Mac does not report keys let go while Command is down.
  addEventListener('keyup', (e) => { if (e.key === 'Meta') held.clear(); else held.delete(e.code); });
  addEventListener('blur', () => held.clear());
  // iOS shows a magnifier or scrolls on long touches without this.
  document.addEventListener('touchmove', (e) => { if (!(e.target as Element).closest?.('.scroll')) e.preventDefault(); }, { passive: false });

  const dot = grip.firstElementChild as HTMLElement;
  const soft = { x: 0, y: 0, z: 0 }, hand = { x: 0, y: 0 };
  let idle = 0;
  return {
    /** How far the view is dragged, in pixels; V looks down at the screens. */
    /** Keys that turn the head: 1 to the left, -1 to the right */
    turn: () => Number(held.has('KeyJ')) - Number(held.has('KeyL')),
    look: () => (held.has('KeyV') ? { x: 0, y: -9999 } : look),
    /** Where the hand is, straight and unbent: for the easy controls */
    hand: () => { const m = meant(hand.x, hand.y); return { x: clamp(m.x + soft.x, -1, 1), y: clamp(m.y + soft.y, -1, 1) * lift() }; },
    /** Whether the stick is held over right now, also while the picture stands still */
    pushing: () => Math.hypot(pad.x, pad.y) > 0.25 || ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].some((k) => held.has(k)),
    track: () => active() && (following || kept || held.has('KeyK')),
    /** Lets the enemy go, for a new flight */
    untrack() { following = kept = false; track.classList.remove('on'); },
    fire: () => active() && shooting() && (pressed || held.has('Space')),
    /** True once for each press */
    rocket: () => { const now = wanted && active() && shooting(); wanted = false; return now; },
    decoy: () => { const now = thrown && active() && shooting(); thrown = false; return now; },
    update(dt: number) {
      const c = get();
      const axis = (plus: string[], minus: string[]) =>
        Number(plus.some((k) => held.has(k))) - Number(minus.some((k) => held.has(k)));
      const kx = axis(['ArrowRight', 'KeyD'], ['ArrowLeft', 'KeyA']);
      const ky = axis(['ArrowDown', 'KeyS'], ['ArrowUp', 'KeyW']);
      // A tap is a small correction; holding a key moves the stick all the way in about a second.
      // The other key first brings it back through the middle, as fast as letting go would.
      soft.x = keyed(soft.x, kx, 2.6, dt); soft.y = keyed(soft.y, ky, 2.6, dt);
      // A finger or a mouse moves in small steps; the stick has some weight.
      const k = 1 - Math.exp(-dt * 24);
      hand.x += (pad.x - hand.x) * k; hand.y += (pad.y - hand.y) * k;
      const m = meant(hand.x, hand.y);
      c.roll = clamp(curve(m.x, 2) + soft.x, -1, 1);
      const kz = clamp(axis(['KeyX'], ['KeyZ']) + curve(foot, 1.3), -1, 1);
      soft.z = keyed(soft.z, kz, 3.5, dt);
      c.yaw = Math.abs(soft.z) < 0.01 ? 0 : soft.z;
      c.pitch = clamp(curve(m.y) + soft.y, -1, 1) * lift();
      // Left almost level, the jet finishes the job, as an autopilot holding the wings does: nobody drifts off by a few degrees.
      idle = drag || kx || ky ? 0 : idle + dt;
      const tilt = bank();
      if (idle > 0.35 && tilt !== null && Math.abs(tilt) < 0.1) c.roll = clamp(-tilt * 0.9, -0.08, 0.08);
      const power = axis(['ShiftLeft', 'Equal', 'KeyE'], ['KeyQ', 'Minus']);
      if (power) aim = null;
      shove(dt);
      c.throttle = clamp(c.throttle + power * dt * 0.5, 0, 1);
    },
    /** What a weapon's button does in this mode. Its picture goes with its name. */
    arm(b: HTMLElement, name: string) { put(b.firstElementChild!, name); b.dataset.kind = en(name); },
    /** `other`: somebody else has the stick, and it is seen moving by itself */
    show(other = false) {
      const c = get();
      lever.style.transform = `translateY(${-c.throttle * (size.lever - GRIP)}px)`;
      const wet = c.throttle > AB_GATE, power = wet ? 'AB' : `${Math.round(c.throttle * 100)}%`, says = lever.querySelector('small')!;
      if (says.textContent !== power) { says.textContent = power; throttle.classList.toggle('burner', wet); }
      throttle.setAttribute('aria-valuenow', String(Math.round(c.throttle * 100)));
      const r = size.stick * 0.3;
      knob.style.transform = `translate(${(other ? travelled(c.roll) : clamp(pad.x + soft.x, -1, 1)) * r}px,${(other ? travelled(c.pitch) * lift() : clamp(pad.y + soft.y, -1, 1)) * r}px)`;
      bar.style.transform = `translateX(${clamp(other ? c.yaw : push ? foot : soft.z, -1, 1) * size.foot}px)`;
      if (other !== grip.classList.contains('other')) { grip.classList.toggle('other', other); grip.style.left = grip.style.top = ''; grip.hidden = !other || !stage.classList.contains('desk'); }
      if (other) dot.style.transform = `translate(${travelled(c.roll) * 60}px,${travelled(c.pitch) * lift() * 60}px)`;
      else if (!grip.hidden) dot.style.transform = `translate(${pad.x * reach * 0.62}px,${pad.y * reach * 0.62}px)`;
      const words = tip.firstChild?.textContent ?? '';
      if (told !== words) { told = words; tip.classList.toggle('alarm', urgent(words)); }
      const out = wheels();
      label(gear, 'Gear [shassi]', out > 0.99 ? 'down' : out < 0.01 ? 'up' : c.gearDown ? 'lowering' : 'raising', out > 0.99);
      label(flaps, 'Flaps [zakrilka]', `${c.flaps * 100}%`, c.flaps > 0);
      label(brake, 'Brake [tormoz]', c.brake ? 'on' : 'off', c.brake);
    },
  };
}

/** How far the hand has moved for this much of the stick's effect */
const travelled = (v: number) => Math.sign(v) * Math.abs(v) ** 0.5;

function label(el: HTMLElement, name: string, state: string, on: boolean) {
  const key = name + state;
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  put(el.firstElementChild!, name);
  el.querySelector('small')!.textContent = state;
  el.classList.toggle('on', on);
  el.setAttribute('aria-pressed', String(on));
}
