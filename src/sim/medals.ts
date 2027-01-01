/** Small honours for doing one thing really well. A flight that was lost can earn one too. Limits chosen for play. */
export type Place = 'landing' | 'range' | 'strike' | 'duel' | 'race' | 'escort' | 'refuel' | 'low' | 'story';
export interface Medal { id: string; mode: Place; name: string; about: string }
export const MEDALS = [
  { id: 'feather', mode: 'landing', name: 'Light as a feather [Pardek yengil]', about: "Touch down at less than 1 meter per second [Yerga soniyasiga 1 metrdan sekin tegib qo'ning]" },
  { id: 'line', mode: 'landing', name: 'Straight line [Tekis chiziq]', about: "Land right on the centerline [Yo'lakning qoq o'rtasiga qo'ning]" },
  { id: 'eye', mode: 'landing', name: "Bullseye [Mo'ljalning o'zi]", about: "Land within 60 meters of the two thick white stripes [Yo'lakdagi ikkita qalin oq chiziqqa 60 metrdan yaqin qo'ning]" },
  { id: 'wet', mode: 'landing', name: "Rain pilot [Yomg'ir uchuvchisi]", about: "Land in the rain with grade B or better [Yomg'irda kamida B bahoga qo'ning]" },
  { id: 'dawn', mode: 'landing', name: 'Early bird [Tong qushi]', about: "Land at dawn with grade B or better [Tongda kamida B bahoga qo'ning]" },
  { id: 'owl', mode: 'landing', name: 'Night falcon [Tungi lochin]', about: "Land at night with grade B or better [Tunda kamida B bahoga qo'ning]" },
  { id: 'blind', mode: 'landing', name: "Fog eyes [Tumanda ko'rgan]", about: "Land in fog with grade B or better [Tumanda kamida B bahoga qo'ning]" },
  { id: 'crab', mode: 'landing', name: 'Into the wind [Shamolga qarshi]', about: "Land in a strong crosswind with grade B or better [Kuchli yon shamolda kamida B bahoga qo'ning]" },
  { id: 'glider', mode: 'landing', name: 'Cool head [Sovuqqon]', about: "Land on the runway with a dead engine [Dvigateli o'chgan samolyotni yo'lakka qo'ndiring]" },
  { id: 'marksman', mode: 'range', name: 'Marksman [Mergan]', about: 'Pop 15 balloons [15 ta shar yoring]' },
  { id: 'purist', mode: 'range', name: "Guns only [Faqat to'p bilan]", about: 'Pop 6 balloons or more without missiles [Raketasiz kamida 6 ta shar yoring]' },
  { id: 'unseen', mode: 'strike', name: "Invisible [Ko'rinmas]", about: "Finish the strike almost unseen by radar [Radarga deyarli ko'rinmay, missiyani bajaring]" },
  { id: 'heavy', mode: 'strike', name: "Heavy load [Og'ir yuk]", about: 'Finish the strike with a peak load above 8 G [Missiyani 8 G dan katta yuklama bilan bajaring]' },
  { id: 'spotless', mode: 'duel', name: "Not a scratch [Bitta ham o'q tegmadi]", about: 'Win the dogfight without damage [Havo jangini shikastlanmay yuting]' },
  { id: 'friend', mode: 'duel', name: 'True wingman [Sodiq sherik]', about: 'Win the dogfight with Burgut alive [Havo jangini Burgutni omon saqlab yuting]' },
  { id: 'gunner', mode: 'duel', name: 'Gunslinger [Yaqin jang ustasi]', about: "Shoot down a bandit with the gun [Raqibni to'p bilan urib tushiring]" },
  { id: 'brave', mode: 'duel', name: 'Brave pilot [Mard uchuvchi]', about: 'Shoot down 3 bandits, even if you lose the fight [Jangda yutqazsangiz ham, kamida 3 raqibni urib tushiring]' },
  { id: 'clean', mode: 'race', name: 'Clean run [Toza parvoz]', about: "Fly through every gate in the gorge [Daradagi hamma halqadan o'ting]" },
  { id: 'shadow', mode: 'race', name: "Faster than your ghost [O'z soyasidan o'zdi]", about: "Beat your own best time [O'zingizning eng tez vaqtingizni yangilang]" },
  { id: 'guide', mode: 'escort', name: 'Leader [Yetakchi]', about: 'Lead the silent airliner to the airfield [Sirli samolyotni aerodromga boshlab keling]' },
  { id: 'steady', mode: 'escort', name: "Wing to wing [Qo'shaloq qanot]", about: 'Stay beside it without drifting away once [Uning yonida bir marta ham uzoqlashmay turing]' },
  { id: 'drink', mode: 'refuel', name: "Filled up in the sky [Osmonda to'ldirdi]", about: "Fill your tanks in the air [Havoda bakni to'ldiring]" },
  { id: 'oneshot', mode: 'refuel', name: 'First try [Bir urinishda]', about: "Refuel without a single disconnect [Tankerdan bir marta ham uzilmay to'ldiring]" },
  { id: 'grass', mode: 'low', name: "Grass cutter [O't tebratgan]", about: 'Fly below 25 meters and live [25 metrdan past uchib, omon qoling]' },
  { id: 'patient', mode: 'low', name: 'Friend of the ground [Yer bilan tillashgan]', about: 'Stay below 400 ft for 60 seconds [60 soniya uzluksiz 400 ft (120 metr)dan past uching]' },
  { id: 'heir', mode: 'story', name: 'Lochin One [Lochin bir]', about: "Fly season one of the story [Hikoyaning birinchi mavsumini uchib o'ting]" },
  { id: 'swallow', mode: 'story', name: "Qaldirg'och", about: "Fly season two of the story [Hikoyaning ikkinchi mavsumini uchib o'ting]" },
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
