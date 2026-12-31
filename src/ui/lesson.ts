import { clamp, type Flight } from '../sim/flight';
import { put } from '../words';
import { worded, type Hands } from './hands';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const DEG = Math.PI / 180;
export type Box = [x: number, y: number, w: number, h: number];
/** Where the jet is put when a step begins */
export type Setting = 'air' | 'climb' | 'slow' | 'final';

export interface Step {
  part: string; title: string;
  /** What is said with a finger on the glass, and what with a keyboard if that differs */
  text: string; keys?: string;
  /** What the light falls on: a sign on the glass, a screen of the cockpit, or a button by its id */
  spot?: { hud: string } | { panel: 'map' | 'fuel' | 'state' } | { button: string };
  set?: Setting;
  /** With this the jet really flies, until the pilot has done it (for `hold` seconds). Without it the picture stands still. */
  done?: (f: Flight, look: { x: number; y: number }) => boolean; hold?: number;
  /** Once done, the picture stands still until the thumb has left the stick, so that the roll does not go on. */
  settle?: boolean;
  /** The way to push depends on which wing hangs. */
  sides?: boolean;
}

const HANDS = 'Stick and throttle [Dastak va tortqi]', GLASS = 'Symbols on the glass [Oynadagi belgilar]', SCREENS = 'Cockpit screens [Kabina ekranlari]', BUTTONS = 'Buttons [Tugmalar]', LANDING = "Landing symbols [Qo'nish belgilari]";
const level = (f: Flight) => Math.abs(f.attitude().bank) < 15 * DEG;

