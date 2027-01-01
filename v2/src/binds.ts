/** Keys the player picks. The game itself only knows its first keys; what is pressed is turned into those. */
export const DEEDS = {
  up: ['Burun yuqoriga', 'KeyS'], down: ['Burun pastga', 'KeyW'], left: ['Chapga', 'KeyA'], right: ['O‘ngga', 'KeyD'], yawL: ['Chap pedal', 'KeyQ'], yawR: ['O‘ng pedal', 'KeyE'],
  more: ['Gazni oshirish', 'ShiftLeft'], less: ['Gazni kamaytirish', 'KeyZ'], brake: ['Tormoz', 'KeyB'], gear: ['Shassi', 'KeyG'], flap: ['Zakrilka (F-14)', 'KeyF'], wing: ['Qanotni yig‘ish (F-14)', 'KeyV'], foot: ['Pedal trimi (F-14)', 'KeyR'],
  auto: ['Avtopilot', 'KeyP'], gas: ['Avtogaz', 'KeyN'], fast: ['Tezlatish ×4', 'KeyT'], cam: ['Kamera', 'KeyC'], look: ['Kerakli tugmaga qarash', 'Space'], help: ['Tugmalar qayerda', 'KeyH'],
} as const;
export type Deed = keyof typeof DEEDS;
export type Binds = Partial<Record<Deed, string>>;
const ALL = Object.keys(DEEDS) as Deed[], KEY = 'v2-keys', one = (c: string) => c === 'ShiftRight' ? 'ShiftLeft' : c;
const SIGNS: Record<string, string> = { ShiftLeft: 'Shift', Space: 'Probel', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: '\'', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Backquote: '`', Minus: '-', Equal: '=', Enter: 'Enter', Backspace: 'Backspace', CapsLock: 'Caps' };
/** Arrows always move the stick, Esc always stops the game; Ctrl, Alt and the F keys belong to the browser. */
export const free = (c: string) => /^(Key[A-Z]|Digit\d|Numpad.+)$/.test(c) || one(c) in SIGNS && c !== 'CapsLock';
export const sign = (c: string) => SIGNS[one(c)] ?? c.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
export const binds: Binds = {};
/** Takes only what makes sense: known deeds, usable keys, no key twice. */
export function read(s: string | null): Binds {
  const o: Binds = {}; try { const q = JSON.parse(s ?? '{}'); for (const d of ALL) if (typeof q?.[d] === 'string' && free(q[d])) o[d] = one(q[d]); } catch { return {}; }
  return new Set(ALL.map((d) => o[d] ?? DEEDS[d][1])).size === ALL.length ? o : {};
}
try { Object.assign(binds, read(localStorage.getItem(KEY))); } catch { /* private window */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(binds)); } catch { /* private window */ } };
export const key = (d: Deed, b = binds) => b[d] ?? DEEDS[d][1];
/** Gives a deed its key. A deed that had that key takes the old one, so that none is ever left without. Returns that deed. */
export function bind(d: Deed, code: string, b = binds): Deed | null {
  const c = one(code), old = key(d, b), other = ALL.find((x) => x !== d && key(x, b) === c) ?? null; const put = (x: Deed, k: string) => { if (k === DEEDS[x][1]) delete b[x]; else b[x] = k; };
  put(d, c); if (other) put(other, old); if (b === binds) keep(); return other;
}
export function reset() { for (const d of ALL) delete binds[d]; keep(); }
/** The game's own key for what was pressed; empty for a key that has been given away. */
export function mean(code: string, b = binds) { const c = one(code), d = ALL.find((x) => key(x, b) === c); return d ? DEEDS[d][1] : ALL.some((x) => DEEDS[x][1] === c) ? '' : code; }

/** The list on the settings page. `say` is told after each change. */
export function list(say: () => void) {
  const d = document.createElement('div'); d.className = 'binds'; let stop: (() => void) | null = null;
  const draw = (note = '') => {
    d.replaceChildren(); const g = document.createElement('div'); g.className = 'grid'; for (const x of ALL) { const b = document.createElement('button'); b.innerHTML = `<span>${DEEDS[x][0]}</span><kbd>${sign(key(x))}</kbd>`; b.addEventListener('click', () => ask(x, b)); g.append(b); }
    const p = document.createElement('p'); p.className = 'credit'; p.setAttribute('role', 'status'); p.textContent = note || 'O‘zgartirish uchun ishni bosing, keyin yangi tugmani bosing. Strelkalar doim dastakni boshqaradi.'; d.append(p, g);
    if (Object.keys(binds).length) { const r = document.createElement('button'); r.className = 'back'; r.textContent = 'Boshlang‘ich tugmalarni qaytarish'; r.addEventListener('click', () => { stop?.(); reset(); say(); draw('Boshlang‘ich tugmalar qaytdi.'); }); d.append(r); }
  };
  const ask = (x: Deed, b: HTMLElement) => {
    stop?.(); b.classList.add('on'); b.querySelector('kbd')!.textContent = 'bosing';
    d.querySelector('.credit')!.textContent = `${DEEDS[x][0]}: yangi tugmani bosing. Bekor qilish: Esc.`;
    const on = (e: KeyboardEvent) => {
      if (!d.isConnected) { off(); return; } e.preventDefault(); e.stopImmediatePropagation(); if (e.code === 'Escape') { off(); draw(); return; }
      if (!free(e.code)) { d.querySelector('.credit')!.textContent = 'Bu tugma band. Boshqasini bosing, bekor qilish uchun Esc.'; return; }
      off(); const o = bind(x, e.code); say(); draw(o ? `${DEEDS[x][0]}: ${sign(key(x))}. ${DEEDS[o][0]} endi ${sign(key(o))}.` : `${DEEDS[x][0]}: ${sign(key(x))}.`); ([...d.querySelectorAll('.grid button')][ALL.indexOf(x)] as HTMLElement).focus();
    }, off = () => { removeEventListener('keydown', on, true); stop = null; }; stop = () => { off(); b.classList.remove('on'); b.querySelector('kbd')!.textContent = sign(key(x)); }; addEventListener('keydown', on, true);
  };
  draw(); return d;
}
