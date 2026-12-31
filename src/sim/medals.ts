/** Small honours for doing one thing really well. A flight that was lost can earn one too. Limits chosen for play. */
export type Place = 'landing' | 'range' | 'strike' | 'duel' | 'race' | 'escort' | 'refuel' | 'low' | 'story';
export interface Medal { id: string; mode: Place; name: string; about: string }
export const MEDALS = [
  { id: 'feather', mode: 'landing', name: 'Pardek yengil', about: "Yerga soniyasiga 1 metrdan sekin tegib qo'ning" },
  { id: 'line', mode: 'landing', name: 'Tekis chiziq', about: "Yo'lakning qoq o'rtasiga qo'ning" },
  { id: 'eye', mode: 'landing', name: "Mo'ljalning o'zi", about: "Yo'lakdagi ikkita qalin oq chiziqqa 60 metrdan yaqin qo'ning" },
  { id: 'wet', mode: 'landing', name: "Yomg'ir uchuvchisi", about: "Yomg'irda kamida B bahoga qo'ning" },
  { id: 'dawn', mode: 'landing', name: 'Tong qushi', about: "Tongda kamida B bahoga qo'ning" },
  { id: 'owl', mode: 'landing', name: 'Tungi lochin', about: "Tunda kamida B bahoga qo'ning" },
  { id: 'blind', mode: 'landing', name: "Tumanda ko'rgan", about: "Tumanda kamida B bahoga qo'ning" },
  { id: 'crab', mode: 'landing', name: 'Shamolga qarshi', about: "Kuchli yon shamolda kamida B bahoga qo'ning" },
  { id: 'glider', mode: 'landing', name: "Sovuqqon", about: "Dvigateli o'chgan samolyotni yo'lakka qo'ndiring" },
  { id: 'marksman', mode: 'range', name: 'Mergan', about: '15 ta shar yoring' },
  { id: 'purist', mode: 'range', name: "Faqat to'p bilan", about: 'Raketasiz kamida 6 ta shar yoring' },
  { id: 'unseen', mode: 'strike', name: "Ko'rinmas", about: "Radarga deyarli ko'rinmay, missiyani bajaring" },
  { id: 'heavy', mode: 'strike', name: "Og'ir yuk", about: "Missiyani 8 G dan katta yuklama bilan bajaring" },
  { id: 'spotless', mode: 'duel', name: "Bitta ham o'q tegmadi", about: "Havo jangini shikastlanmay yuting" },
  { id: 'friend', mode: 'duel', name: 'Sodiq sherik', about: "Havo jangini Burgutni omon saqlab yuting" },
  { id: 'gunner', mode: 'duel', name: "Yaqin jang ustasi", about: "Raqibni to'p bilan urib tushiring" },
  { id: 'brave', mode: 'duel', name: 'Mard uchuvchi', about: "Jangda yutqazsangiz ham, kamida 3 raqibni urib tushiring" },
  { id: 'clean', mode: 'race', name: 'Toza parvoz', about: "Daradagi hamma halqadan o'ting" },
  { id: 'shadow', mode: 'race', name: "O'z soyasidan o'zdi", about: "O'zingizning eng tez vaqtingizni yangilang" },
  { id: 'guide', mode: 'escort', name: 'Yetakchi', about: 'Sirli samolyotni aerodromga boshlab keling' },
  { id: 'steady', mode: 'escort', name: "Qo'shaloq qanot", about: "Uning yonida bir marta ham uzoqlashmay turing" },
  { id: 'drink', mode: 'refuel', name: "Osmonda to'ldirdi", about: "Havoda bakni to'ldiring" },
  { id: 'oneshot', mode: 'refuel', name: 'Bir urinishda', about: "Tankerdan bir marta ham uzilmay to'ldiring" },
  { id: 'grass', mode: 'low', name: "O't tebratgan", about: '25 metrdan past uchib, omon qoling' },
  { id: 'patient', mode: 'low', name: 'Yer bilan tillashgan', about: '60 soniya uzluksiz 120 metrdan past uching' },
  { id: 'heir', mode: 'story', name: 'Lochin bir', about: "Hikoyaning birinchi mavsumini uchib o'ting" },
  { id: 'swallow', mode: 'story', name: "Qaldirg'och", about: "Hikoyaning ikkinchi mavsumini uchib o'ting" },
] as const satisfies readonly Medal[];
export type MedalId = (typeof MEDALS)[number]['id'];

/** What a flight has to show for itself, told by the mode it was flown in */
export type Deeds =
  | { mode: 'landing'; sink: number; aside: number; off: number; total: number; weather: string; trial?: string }
  | { mode: 'range'; burst: number; rockets: number }
  | { mode: 'strike'; seen: number; pull: number }
  | { mode: 'duel'; won: boolean; health: number; mate: boolean; gunned: number; downed: number }
  | { mode: 'race'; missed: number; time: number; best: number | null }
  | { mode: 'escort' | 'refuel'; slips: number }
  | { mode: 'low'; lowest: number; longest: number }
  /** The last chapter of a season has been flown to its end */
  | { mode: 'story'; season: number };

/** `rockets`: how many were fired. `off` and `aside`: metres from the painted target and from the middle of the runway */
export function earned(d: Deeds): MedalId[] {
  const list: [MedalId, boolean][] = d.mode === 'landing' ? [['feather', d.sink < 1], ['line', d.aside < 1.5], ['eye', d.off < 60], ['wet', d.weather === 'rain' && d.total >= 60], ['dawn', d.weather === 'dawn' && d.total >= 60], ['owl', d.weather === 'night' && d.total >= 60], ['blind', d.weather === 'fog' && d.total >= 60], ['crab', d.trial === 'cross' && d.total >= 60], ['glider', d.trial === 'glide']]
    : d.mode === 'range' ? [['marksman', d.burst >= 15], ['purist', !d.rockets && d.burst >= 6]]
    : d.mode === 'strike' ? [['unseen', d.seen < 0.1], ['heavy', d.pull > 8]]
    : d.mode === 'duel' ? [['spotless', d.won && d.health >= 1], ['friend', d.won && d.mate], ['gunner', d.gunned > 0], ['brave', !d.won && d.downed >= 3]]
    : d.mode === 'race' ? [['clean', !d.missed], ['shadow', d.best !== null && d.time < d.best]]
    : d.mode === 'low' ? [['grass', d.lowest < 25], ['patient', d.longest >= 60]]
    : d.mode === 'story' ? [['heir', d.season === 0], ['swallow', d.season === 1]]
    : d.mode === 'escort' ? [['guide', true], ['steady', !d.slips]] : [['drink', true], ['oneshot', !d.slips]];
  return list.filter(([, yes]) => yes).map(([id]) => id);
}

/** How often each was earned, as it is kept in the browser. Whatever else stands there is left out. */
export function counts(text: string | null): Partial<Record<MedalId, number>> {
  const out: Partial<Record<MedalId, number>> = {};
  try { const o = JSON.parse(text ?? '{}') as Record<string, unknown> | null; for (const m of MEDALS) { const n = o?.[m.id]; if (typeof n === 'number' && n > 0) out[m.id] = Math.min(9999, Math.floor(n)); } } catch { /* nothing yet */ }
  return out;
}