export const STEPS: Step[] = [
  { part: HANDS, title: "You're in the air [Siz havodasiz]", set: 'air', text: "The jet is flying high and safe. In one minute you'll learn to control it yourself. [Samolyot baland va xavfsiz joyda uchyapti. Bir daqiqada uni o'zingiz boshqarishni o'rganasiz.]" },
  { part: HANDS, title: "Raise the nose [Burunni ko'taring]", spot: { button: 'stick' }, text: "Pull the stick down on the right side and hold it. [O'ngdagi dastakni pastga torting va ushlab turing.]", keys: "Hold S. The mouse works too: click and pull down. [S tugmasini bosib turing. Sichqoncha bilan ham bo'ladi: bosib, pastga torting.]", done: (f) => f.attitude().pitch > 10 * DEG },
  { part: HANDS, title: 'Now lower the nose [Endi burunni tushiring]', spot: { button: 'stick' }, text: 'Push the stick up until the nose is below the horizon. [Dastakni tepaga suring: burun ufqdan pastga tushsin.]', keys: 'Hold W until the nose is below the horizon. [W tugmasini bosib turing: burun ufqdan pastga tushsin.]', done: (f) => f.attitude().pitch < -2 * DEG },
  { part: HANDS, title: 'Turn left [Chapga buriling]', set: 'air', spot: { button: 'stick' }, text: "Move the stick left. The jet banks first, then turns that way. [Dastakni chapga suring. Samolyot avval yonboshlaydi, keyin o'sha tomonga buriladi.]", keys: "Hold A. The jet banks first, then turns that way. [A tugmasini bosib turing. Samolyot avval yonboshlaydi, keyin o'sha tomonga buriladi.]", done: (f) => Math.abs(f.attitude().bank) > 30 * DEG, settle: true },
  { part: HANDS, title: 'Now level the wings [Endi tekislang]', spot: { button: 'stick' }, text: "Move the stick right. Let go when the wings are level with the horizon. [Dastakni o'ngga suring. Qanotlar ufqqa tekis bo'lganda qo'yib yuboring.]", keys: "Press D. Let go when the wings are level with the horizon. [D tugmasini bosing. Qanotlar ufqqa tekis bo'lganda qo'yib yuboring.]", done: level, hold: 0.4, sides: true },
  { part: HANDS, title: "Full power [To'liq kuch bering]", spot: { button: 'throttle' }, text: "Push the throttle on the left all the way up. Past the gate the afterburner lights: maximum thrust, but it burns fuel fast. [Chapdagi tortqini tepaga suring. To'siqqa yetganda yana itaring, forsaj yonadi: eng kuchli tortish, lekin yoqilg'i tez tugaydi.]", keys: "Hold Shift. The afterburner lights: maximum thrust, but it burns fuel fast. [Shift tugmasini bosib turing. Forsaj yonadi: eng kuchli tortish, lekin yoqilg'i tez tugaydi.]", done: (f) => f.afterburner > 0.3, hold: 1 },
  { part: HANDS, title: 'Reduce power [Kuchni kamaytiring]', spot: { button: 'throttle' }, text: "Bring the throttle down to half. That's enough for normal flying. [Tortqini yarmigacha tushiring. Oddiy uchishda shuncha kuch yetadi.]", keys: "Hold Q until the throttle is below 60%. That's enough for normal flying. [Q tugmasini bosib turing: tortqi 60% dan pastga tushsin. Oddiy uchishda shuncha kuch yetadi.]", done: (f) => f.controls.throttle < 0.6 },

  { part: GLASS, title: 'Airspeed [Tezlik]', set: 'air', spot: { hud: 'speed' }, text: 'Your speed in knots, kt. 100 kt is about 185 km/h. [Tezlik kt da yoziladi. 100 kt soatiga taxminan 185 km.]' },
  { part: GLASS, title: 'Altitude [Balandlik]', spot: { hud: 'height' }, text: "Your height in feet, ft. 1000 ft is about 300 meters. [Balandlik ft da, ya'ni futda yoziladi. 1000 ft taxminan 300 metr.]" },
  { part: GLASS, title: "Climb or descent [Ko'tarilish yoki pasayish]", spot: { hud: 'climb' }, text: "How many feet you climb per minute. A minus sign means you're going down. [Bir daqiqada necha fut ko'tarilayotganingiz. Minus belgisi bo'lsa, pasayapsiz.]" },
  { part: GLASS, title: "Heading [Yo'nalish]", spot: { hud: 'heading' }, text: "Where the nose is pointing: 36 is north, 09 east, 18 south, 27 west. The triangle marks your heading now. [Burun qaysi tomonga qaragani: 36 shimol, 09 sharq, 18 janub, 27 g'arb. Uchburchak hozirgi yo'nalishni ko'rsatadi.]" },
  { part: GLASS, title: "Horizon line [Ufq chizig'i]", spot: { hud: 'horizon' }, text: "The long line is the horizon, even in fog. Lines above it show climb angles, broken lines below show dive angles. [Uzun chiziq ufqni ko'rsatadi, tumanda ham. Undan tepadagi chiziqlar ko'tarilish, pastdagi uzuq chiziqlar pasayish burchagi.]" },
  { part: GLASS, title: 'Nose marker [Burun belgisi]', spot: { hud: 'nose' }, text: 'The nose of the jet points exactly here. [Samolyotning burni aynan shu nuqtaga qaragan.]' },
  { part: GLASS, title: "Flight path marker [Yo'l belgisi]", spot: { hud: 'path' }, text: "The most useful symbol. This is where the jet is really going. Even if the nose points somewhere else, you'll end up where this circle is. [Eng kerakli belgi. Samolyot aslida shu nuqtaga qarab uchyapti. Burun boshqa tomonga qarab tursa ham, siz shu doiracha turgan joyga borasiz.]" },
  { part: GLASS, title: "Put the circle on the horizon [Doirachani ufqqa qo'ying]", set: 'climb', spot: { hud: 'path' }, text: "The jet is climbing. Push the stick gently up, bring the circle down to the long horizon line and hold it there. [Samolyot ko'tarilyapti. Dastakni ohista tepaga surib, doirachani uzun ufq chizig'iga tushiring va ushlab turing.]", keys: "The jet is climbing. Gently press W, bring the circle down to the long horizon line and hold it there. [Samolyot ko'tarilyapti. W tugmasini ohista bosib, doirachani uzun ufq chizig'iga tushiring va ushlab turing.]", done: (f) => Math.abs(f.vel.y) < f.speed * 0.045 && Math.abs(f.attitude().bank) < 0.4, hold: 1 },
  { part: GLASS, title: 'G, α and M [G, α va M]', set: 'air', spot: { hud: 'list' }, text: "G: how many times heavier you feel. α: the angle of the air to the wing. Too much and the jet stalls. M: 1.00 is the speed of sound. [G: vazningiz necha baravar oshgani. α: qanotga havo qaysi burchakda urilishi, juda katta bo'lsa samolyot tushib ketadi. M: 1.00 bo'lsa, tovush tezligi.]" },
  { part: GLASS, title: 'Warnings [Ogohlantirish]', spot: { hud: 'alarm' }, text: "Danger is written here. PULL UP: raise the nose at once. STALL: lower the nose and add throttle. [Xavf bo'lsa, shu yerda yozuv chiqadi. KO'TARIL!: darhol burunni ko'taring. TEZLIK KAM: burunni bo'shatib, tortqini oshiring.]" },

  { part: SCREENS, title: 'Map [Xarita]', spot: { panel: 'map' }, text: "The little jet in the middle is you, the white line is the runway. Up is always where your nose points. [O'rtadagi samolyotcha siz, oq chiziq esa yo'lak. Tepa tomon doim burun qaragan tomon.]" , keys: "The little jet in the middle is you, the white line is the runway. Up is always where your nose points. Hold V in flight to look down at the screens. [O'rtadagi samolyotcha siz, oq chiziq esa yo'lak. Tepa tomon doim burun qaragan tomon. Uchganda ekranlarni ko'rish uchun V tugmasini bosib turing.]" },
  { part: SCREENS, title: "Fuel [Yoqilg'i]", spot: { panel: 'fuel' }, text: "How much fuel is left. When it's low it turns red or a warning shows: return to base. [Qancha yoqilg'i qolgani. Kamayib qolsa, qizaradi yoki ogohlantirish chiqadi: aerodromga qayting.]" },
  { part: SCREENS, title: 'Aircraft status [Samolyot holati]', spot: { panel: 'state' }, text: "Shows whether the gear is up or down, and how far the flaps are out. [Shassi, ya'ni g'ildiraklar ochiq yoki yopiqligi va zakrilka qancha chiqqani shu yerda.]" },

  { part: BUTTONS, title: 'Gear down [Shassini oching]', set: 'slow', spot: { button: 'gear' }, text: "Tap Gear and the wheels come out. Not at high speed, or the doors break. [Shassi tugmasini bosing: g'ildiraklar chiqadi. Tez uchayotganda ochmang, eshigi sinadi.]", keys: "Press G and the wheels come out. Not at high speed, or the doors break. [G tugmasini bosing: g'ildiraklar chiqadi. Tez uchayotganda ochmang, eshigi sinadi.]", done: (f) => f.gear > 0.99 },
  { part: BUTTONS, title: 'Flaps down [Zakrilkani oching]', spot: { button: 'flaps' }, text: "Tap Flaps until they're at 100%. They make the wing bigger, so the jet stays up even when it's slow. [Zakrilka tugmasini 100% bo'lguncha bosing. U qanotni kattalashtiradi, samolyot sekin uchganda ham havoda turadi.]", keys: "Press F until the flaps are at 100%. They make the wing bigger, so the jet stays up even when it's slow. [F tugmasini 100% bo'lguncha bosing. U qanotni kattalashtiradi, samolyot sekin uchganda ham havoda turadi.]", done: (f) => f.controls.flaps >= 1, hold: 1 },
  { part: BUTTONS, title: 'Brake [Tormoz]', spot: { button: 'brake' }, text: "Tap Brake. In the air it slows the jet down, on the ground it stops the wheels. [Tormoz tugmasini bosing. Havoda samolyotni sekinlashtiradi, yerda g'ildiraklarni to'xtatadi.]", keys: "Press B. In the air it slows the jet down, on the ground it stops the wheels. [B tugmasini bosing. Havoda samolyotni sekinlashtiradi, yerda g'ildiraklarni to'xtatadi.]", done: (f) => f.controls.brake, hold: 1.2 },
  { part: BUTTONS, title: 'Look around [Atrofga qarang]', set: 'air', text: "Put a finger on the sky and drag sideways to turn your head. [Osmonga barmoq qo'yib, yonga suring: boshingizni burasiz.]", keys: "Hold the right button of the mouse and drag sideways to turn your head. [Sichqonchaning o'ng tugmasini bosib, yonga suring: boshingizni burasiz.]", done: (_, look) => Math.abs(look.x) > 45, hold: 0.4 },
  { part: BUTTONS, title: 'Camera [Kamera]', spot: { button: 'camera' }, text: "Shows the jet from outside. Tap again and it flies past you, once more and you're back in the cockpit. [Samolyotni tashqaridan ko'rsatadi. Yana bossangiz, yoningizdan uchib o'tadi, keyin kabinaga qaytadi.]", keys: "This button or C shows the jet from outside. Press again and it flies past you, once more and you're back in the cockpit. [Bu tugma yoki C: samolyotni tashqaridan ko'rsatadi. Yana bossangiz, yoningizdan uchib o'tadi, keyin kabinaga qaytadi.]" },

  { part: LANDING, title: 'Glideslope diamond [Balandlik rombi]', set: 'final', spot: { hud: 'slope' }, text: "It appears near the runway. Diamond in the middle: your height is right. Diamond low: fly lower too. [Yo'lakka yaqinlashganda chiqadi. Romb o'rtadagi chiziqchada tursa, balandlik to'g'ri. Pastda tursa, siz ham pastroq uching.]" },
  { part: LANDING, title: "Centerline diamond [Yo'lak o'rtasi rombi]", spot: { hud: 'centre' }, text: "The centerline is on the side of the diamond: turn a little that way. [Romb qaysi tomonda bo'lsa, yo'lak o'rtasi o'sha tomonda: ozgina o'sha tomonga buriling.]" },
  { part: LANDING, title: "Landing speed [Qo'nish tezligi]", spot: { hud: 'bracket' }, text: "ON SPEED beside the bracket: your speed is right. FAST: throttle back. SLOW: add throttle. [Qavs yonida TO'G'RI yozilsa, tezlik joyida. TEZ bo'lsa, tortqini kamaytiring. SEKIN bo'lsa, oshiring.]" },
  { part: LANDING, title: "Touchdown [Yo'lakka tushish]", spot: { hud: 'path' }, text: "Keep the circle on the start of the runway. Close to the ground, gently raise the nose for a soft landing. [Doirachani yo'lakning boshiga qo'yib uching. Yerga yaqin qolganda burunni ohista ko'taring, shunda yumshoq qo'nasiz.]" },
];

