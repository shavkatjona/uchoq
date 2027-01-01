/**
 * The two languages of the game. A text carries both in one string, the Uzbek after the English in square brackets:
 * "Cleared to land [Qo'nishga ruxsat]". The player sees one of them, never the brackets: Uzbek, until the settings say English.
 * `put` and `both` write both into the page and the style sheet shows the chosen one, so a switch needs nothing drawn again;
 * `say` gives the chosen one for a canvas. Voices follow the same choice (radio-lines.json, story-lines.json).
 * Not translated: figures, names, and what a real cockpit writes on its instruments and its glass (GEAR, FUEL, PULL UP, SHOOT).
 *
 * One word for one thing, everywhere:
 * stick dastak · throttle tortqi · rudder pedal · gear shassi · flaps zakrilka · brakes tormoz · speed brake havo tormozi · afterburner forsaj · nose burun
 * runway yo'lak · taxiway yurish yo'li · centerline o'rta chiziq · touchdown zone qo'nish joyi · final yakuniy yo'l · go around qayta aylanish
 * airspeed tezlik · altitude balandlik · heading yo'nalish · glideslope qo'nish burchagi · bank yonbosh · pitch burun burchagi · sink rate pasayish · tail strike dum tegishi
 * missile raketa · gun to'p · flares tuzoq · bomb bomba · bandit raqib · bogey noma'lum samolyot · wingman sherik · lock nishonda · tanker tanker · gate halqa
 * checkpoint saqlangan nuqta · score ball · personal best rekord · mission vazifa · chapter bob · season mavsum · medal medal · rank unvon · XP tajriba
 * Names stay as they are: Hisor Tower, Lochin One, Burgut, Quzg'un, Buloq, Humo One, Qaldirg'och.
 */
const PAIR = /^([\s\S]*?)\s*\[([^[\]]*)\]$/;

/** English and Uzbek of one text; the second is empty for a figure or a name */
export const parts = (s: string): [en: string, uz: string] => { const m = PAIR.exec(s); return m ? [m[1], m[2].trim()] : [s, '']; };
/** The English alone: to tell things apart by, not to be shown */
export const en = (s: string) => parts(s)[0];
export const uz = (s: string) => parts(s)[1];

export type Lang = 'uz' | 'en';
let lang: Lang = 'uz';
const known = new Map<string, [string, string]>();
/** The text in the chosen language, for a canvas or a label */
export function say(s: string) {
  let p = known.get(s);
  if (!p) { if (known.size > 500) known.clear(); known.set(s, p = parts(s)); }
  return (lang === 'uz' && p[1]) || p[0];
}
export const spokenIn = () => lang;
/** Chooses the language. What is already written changes with it: see in-en and in-uz in style.css. */
export function speakIn(l: Lang) {
  lang = l;
  if (typeof document === 'undefined') return;
  document.documentElement.lang = l;
  // What only a screen reader says, and the words in an empty field
  for (const name of ['aria-label', 'placeholder']) for (const e of document.querySelectorAll<HTMLElement>(`[${name}]`)) {
    const key = name === 'placeholder' ? 'emptySays' : 'says', all = e.dataset[key] ?? e.getAttribute(name)!;
    if (uz(all)) { e.dataset[key] = all; e.setAttribute(name, say(all)); }
  }
}
/** A label for a screen reader, in the chosen language now and after a switch */
export function label(e: HTMLElement, s: string) { if (e.dataset.says !== s) { e.dataset.says = s; e.setAttribute('aria-label', say(s)); } }

/** Several texts as one: all of the English first, then all of the Uzbek */
export function join(list: string[], by = ' ') {
  const all = list.filter(Boolean).map(parts), second = all.some((p) => p[1]) ? ` [${all.map((p) => p[1] || p[0]).join(by)}]` : '';
  return all.map((p) => p[0]).join(by) + second;
}
/** The text as nodes: both languages, of which one is seen */
export function both(s: string): (Node | string)[] {
  const two = parts(s);
  if (!two[1]) return [two[0]];
  return two.map((t, i) => { const e = document.createElement(i ? 'in-uz' : 'in-en'); e.lang = i ? 'uz' : 'en'; e.textContent = t; return e; });
}
const last = new WeakMap<Element, string>();
/** Writes a text into an element, and only if it has changed */
export function put(e: Element, s: string) { if (last.get(e) === s && e.childNodes.length) return; last.set(e, s); e.replaceChildren(...both(s)); }
