import type { Flow, Say } from './flow';
import { D2R } from './maths';

/** What is said on the radio: who asks, who allows, who reads it back. Words are shown, not spoken. */
const ONES = ['nol', 'bir', 'ikki', 'uch', 'to‘rt', 'besh', 'olti', 'yetti', 'sakkiz', 'to‘qqiz'];
/** Headings are said figure by figure. */
export const digits = (n: number, k = 3) => String(Math.round(n)).padStart(k, '0').split('').map((d) => ONES[+d]).join(' ');
/** Where the wind comes from, to ten degrees, and metres a second. */
export function wind(w: Flow) { const { x, z } = w.f.wind, v = Math.hypot(x, z), from = Math.round(((Math.atan2(-x, z) / D2R + 360) % 360) / 10) * 10 || 360; return v < 1.5 ? 'Shamol kuchsiz.' : `Shamol ${digits(from)} gradus, ${ONES[Math.min(9, Math.round(v))]} metr.`; }
/** Every flight has its own wind: mostly across the runway from the north, as the two directions are used one after the other, never more than a light push from behind. */
export function breeze(r = Math.random) { const from = ((r() < .75 ? 347 : 167) + (r() * 2 - 1) * 28) * D2R, v = 1.5 + 4.5 * r(); return { x: -Math.sin(from) * v, z: Math.cos(from) * v }; }
/** How the runway is, when it is not dry. */
const state = (w: Flow) => w.f.wet > .6 ? ' Yo‘lak ho‘l, tormoz o‘rtacha ushlaydi.' : w.f.wet > .1 ? ' Tuman, yo‘lak nam.' : '';
const T = (text: string): Say => ({ who: 'Minora', text }), Y = (text: string): Say => ({ who: 'Siz', text });

export function talk(w: Flow, id: string): Say[] {
  const first = w.steps[1]?.id, fog = w.f.wet > .1 && w.f.wet <= .6;
  if (id === first) return [Y(`Minora, Lochin bir, angardaman. ${w.f.s.id === 'f35' ? 'Dvigatelni' : 'Dvigatellarni'} ishga tushirishga ruxsat so‘rayman.`), T(`Lochin bir, ishga tushirishga ruxsat. Yo‘lak nol yetti. ${wind(w)}`), Y('Ishga tushirishga ruxsat, yo‘lak nol yetti, Lochin bir.')];
  switch (id) {
    case 'park': return [Y('Lochin bir, yurishga ruxsat so‘rayman.'), T('Lochin bir, yurishga ruxsat. Yo‘lak nol yetti oldida to‘xtang.'), Y('Yo‘lak nol yetti oldida to‘xtayman, Lochin bir.')];
    case 'hold': return [Y('Lochin bir, yo‘lak nol yetti oldidaman, uchishga tayyorman.')];
    case 'line': return [T(`Lochin bir, yo‘lak nol yetti, uchishga ruxsat. ${wind(w)}${state(w)}`), Y('Yo‘lak nol yetti, uchishga ruxsat, Lochin bir.')];
    case 'out': return [T('Lochin bir, Chimqo‘rg‘onga kurs oling, uch ming metrga ko‘tariling.'), Y('Chimqo‘rg‘onga, uch ming metr, Lochin bir.')];
    case 'back': if (w.bent && w.lost < 0 && !w.missed) return [Y(`Minora, Lochin bir, ${w.f.harm.gear >= 1 ? 'shassi' : 'zakrilka'} shikastlandi. Qaytyapman.`), T(`Lochin bir, tushundim. Yo‘lak yigirma besh siz uchun bo‘sh. ${wind(w)}`), Y('Yo‘lak yigirma besh, rahmat, Lochin bir.')]; if (w.lost >= 0 && !w.missed) return [Y(`Minora, Lochin bir, favqulodda holat: ${w.lost ? 'o‘ng' : 'chap'} dvigatel o‘chdi, qaytyapman.`), T(`Lochin bir, tushundim. Yo‘lak yigirma besh siz uchun bo‘sh, yong‘in mashinalari tayyor. ${wind(w)}`), Y('Yo‘lak yigirma besh, rahmat, Lochin bir.')]; if (w.missed) return [Y('Lochin bir, ikkinchi doiraga ketyapman.'), T('Lochin bir, tushundim. Sakkiz yuz metrga chiqing, yo‘lakning shimolidan sharqqa uching.'), Y('Sakkiz yuz metr, shimoldan sharqqa, Lochin bir.')]; return [Y('Lochin bir, Chimqo‘rg‘on ustidaman, qaytishga tayyorman.'), T('Lochin bir, qayting, sakkiz yuz metrga pasaying. Yo‘lak yigirma besh.'), Y('Sakkiz yuz metr, yo‘lak yigirma besh, Lochin bir.')];
    case 'down': return [T('Lochin bir, shassi chiqqach xabar bering.'), Y('Xabar beraman, Lochin bir.')];
    case 'final': return [Y(fog ? 'Lochin bir, qo‘nish chizig‘idaman, shassi chiqdi.' : 'Lochin bir, yo‘lakni ko‘ryapman, shassi chiqdi.'), T(`Lochin bir, yo‘lak yigirma besh, qo‘nishga ruxsat. ${wind(w)}${state(w)}`), Y('Yo‘lak yigirma besh, qo‘nishga ruxsat, Lochin bir.')];
    case 'vacate': return [T('Lochin bir, yo‘lak oxirida o‘ngga chiqing.'), Y('Yo‘lak oxirida o‘ngga, Lochin bir.')];
    case 'home': return [Y('Lochin bir, yo‘lakni bo‘shatdim.'), T('Lochin bir, angargacha yuring. Xush kelibsiz.'), Y('Angargacha, rahmat, Lochin bir.')];
  }
  return [];
}
/** Lets one speak after the other, with the pause of a hand on the button. */
export class Tower {
  private q: Say[] = []; private next = 0; private end = 0;
  constructor(private put: (s: Say, seconds: number) => void, private hide: () => void) {}
  /** A new step: what was still to be said about the one before is dropped. */
  step(w: Flow, id: string, t: number) { const s = talk(w, id); if (!s.length) return; this.q = s; this.next = Math.max(t + .9, this.end ? Math.min(this.end, t + 2) : 0); }
  /** Something said in between, as by the second man in the F-14. */
  add(s: Say) { this.q.push(s); }
  update(t: number) {
    if (this.end && t > this.end) { this.end = 0; this.hide(); }
    if (!this.q.length || t < this.next) return; const s = this.q.shift()!, l = 1.7 + s.text.length * .055; this.put(s, l); this.next = t + l + .5; this.end = this.q.length ? this.next + 9 : t + l + 1.2;
  }
}
