/**
 * The language of the game. Everything the player reads is English, and its Uzbek translation follows it in square brackets:
 * "Cleared to land [Qo'nishga ruxsat]". A text carries both in one string; `put` and `both` draw the second part smaller and dimmer.
 * Not translated: figures, names, and what a real cockpit writes on its instruments (GEAR, FLAPS, FUEL). Voices speak English only.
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
export const parts = (s: string): [en: string, uz: string] => { const m = PAIR.exec(s); return m ? [m[1], m[2]] : [s, '']; };
/** The English alone, where there is no room for more: a picture, a label for a screen reader */
export const en = (s: string) => parts(s)[0];
export const uz = (s: string) => parts(s)[1];
/** Several texts as one: all of the English first, then all of the Uzbek */
export function join(list: string[], by = ' ') {
  const all = list.filter(Boolean).map(parts), second = all.some((p) => p[1]) ? ` [${all.map((p) => p[1] || p[0]).join(by)}]` : '';
  return all.map((p) => p[0]).join(by) + second;
}
/** The text as nodes: the English, and the Uzbek in a dim `<i class="uz">` */
export function both(s: string): (Node | string)[] {
  const [first, second] = parts(s);
  if (!second) return [first];
  const i = document.createElement('i'); i.className = 'uz'; i.lang = 'uz'; i.textContent = `[${second.trim()}]`;
  return first ? [`${first} `, i] : [i];
}
const last = new WeakMap<Element, string>();
/** Writes a text into an element, and only if it has changed */
export function put(e: Element, s: string) { if (last.get(e) === s && e.childNodes.length) return; last.set(e, s); e.replaceChildren(...both(s)); }