/** The parts in their order, and the step each begins with. Each is flown on its own; the first is a newcomer's first flight. */
export const PARTS = [...new Set(STEPS.map((x) => x.part))].map((name) => ({ name, from: STEPS.findIndex((x) => x.part === name), count: STEPS.filter((x) => x.part === name).length }));
export const partOf = (step: number) => PARTS.findIndex((p) => p.name === STEPS[step].part);

interface Hooks {
  desk(): boolean;
  hands(): Hands;
  /** Whether a thumb or a key holds the stick over */
  pushing(): boolean;
  /** Puts the jet where the step needs it, with the pilot's eye in the cockpit */
  place(at: Setting | null): void;
  /** Where a sign on the glass or a screen is now, in pixels; nothing if it is not in sight */
  find(spot: NonNullable<Step['spot']>): Box | null;
  size(): { w: number; h: number; wide: boolean; controls: number };
  /** A part has been gone through: its number, from 0 */
  finish(part: number): void;
  praise(): void;
}

/** The lesson: one card at a time, a light on what it speaks of, and tasks the pilot does with their own hands. */
export function createLesson(hooks: Hooks) {
  const root = $('lesson'), spot = $('spot'), zoom = $<HTMLCanvasElement>('zoom'), next = $<HTMLButtonElement>('lesson-next'), back = $<HTMLButtonElement>('lesson-back');
  let at = 0, on = false, held = 0, cheer = 0;
  const step = () => STEPS[at], said = root.querySelector('.say')!, say = (text: string) => put(said, text);

  function show(i: number) {
    at = i; held = cheer = 0;
    const s = step(), n = partOf(i), part = PARTS[n], nth = i - part.from + 1, desk = hooks.desk();
    // Going back, or taking the lesson up in the middle, still finds the jet as this step expects it.
    let set: Setting | null = s.set ?? null;
    if (!set) for (let k = i; k >= 0 && !set; k--) set = STEPS[k].set ?? null;
    hooks.place(s.set || !on || i < last ? set : null);
    last = i; on = true;
    put(root.querySelector('.part')!, `Part ${n + 1}. ${s.part.replace('[', `[${n + 1}-qism. `)}`);
    root.querySelector('.count')!.textContent = `${nth} / ${part.count}`;
    put(root.querySelector('h2')!, s.title);
    say(worded(desk && s.keys ? s.keys : s.text, hooks.hands()));
    root.style.setProperty('--share', String(nth / part.count));
    root.classList.toggle('task', !!s.done); root.classList.remove('good');
    back.hidden = nth === 1;
    next.className = s.done ? 'plain' : 'sign';
    put(next.firstElementChild!, s.done ? "Skip [O'tkazish]" : nth === part.count ? 'Finish [Tugatish]' : 'Next [Keyingi]');
    $('flight').classList.toggle('still', !s.done);
    if (desk && !s.done) next.focus({ preventScroll: true }); else (document.activeElement as HTMLElement | null)?.blur();
  }
  let last = 0;
  const go = (i: number) => { const n = partOf(at); if (i >= PARTS[n].from + PARTS[n].count) { stop(); hooks.finish(n); } else show(Math.max(PARTS[n].from, i)); };
  function stop() { on = false; root.hidden = spot.hidden = true; $('flight').classList.remove('still'); }

  next.addEventListener('click', () => go(at + 1));
  back.addEventListener('click', () => go(at - 1));
  addEventListener('keydown', (e) => {
    if (!on || root.hidden || e.repeat || step().done || !['Enter', 'Space', 'ArrowRight', 'ArrowLeft'].includes(e.code)) return;
    e.preventDefault(); e.stopPropagation();
    go(e.code === 'ArrowLeft' ? at - 1 : at + 1);
  }, true);

  return {
    start(from = 0) { on = false; show(Math.min(from, STEPS.length - 1)); },
    stop,
    get at() { return at; },
    /** While a sign is explained the picture stands still. */
    get still() { return on && (!step().done || (cheer > 0 && !!step().settle)); },
    /** The screens may lie below the edge of a wide window: the head goes down to them. */
    get down() { const s = step().spot; return on && !!s && 'panel' in s; },
    update(dt: number, f: Flight, look: { x: number; y: number }, visible: boolean) {
      if (!on) return;
      root.hidden = !visible;
      if (!visible) { spot.hidden = true; return; }
      const s = step();
      if (cheer > 0) { cheer -= dt; if (cheer <= 0) { if (!s.settle || !hooks.pushing()) { go(at + 1); return; } cheer = 0.01; } }
      else if (s.done) {
        held = s.done(f, look) ? held + dt : 0;
        if (held > (s.hold ?? 0)) { cheer = 1.2; root.classList.add('good'); put(root.querySelector('h2')!, 'Well done! [Barakalla!]'); hooks.praise(); if (s.settle) say(hooks.desk() ? "Now let go of the key. [Endi tugmani qo'yib yuboring.]" : "Now let go of the stick. [Endi dastakni qo'yib yuboring.]"); }
        else if (s.sides) { const right = f.attitude().bank <= 0; say(worded(hooks.desk() && s.keys ? (right ? s.keys : s.keys.replace('Press D', 'Press A').replace('D tugmasini', 'A tugmasini')) : right ? s.text : s.text.replace('stick right', 'stick left').replace("o'ngga", 'chapga'), hooks.hands())); }
      }
      const { w, h, wide, controls } = hooks.size();
      const box = s.spot ? hooks.find(s.spot) : null;
      spot.hidden = !box;
      if (box) {
        const pad = 6, x = clamp(box[0] - pad, 3, w), y = clamp(box[1] - pad, 3, h);
        spot.style.cssText = `left:${x}px;top:${y}px;width:${Math.min(w - 3, box[0] + box[2] + pad) - x}px;height:${Math.min(h - 3, box[1] + box[3] + pad) - y}px`;
        spot.style.borderRadius = s.spot && 'button' in s.spot && s.spot.button === 'stick' ? '50%' : '';
        spot.classList.toggle('dim', !s.done);
      }
      // On a phone the signs are small: the card shows the same sign larger.
      const large = !!box && !!s.spot && 'hud' in s.spot && !s.done && !hooks.desk() && s.spot.hud !== 'alarm';
      zoom.hidden = !large;
      if (large) {
        const hud = $<HTMLCanvasElement>('hud'), k = hud.width / w, [bx, by, bw, bh] = [box[0] - 4, box[1] - 3, box[2] + 8, box[3] + 6], times = Math.min(60 / bh, 260 / bw, 2.6), g = zoom.getContext('2d')!;
        const [cw, ch] = [Math.round(bw * times * 2), Math.round(bh * times * 2)];
        if (zoom.width !== cw || zoom.height !== ch) { zoom.width = cw; zoom.height = ch; zoom.style.width = `${cw / 2}px`; } else g.clearRect(0, 0, cw, ch);
        g.drawImage(hud, bx * k, by * k, bw * k, bh * k, 0, 0, cw, ch);
      }
      // The card stands where it hides neither the thing it speaks of nor, in a task, the view ahead.
      const cw = root.offsetWidth, ch = root.offsetHeight;
      let x = (w - cw) / 2, y = (h - ch) / 2;
      if (wide) {
        const right = !box || box[0] + box[2] / 2 < w * 0.6;
        x = s.done && !(box && box[0] > w * 0.6) ? w - cw - 16 : right ? w - cw - 16 : 16;
        y = clamp(box && !s.done ? box[1] + box[3] / 2 - ch / 2 : 64, 64, h - ch - 12);
        // Beside the stick under the thumb a task's card goes to the top left, over the warnings' place.
        if (s.done && !hooks.desk()) { x = 66; y = 8; }
      } else if (s.done) y = controls - ch - 8;
      else if (box) y = box[1] + box[3] / 2 < h * 0.5 ? box[1] + box[3] + 18 : box[1] - ch - 18;
      root.style.left = `${Math.round(x)}px`; root.style.top = `${Math.round(clamp(y, 8, h - ch - 8))}px`;
    },
  };
}
