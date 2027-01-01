import { fileUrl, outdated } from '../files';
import { worded, type Hands } from './hands';
import { PLANES, type Plane, type PlaneId } from '../planes';
import type { Mission } from './coach';
import { isTrial, type Trial } from '../sim/trial';
import { both, en, label as called, put } from '../words';
import { ALL, SECTIONS, current, entriesOf, find, nextOf, reached, sectionOf, type Entry, type Filter, type Section } from './catalog';
import { OUTLINES } from './outlines';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** What to press: on a keyboard the keys themselves, on glass where the finger goes */
type Way = [keys: string[], text: string];

interface Card {
  id: Mission; name: string; about: string;
  level: 1 | 2 | 3; time: string;
  goal: string; tasks: string[];
  keys: Way[]; touch: Way[];
}

const LEVELS = ['Easy [Oson]', "Medium [O'rta]", 'Hard [Qiyin]'];
const NOSE: Way = [['S', 'W'], 'nose up, nose down [burun tepaga, pastga]'], TURN: Way = [['A', 'D'], "turn left, turn right [chapga, o'ngga burilish]"], POWER: Way = [['Shift', 'Q'], 'faster, slower [tezroq, sekinroq]'], PEDAL: Way = [['Z', 'X'], "rudder: nose left, nose right [burunni chapga, o'ngga siljitish]"];
const STICK_T: Way = [['stick'], "Stick on the right: pull it down to raise the nose [O'ngdagi dastak: pastga tortsangiz, burun ko'tariladi]"], POWER_T: Way = [['lever'], 'Throttle on the left: push it up to speed up [Chapdagi tortqi: tepaga sursangiz, tezlashadi]'];

export const MISSIONS: Card[] = [
  {
    id: 'learn', name: "Flight school [O'rganish]", about: "Your first flight: the jet is already in the air, and in one minute you learn to turn and add power. Symbols and screens come in the next parts. [Birinchi parvozingiz: samolyot havoda, uni burish va tezlatishni bir daqiqada o'rganasiz. Belgilar va ekranlar keyingi qismlarda.]", level: 1, time: '1-2 minutes a part [Har qismi 1-2 daqiqa]',
    goal: "Learn the symbols and the buttons. [Belgilar va tugmalarni o'rganing.]",
    tasks: ["Read about the symbol that is lit [Yoritilgan belgining izohini o'qing]", "When a task comes up, do it yourself [Vazifa chiqsa, o'zingiz bajarib ko'ring]", "Skip what you already know [Bilganingizni o'tkazib yuboring]"],
    keys: [NOSE, TURN, POWER, [['Enter'], 'next card [keyingi izoh]']], touch: [STICK_T, POWER_T],
  },
  {
    id: 'takeoff', name: 'Takeoff [Uchib chiqish]', about: "Start the engine, taxi to the runway yourself and take off. [Dvigatelni yoqib, yo'lakkacha o'zingiz borasiz va havoga ko'tarilasiz.]", level: 1, time: 'No limit [Cheklanmagan]',
    goal: "Take off from the runway. [Yo'lakdan havoga ko'tariling.]",
    tasks: ['Push the throttle all the way up [Tortqini oxirigacha oshiring]', "When the hint shows, gently raise the nose [Yozuv chiqqanda burunni ohista ko'taring]", "Bring the gear up [Shassini, ya'ni g'ildiraklarni yig'ing]"],
    keys: [POWER, NOSE, TURN, [['G'], "gear up [shassini yig'ish]"]], touch: [POWER_T, STICK_T, [['key'], "Gear button: brings the wheels up [Shassi tugmasi: g'ildiraklarni yig'adi]"]],
  },
  {
    id: 'landing', name: "Landing [Qo'nish]", about: "You're in the air, 4 miles from the runway. The softer and more precise the landing, the higher your score. [Yo'lakkacha 7 km qolgan, havodasiz. Qancha yumshoq va aniq qo'nsangiz, shuncha ko'p ball.]", level: 2, time: 'About 2 minutes [2 daqiqa atrofida]',
    goal: "Land softly and precisely. [Yo'lakka yumshoq va aniq qo'ning.]",
    tasks: ["Line up with the runway and descend slowly [Yo'lakka to'g'rilanib, asta pasaying]", "Close to the ground, raise the nose a little [Yerga yaqin burunni biroz ko'taring]", "Brake on the runway and stop [Yo'lakda tormoz bosib, to'xtang]"],
    keys: [NOSE, TURN, POWER, [['B'], 'brakes [tormoz]']], touch: [STICK_T, POWER_T, [['key'], "Brake button: stops you on the runway [Tormoz tugmasi: yo'lakda to'xtatadi]"]],
  },
  {
    id: 'range', name: 'Target practice [Nishon mashqi]', about: "Pop the balloons in the sky with guns and missiles. How many can you get? [Osmondagi sharlarni to'p va raketa bilan yorasiz. Nechtasiga ulgurasiz?]", level: 2, time: '90 seconds [90 soniya]',
    goal: "Pop as many balloons as you can in 90 seconds. [90 soniyada iloji boricha ko'p shar yoring.]",
    tasks: ["Put the ring on the balloon [Halqani sharga to'g'rilang]", "Get close and fire the gun [Yaqin borib, to'pdan oting]", "Far away, use a missile: it finds the balloon by itself [Uzoqdagisiga raketa: u sharni o'zi topadi]"],
    keys: [NOSE, TURN, [['Space'], "fire the gun [to'pdan otish]"], [['R'], 'missile [raketa]']], touch: [STICK_T, [['fire'], "Fire button: hold it to fire the gun [Otish tugmasi: bosib tursangiz, to'p otadi]"], [['rocket'], "Missile button: the missile finds the balloon by itself [Raketa tugmasi: raketa sharni o'zi topadi]"]],
  },
  {
    id: 'strike', name: "Mountain strike [Tog' missiyasi]", about: 'Fly a narrow gorge below the radar, drop your bomb on the target and dodge the missiles on the way out. [Tor darada radardan pastda uchasiz, nishonga bomba tashlab, raketalardan qochib chiqasiz.]', level: 3, time: 'About 2 minutes [2 daqiqa atrofida]',
    goal: 'Hit the target and get out alive. [Bombani nishonga tashlab, omon chiqing.]',
    tasks: ['Stay low, through the green gates [Yashil ramkalar ichidan, past uching]', 'Drop the bomb when DROP shows [DROP yozuvi chiqqanda bombani tashlang]', "Pull up hard, and drop flares if a missile comes [Burunni keskin ko'taring, raketa kelsa, tuzoq tashlang]"],
    keys: [NOSE, TURN, [['R'], 'drop the bomb [bombani tashlash]'], [['Space'], "flares: they fool the missile [issiq tuzoq: raketani chalg'itadi]"]], touch: [STICK_T, [['rocket'], 'Drop button: the bomb [Tashlash tugmasi: bomba]'], [['fire'], "Flares button: they fool the missile [Tuzoq tugmasi: raketani chalg'itadi]"]],
  },
  {
    id: 'duel', name: 'Dogfight [Havo jangi]', about: "An airliner is calling for help. Protect it with your wingman Burgut. At the end comes Quzg'un, the best of them all. [Yo'lovchi samolyoti yordam so'rayapti. Sherigingiz Burgut bilan uni himoya qiling. Oxirida raqiblarning eng zo'ri Quzg'un keladi.]", level: 3, time: 'About 4 minutes [4 daqiqa atrofida]',
    goal: "Shoot down four bandits. [To'rtta raqib samolyotni urib tushiring.]",
    tasks: ['Keep the bandit in the box: when the diamond shows, fire a missile [Raqibni ramkada ushlab turing: romb chiqsa, raketa oting]', "Up close, put the circle on him and fire the gun [Yaqinda doirachani uning ustiga keltirib, to'pdan oting]", 'If a missile comes at you, drop flares and break hard [Sizga raketa kelsa, tuzoq tashlab, keskin buriling]'],
    keys: [NOSE, TURN, [['R'], 'missile [raketa]'], [['Space'], "gun [to'p]"], [['T'], "flares: they fool the missile [issiq tuzoq: raketani chalg'itadi]"]], touch: [STICK_T, [['rocket'], 'Missile button: tap it when the diamond shows [Raketa tugmasi: romb chiqqanda bosing]'], [['fire'], "Fire button: the gun, up close [Otish tugmasi: yaqindan to'p]"], [['key'], "Flares button: they fool the missile [Tuzoq tugmasi: raketani chalg'itadi]"]],
  },
  {
    id: 'race', name: 'Gorge race [Dara poygasi]', about: "Race the clock through the gates of a snowy gorge. Next time you fly side by side with your own best run. [Qorli dara ichida halqalardan o'tib, vaqt bilan bellashasiz. Keyingi safar o'zingizning eng tez parvozingiz bilan yonma-yon uchasiz.]", level: 3, time: 'About 1 minute [1 daqiqa atrofida]',
    goal: "Fly through the gates and reach the finish as fast as you can. [Halqalardan o'tib, marraga iloji boricha tez yeting.]",
    tasks: ["Fly through the orange gate [To'q sariq halqa ichidan uching]", "Every missed gate adds 3 seconds [O'tkazib yuborilgan har halqa vaqtga 3 soniya qo'shadi]", "Go under the bridges and keep off the rocks [Ko'priklar tagidan o'ting, qoyaga yaqinlashmang]"],
    keys: [NOSE, TURN, POWER], touch: [STICK_T, POWER_T],
  },
  {
    id: 'escort', name: 'Airliner escort [Hamrohlik]', about: "An airliner isn't answering the radio. Find it, fly up next to it and lead it to the airfield. No shooting. [Bir yo'lovchi samolyoti radioga javob bermayapti. Uni topib, yoniga borasiz va aerodromga boshlab kelasiz. Otishma yo'q.]", level: 2, time: 'About 3 minutes [3 daqiqa atrofida]',
    goal: 'Find the silent airliner and get it to follow you. [Jim qolgan samolyotni topib, orqangizdan ergashtiring.]',
    tasks: ["Find it by the marker [Belgi bo'yicha uni toping]", 'Hold off its left wing for 20 seconds [Chap qanoti yonida 20 soniya turing]', 'Rock your wings three times and fly beside it [Qanotingizni uch marta silkiting va yonida uching]'],
    keys: [NOSE, TURN, POWER], touch: [STICK_T, POWER_T],
  },
  {
    id: 'refuel', name: "Air refueling [Havoda yoqilg'i]", about: "You're running out of fuel. Slide in under a flying tanker and fill up in the air. [Yoqilg'i tugayapti. Uchib ketayotgan tanker ostiga kirib, havoda bakni to'ldirasiz.]", level: 3, time: 'About 2 minutes [2 daqiqa atrofida]',
    goal: "Connect to the tanker and fill your tanks. [Tankerga ulanib, bakni to'ldiring.]",
    tasks: ['Come in on the tanker from behind and below [Tankerga orqadan va pastdan yaqinlashing]', "Follow the cues on the glass with small corrections [Oynadagi yo'l-yo'riqqa qarab, ohista to'g'rilang]", "Once connected, hold still until the tanks are full [Ulangach, bak to'lguncha tinch turing]"],
    keys: [NOSE, TURN, POWER], touch: [STICK_T, POWER_T],
  },
  {
    id: 'low', name: 'Low flying [Past parvoz]', about: "Skim the hills just above the ground. The lower and faster you fly, the faster you score. [Tepaliklar ustida yerga tegay deb uchasiz. Qancha past va tez bo'lsangiz, ball shuncha tez yig'iladi.]", level: 2, time: '90 seconds [90 soniya]',
    goal: "Fly as low and as fast as you can to score. [Iloji boricha past va tez uchib, ball yig'ing.]",
    tasks: ['Get below 400 ft and you start to score [400 ft (120 metr)dan pastga tushing: ball yozila boshlaydi]', "Stay low and the score counts double, then triple [Pastda qolsangiz, ball ikki va uch barobar o'sadi]", "Raise the nose early before a hill [Tepalik oldida burunni erta ko'taring]"],
    keys: [NOSE, TURN, POWER], touch: [STICK_T, POWER_T],
  },
  {
    id: 'free', name: 'Free flight [Erkin parvoz]', about: "You start in the air, among the mountains. No score, no hurry. [Tog'lar orasida, havoda boshlaysiz. Baho ham, shoshilish ham yo'q.]", level: 1, time: 'No limit [Cheklanmagan]',
    goal: 'Fly wherever you like. [Istagan tomoningizga uching.]',
    tasks: ["Explore the valley and the mountains [Vodiy va tog'larni aylanib chiqing]", "Speed up and try flying low [Tezlikni oshirib, past uchib ko'ring]", "Go back to the airfield and land if you like [Xohlasangiz, aerodromga qaytib qo'ning]"],
    keys: [NOSE, TURN, POWER, [['C'], "outside view [tashqaridan ko'rish]"]], touch: [STICK_T, POWER_T, [['glance'], "Drag on the sky to look around [Osmonga barmoq qo'yib suring: atrofga qaraysiz]"]],
  },
];

/** Top speed level and low (1000 m) with the burner lit, as the flight model really reaches it; checked in tests/menu.test.ts */
export const TOP_SPEED: Record<PlaneId, number> = { f16: 1480, f35: 1225, f18: 1380, f22: 1515 };
/** Modes that are flown in one jet only: their bombs, helmet signs or records belong to it */
const ONLY: Partial<Record<Mission, PlaneId>> = { strike: 'f18', duel: 'f35', race: 'f35', low: 'f35', escort: 'f35', refuel: 'f35' };
/** Modes whose weather can be chosen */
const SKIES: Mission[] = ['takeoff', 'landing', 'free', 'range'];
const SKY: [string, string][] = [['Clear day [Ochiq kun]', 'clear'], ['Dawn [Tong]', 'dawn'], ['Night [Tun]', 'night'], ['Rain [Yomg\'ir]', 'rain'], ['Fog [Tuman]', 'fog']];
/** Where a free flight may begin, and what is said of it */
const FROM: [name: string, value: string, about: string][] = [
  ['In the air [Havodan]', 'air', "You start in the air, among the mountains. No score, no hurry. [Tog'lar orasida, havoda boshlaysiz. Baho ham, shoshilish ham yo'q.]"],
  ['Runway [Yo\'lakdan]', 'runway', "You start on the runway with the engine running. Take off and fly where you like. [Yo'lakda, dvigatel ishlab turgan holda boshlaysiz. Uchib, istagan tomoningizga boring.]"],
  ['Parking [Parkovkadan]', 'parking', "The jet is parked with its engine off. Start it, taxi to the runway and fly where you like. [Samolyot parkovkada, dvigateli o'chiq. Uni yoqib, yo'lakka chiqasiz va istagan tomoningizga uchasiz.]"],
];
const SKY_ICON: Record<string, string> = {
  clear: '<circle cx="12" cy="12" r="4.200"/><path d="M12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M5 5l1.700 1.700M17.300 17.300 19 19M19 5l-1.700 1.700M6.700 17.300 5 19"/>',
  dawn: '<path d="M2 18h20M6 18a6 6 0 0 1 12 0M12 5v4M4.500 10.500l1.500 1.300M19.500 10.500 18 11.800M7 21.500h10"/>',
  night: '<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z"/>',
  rain: '<path d="M7 14a4 4 0 0 1 .5-8 5 5 0 0 1 9.500 1.500A3.300 3.300 0 0 1 17 14zM8 17.500 7 21M12.500 17.500l-1 3.500M17 17.500 16 21"/>',
  fog: '<path d="M7 11.500a3.500 3.500 0 0 1 .5-7 5 5 0 0 1 9.500 1.500 2.800 2.800 0 0 1 0 5.500M3 15.500h18M5 19.500h14"/>',
};
const comma = (x: number) => x.toFixed(1);

/** Name, the figure as people say it, and the share of its bar, which starts from nothing */
export function figures({ id, flight, approach, gun }: Plane): [string, string, number][] {
  const roll = Math.round((flight.roll[0] + flight.roll[1]) * 180 / Math.PI / 5) * 5, tons = (flight.dryMass + flight.startFuel) / 1000;
  const touch = Math.round((approach[0] + approach[1]) / 2 * 1.852 / 5) * 5;
  return [
    ['Top speed [Tezlik]', `${TOP_SPEED[id]} km/h`, TOP_SPEED[id] / 1600],
    ["Roll rate [Yonga ag'darilish]", `${roll}° per second [soniyasiga ${roll}°]`, roll / 260],
    ["Weight [Og'irlik]", `${comma(tons)} t`, tons / 27],
    ["Landing speed [Qo'nish tezligi]", `${touch} km/h`, touch / 330],
    ["Gun rounds [To'pdagi o'q]", `${gun.rounds}`, gun.rounds / 560],
  ];
}

const el = (tag: string, cls = '', ...inside: (Node | string)[]) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...inside.flatMap((x) => (typeof x === 'string' ? both(x) : x)));
  return e;
};

/** A row with a bar, used for the jets and for the marks after a landing */
export function meter(name: string, value: string, share: number, mark = '') {
  const bar = el('i'); bar.style.setProperty('--share', String(Math.max(0, Math.min(1, share))));
  const row = el('div', 'meter', el('dt', '', name), el('dd', '', value), bar);
  if (mark) row.append(el('dd', 'mark', mark));
  return row;
}
export const line = (name: string, value: string) => el('div', 'fact', el('dt', '', name), el('dd', '', value));

const ICONS: Record<string, string> = {
  stick: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="14.5" r="3.6" fill="currentColor"/>',
  lever: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M5 9h14" stroke-width="4"/>',
  pedal: '<rect x="2" y="8" width="20" height="8" rx="2"/><path d="M12 6.5v11" stroke-width="5"/>',
  key: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M8 12h8"/>',
  fire: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2" fill="currentColor"/>',
  rocket: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v9M8.8 10.2 12 7l3.2 3.2"/>',
  glance: '<path d="M4 12h16M7.5 8.5 4 12l3.5 3.5M16.5 8.5 20 12l-3.5 3.5"/>',
};
function ways(list: Way[], desk: boolean, hands: Hands) {
  return el('dl', desk ? 'ways' : 'ways touch', ...list.map((w) => {
    const keys = w === NOSE && hands === 'up' ? ['W', 'S'] : w[0], text = worded(w[1], hands);
    const dt = el('dt');
    if (desk) dt.append(...keys.map((k) => el('kbd', '', k)));
    else dt.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[keys[0]]}</svg>`;
    return el('div', '', dt, el('dd', '', text));
  }));
}
const ALL_KEYS: Way[] = [
  NOSE, TURN, [['Mouse'], 'click and drag: this is a stick too [bosib suring: bu ham dastak]'], POWER, [['G', 'F', 'B'], 'gear, flaps, brakes [shassi, zakrilka, tormoz]'], PEDAL,
  [['Enter'], 'start the engine [dvigatelni yoqish]'],
  [['Space', 'R'], "gun and missile, in the mountain strike flares and bomb [otish va raketa, tog' missiyasida tuzoq va bomba]"], [['T'], 'flares in the dogfight [havo jangida tuzoq]'], [['K'], 'hold it in the dogfight to keep your eyes on the bandit [bosib tursangiz, jangda dushmanni kuzatadi]'], [['C'], "inside or outside view [ichkaridan yoki tashqaridan ko'rish]"], [['J', 'L'], "turn your head left, right and back [boshni chapga, o'ngga va orqaga burish]"], [['Right button'], 'of the mouse, held and dragged: look around, back and up [sichqonchaning o\'ng tugmasini bosib suring: atrofga, orqaga va tepaga qaraysiz]'], [['V'], 'look at the cockpit screens [kabina ekranlariga qarash]'], [['Esc'], 'pause [pauza]'],
];
const ALL_TOUCH: Way[] = [
  STICK_T, POWER_T, [['pedal'], "Rudder: moves the nose left and right. On the ground it steers the jet [Pedal: burunni chapga, o'ngga siljitadi. Yerda samolyotni buradi]"], [['key'], "Gear: the wheels. Flaps: help you fly slowly. Brake [Shassi: g'ildiraklar. Zakrilka: sekin uchishga yordam. Tormoz]"], [['fire'], 'Fire, flares in the mountain strike [Otish, missiyada tuzoq]'], [['rocket'], 'Missile, bomb in the mountain strike [Raketa, missiyada bomba]'], [['glance'], "Drag on the sky to look around. Drag up and your head goes down to the screens [Osmonga barmoq qo'yib suring: atrofga qaraysiz. Tepaga sursangiz, bosh pastga, ekranlarga egiladi]"],
];
/** The controls of one mode, for whoever flies it the first time */
export const lead = (m: Mission, desk: boolean, hands: Hands) => { const c = MISSIONS.find((x) => x.id === m)!; return ways(desk ? c.keys : c.touch, desk, hands); };
export const help = (desk: boolean, hands: Hands) => ways(desk ? ALL_KEYS : ALL_TOUCH, desk, hands);

interface Hooks {
  saved(key: string): string | null;
  save(key: string, value: string): void;
  /** Puts this jet on the runway. False if it could not be fetched. */
  choose(id: PlaneId): Promise<boolean>;
  /** Fetches the other jets quietly, so that they appear at once */
  fetchJets(): void;
  /** Whatever a flight needs that is not here yet */
  prepare(m: Mission): Promise<boolean>;
  /** Opens the story at one chapter */
  tale(n: number): void;
  /** The weather that is chosen for flights over the valley */
  weather(m: Mission): string;
  /** Says that this version is no longer on the server */
  renewed(): void;
  start(m: Mission): void;
  desk(): boolean;
  /** The panels have moved: the camera looks for the jet's new place */
  moved(): void;
}

/** The pictures of the modes, fetched ahead. Never fails: a missing picture only leaves its card plain. */
export const menuPictures = () => Promise.all(MISSIONS.map(({ id }) => new Promise<void>((done) => { const i = new Image(); i.onload = i.onerror = () => done(); i.src = fileUrl(`mode-${id}.webp`); })));

/** The hangar: the jet, the mission and one button. The jets and the missions have a page each; the first time a mode is flown, a card says how. */
export function createMenu(hooks: Hooks) {
  const root = $('menu'), pick = $('pick'), next = $<HTMLButtonElement>('next'), flyNow = $<HTMLButtonElement>('pick-fly'), brief = $('brief'), go = $<HTMLButtonElement>('brief-go'), yard = $('yard'), skies = $('skies');
  const known = (m: string | null): m is Mission => MISSIONS.some((c) => c.id === m), jetName = (p: string | null): p is PlaneId => !!p && p in PLANES;
  let busy = false, wrong = '';
  let mission: Mission = 'learn', plane: PlaneId = 'f16';
  { const m = hooks.saved('mission'), p = hooks.saved('plane'); if (known(m)) mission = m; if (jetName(p)) plane = p; }
  /** A chapter of the story that the first screen leads to; none: a mission by itself */
  let chapter: Entry | null = null;
  const card = () => MISSIONS.find((c) => c.id === mission)!, entry = () => chapter ?? current(mission, hooks.saved);
  /** The mission is flown in one jet only; the player's own choice comes back afterwards. */
  const bound = (): PlaneId | undefined => (chapter ? chapter.plane : ONLY[mission]), jet = (): PlaneId => bound() ?? plane;
  /** Where a free flight begins */
  const begins = () => { const b = hooks.saved('free-from'); return b === 'runway' || b === 'parking' ? b : 'air'; };
  const parked = () => (mission === 'free' ? begins() === 'parking' : mission === 'takeoff' && hooks.saved('begin') !== 'runway'), shown = () => hooks.saved('landing-by') === 'teacher';
  const trial = (): Trial => { const t = hooks.saved('trial'); return isTrial(t) ? t : ''; };
  const icon = (inside: string, cls = '') => { const s = document.createElement('span'); s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"${cls && ` class="${cls}"`}>${inside}</svg>`; return s.firstElementChild!; };
  const text = (tag: string, cls: string, words: string) => { const e = el(tag, cls); put(e, words); return e; };

  function radio(pick_: () => void, ...inside: Node[]) {
    const b = el('button', '', ...inside) as HTMLButtonElement;
    b.type = 'button'; b.setAttribute('role', 'radio'); b.addEventListener('click', pick_);
    return b;
  }
  const button = (press: () => void, cls: string, ...inside: Node[]) => { const b = el('button', cls, ...inside) as HTMLButtonElement; b.type = 'button'; b.addEventListener('click', press); return b; };

  // ---- the jets, each by its outline from above
  const jetButtons = (Object.keys(PLANES) as PlaneId[]).map((id) => {
    const shape = document.createElement('span'); shape.innerHTML = `<svg viewBox="-28 0 56 80" aria-hidden="true"><path d="${OUTLINES[id]}"/></svg>`;
    return { id, b: radio(() => pickPlane(id), shape.firstElementChild!, document.createTextNode(PLANES[id].name)) };
  });
  $('jets').replaceChildren(...jetButtons.map((x) => x.b));
  function openYard() { yard.hidden = false; root.classList.add('yard'); refresh(); if (hooks.desk()) $('yard-done').focus({ preventScroll: true }); }
  function shutYard() { if (yard.hidden) return; yard.hidden = true; root.classList.remove('yard'); refresh(); if (hooks.desk()) $('jet-open').focus({ preventScroll: true }); }
  $('jet-open').addEventListener('click', openYard); $('yard-done').addEventListener('click', shutYard); $('yard-close').addEventListener('click', shutYard);
  // A finger drawn across the hangar brings the next jet.
  { let from: { x: number; y: number } | null = null; const space = $('space');
    space.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY }; });
    addEventListener('pointerup', (e) => {
      if (!from) return; const dx = e.clientX - from.x, dy = e.clientY - from.y; from = null;
      if (Math.hypot(dx, dy) < 45 || (bound() && yard.hidden) || root.hidden) return;
      // The screen may be turned by the game itself: then along it is up and down.
      const turned = $('stage').classList.contains('turned'), along = turned ? dy : dx; if (Math.abs(along) < Math.abs(turned ? dx : dy)) return;
      step(along < 0 ? 1 : -1);
    }); }
  const step = (way: number) => { const all = Object.keys(PLANES) as PlaneId[]; pickPlane(all[(all.indexOf(jet()) + way + all.length) % all.length]); };

  // ---- the weather, one button in the corner
  const sky = $('sky');
  sky.addEventListener('click', () => {
    if (!skies.hidden) { shutSky(); return; }
    const now = hooks.weather(mission), box = skies.querySelector('div')!;
    box.replaceChildren(...SKY.filter(([, id]) => mission !== 'range' || (id !== 'night' && id !== 'fog')).map(([name, id]) => { const b = radio(() => { hooks.save('weather', id); shutSky(); refresh(); }, icon(SKY_ICON[id]), text('span', '', name)); b.setAttribute('aria-checked', String(id === now)); return b; }));
    skies.hidden = false; if (hooks.desk()) box.querySelector<HTMLElement>('[aria-checked=true]')?.focus({ preventScroll: true });
  });
  const shutSky = () => { if (skies.hidden) return; skies.hidden = true; if (hooks.desk()) sky.focus({ preventScroll: true }); };
  $('sky-close').addEventListener('click', shutSky);

  /** The first time a mode is flown, a card says how. The lesson itself says how: a newcomer is in the air after one press. */
  const unread = () => mission !== 'learn' && !(mission === 'landing' && shown()) && (!hooks.saved('stick') || !hooks.saved(`seen-${mission}`));
  /** What the button does: "Fly" only where the flight itself begins; a chapter is read first, and so is a card. */
  const does = () => (chapter ? (chapter.chapter ? 'Continue [Davom etish]' : 'Start story [Hikoyani ochish]') : unread() ? 'How to fly [Qanday uchiladi]' : 'Fly [Boshlash]');
  function draw() {
    const e = entry(), id = jet(), p = PLANES[id];
    for (const { id: k, b } of jetButtons) { const on = k === id; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; }
    for (const h of root.querySelectorAll('.jet-name')) put(h, p.name);
    const numbers = figures(p), rows: [string, string][] = [['Top speed [Eng katta tezlik]', numbers[0][1].replace('km/soat', 'km/h')], ['Landing [Qo\'nish]', numbers[3][1].replace('km/soat', 'km/h')], ['Rounds [O\'q]', String(p.gun.rounds)]];
    $('figures').replaceChildren(...rows.map(([n, v]) => el('div', '', el('dd', '', v), text('dt', '', n))));
    put($('jet-only'), bound() ? `${en(e.name)} is flown in the ${p.name}. With another jet you go on to free flight. [Bu topshiriq ${p.name} bilan uchiladi. Boshqasini tanlasangiz, erkin parvozga o'tasiz.]` : ''); $('jet-only').hidden = !bound();
    const goal = $('goal');
    put(goal.querySelector('small')!, e === nextOf(hooks.saved, plane) ? 'Next [Keyingi]' : sectionOf(e).name);
    goal.querySelector('small')!.hidden = !!wrong || e.mission === 'free';
    put(goal.querySelector('b')!, wrong || (e.mission === 'free' ? sectionOf(e).name : e.name)); goal.classList.toggle('wrong', !!wrong);
    if (wrong) goal.setAttribute('role', 'alert'); else goal.removeAttribute('role');
    sky.hidden = !!chapter || !SKIES.includes(mission) || (mission === 'landing' && !!e.set?.['landing-by']); sky.firstElementChild!.innerHTML = SKY_ICON[hooks.weather(mission)] ?? SKY_ICON.clear;
    put(sky.lastElementChild!, SKY.find(([, k]) => k === hooks.weather(mission))?.[0] ?? SKY[0][0]);
    for (const b of [next, go, flyNow]) { b.setAttribute('aria-busy', String(busy)); put(b.firstElementChild!, busy ? 'Loading [Yuklanmoqda]' : wrong ? 'Try again [Qayta urinish]' : b === go ? 'Fly [Boshlash]' : does()); }
    if (!pick.hidden) pages();
  }

  // ---- the missions: sections, their chapters, and the search; one page on a phone, side by side on a wide screen
  let view: 'cats' | 'list' | 'find' = 'cats', section: Section = SECTIONS[0], chosen: Entry = ALL[0];
  /** With fewer missions than this four groups are quicker than a search. */
  const SEARCH = 60;
  const unfolded = new Set<string>(), filter: Filter = { text: '', plane: '', level: 0, result: '' };
  const STAR = '<path d="M12 2.500l2.900 6.300 6.900.8-5.100 4.700 1.400 6.800L12 17.700l-6.100 3.400 1.400-6.800L2.200 9.600l6.900-.8z"/>';
  const at = (e: Entry) => reached(e, hooks.saved, plane);
  function mark(e: Entry) {
    const r = at(e), box = el('span', 'end');
    if (e.mission === 'free') return box;
    if (r.locked) box.append(icon('<rect x="5" y="11" width="14" height="10"/><path d="M8 11V7.500a4 4 0 0 1 8 0V11"/>', 'line'));
    else if (r.stars !== null) for (let i = 0; i < 3; i++) box.append(icon(STAR, i < r.stars ? 'star on' : 'star'));
    else if (r.done) box.append(icon('<path d="M4 12.500l5.500 5.500L20 6"/>', 'line'));
    return box;
  }
  function row(e: Entry, n: number, long = false) {
    const locked = at(e).locked, b = radio(() => { select(e); if (view === 'find' && !hooks.desk()) reveal(e); }, ...(n ? [el('small', '', String(n))] : []), text('b', '', locked ? 'Locked [Hali yopiq]' : e.name), ...(long ? [text('small', 'of', sectionOf(e).name)] : []), mark(e));
    b.className = `row${long ? ' long' : ''}`; b.disabled = locked; b.setAttribute('aria-checked', String(e === chosen));
    return b;
  }
  const count = (list: Entry[]) => `${list.filter((e) => at(e).done).length} / ${list.length}`;
  function sections() {
    $('pick-cats').replaceChildren(...SECTIONS.map((s) => {
      const all = entriesOf(s), i = el('i'); i.style.backgroundImage = `url(${fileUrl(s.picture)})`;
      const b = button(() => enter(s), 'cat', i, text('b', '', s.name), text('small', '', s.about), el('span', 'end', s.id !== 'free' ? count(all) : '')); b.setAttribute('aria-current', String(s === section && view !== 'cats')); return b;
    }));
  }
  /** More than this many, and the chapters fold: only the one that is being flown stands open. */
  const MANY = 20;
  /** Chapters of the story that are still closed are one line in all, not a row each. */
  function chapters() {
    let n = 0;
    const fold = entriesOf(section).length > MANY, shut_ = entriesOf(section).filter((e) => at(e).locked).length;
    const from_ = section.id !== 'free' ? [] : [text('h3', '', 'Where to start [Qayerdan boshlash]'), either('Where to start [Qayerdan boshlash]', 'free-from', FROM.map(([name, k]) => [name, k, k === begins()]), () => { chapters(); pages(); }), text('h3', '', 'Weather [Ob-havo]')];
    $('pick-list').replaceChildren(...from_, ...section.parts.flatMap((p, i) => {
      const from = n, key = `${section.id}/${i}`, open = !fold || unfolded.has(key); n += p.entries.length;
      const rows = open ? p.entries.flatMap((e, k) => (at(e).locked ? [] : [row(e, from + k + 1)])) : [];
      if (section.parts.length === 1 || (!fold && !rows.length)) return rows;
      if (!fold) return [text('h3', '', p.name), ...rows];
      const h = button(() => { if (open) unfolded.delete(key); else unfolded.add(key); chapters(); }, 'fold', text('b', '', p.name), el('span', 'end', count(p.entries), icon('<path d="M5 9l7 7 7-7"/>', 'line')));
      h.setAttribute('aria-expanded', String(open)); return [h, ...rows];
    }), ...(shut_ ? [text('p', 'later', `${shut_} more ${shut_ === 1 ? 'chapter' : 'chapters'} ahead [Oldinda yana ${shut_} bob]`)] : []));
  }
  const LEVEL = ['Any level [Daraja]', ...LEVELS];
  function results() {
    const list = find(filter, hooks.saved, plane), chip = (name: string, on: boolean, press: () => void) => { const b = button(() => { press(); results(); }, 'chip', text('span', '', name)); b.setAttribute('aria-pressed', String(on)); return b; }, ids = ['', ...Object.keys(PLANES)] as Filter['plane'][];
    $('pick-chips').replaceChildren(
      chip(filter.plane ? `${PLANES[filter.plane].name} [Samolyot]` : 'Any jet [Samolyot]', !!filter.plane, () => { filter.plane = ids[(ids.indexOf(filter.plane) + 1) % ids.length]; }),
      chip(LEVEL[filter.level], !!filter.level, () => { filter.level = (filter.level + 1) % 4 as Filter['level']; }),
      chip(filter.result === 'new' ? 'Not flown [Uchilmagan]' : filter.result ? 'Flown [Uchilgan]' : 'Any result [Natija]', !!filter.result, () => { filter.result = ({ '': 'new', new: 'done', done: '' } as const)[filter.result]; }));
    put($('pick-count'), list.length ? `${list.length} ${list.length === 1 ? 'mission' : 'missions'} [${list.length} ta topshiriq]` : 'Nothing found. Try another word. [Topilmadi. Boshqa so\'z yozib ko\'ring.]');
    $('pick-found').replaceChildren(...list.slice(0, 200).map((e) => row(e, 0, true)));
  }
  function pages() {
    const e = chosen, c = MISSIONS.find((x) => x.id === e.mission)!;
    pick.dataset.view = view; $('pick-find').hidden = ALL.length < SEARCH;
    put($('pick-title'), view === 'cats' || hooks.desk() ? 'Missions [Topshiriqlar]' : view === 'find' ? 'Search [Qidirish]' : section.name);
    $('pick-now').querySelector('i')!.style.backgroundImage = `url(${fileUrl(e.picture)})`;
    $('pick-next').hidden = e !== nextOf(hooks.saved, plane);
    if (!busy && !wrong) put(flyNow.firstElementChild!, does());
    put($('pick-name'), e.name);
    $('pick-facts').replaceChildren(...[e.minutes ? `${e.minutes} min` : '', PLANES[e.plane ?? ONLY[e.mission] ?? plane].name, LEVELS[e.level - 1]].filter(Boolean).map((t) => text('span', '', t)));
    put($('pick-about'), e.chapter !== undefined ? '' : e.mission === 'free' ? FROM.find(([, k]) => k === begins())![2] : e.about ?? c.about);
  }
  function show(v: typeof view) {
    view = v; sought = false; sections(); if (v === 'find') results(); else chapters();
    pages();
    if (v === 'find') $('pick-text').focus({ preventScroll: true });
    else if (v === 'list') { $('pick-list').scrollTop = 0; $('pick-list').querySelector('[aria-checked=true]')?.scrollIntoView({ block: 'nearest' }); }
  }
  function enter(s: Section) {
    const all = entriesOf(s);
    section = s;
    if (!all.includes(chosen)) select(s.id === 'free' ? current('free', hooks.saved) : all.find((e) => { const r = at(e); return !r.done && !r.locked; }) ?? all[0], false);
    // The chapter with the chosen mission stands open.
    s.parts.forEach((p, i) => { if (p.entries.includes(chosen)) unfolded.add(`${s.id}/${i}`); });
    show('list');
  }
  /** Writes the mission down with everything that belongs to it; its jet is brought in behind the page. A chapter of the story only opens its scene. */
  function select(e: Entry, draw_ = true) {
    chosen = e; chapter = e.chapter === undefined ? null : e;
    if (chapter) void fetchPick();
    else { for (const [k, v] of Object.entries(e.set ?? {})) hooks.save(k, v); pickMission(e.mission); }
    if (draw_) for (const b of pick.querySelectorAll('[role=radio]')) b.setAttribute('aria-checked', 'false');
    if (draw_ && !pick.hidden) { if (view === 'find') results(); else chapters(); pages(); }
  }
  /** Opens the section and the chapter that a mission stands in */
  function unfold(e: Entry) { section = sectionOf(e); section.parts.forEach((p, i) => { if (p.entries.includes(e)) unfolded.add(`${section.id}/${i}`); }); }
  /** On a phone the search has no room for the button that flies: what was found is shown in its own place, and Back leads to the search again. */
  let sought = false;
  function reveal(e: Entry) { unfold(e); show('list'); sought = true; pick.querySelector('#pick-list [aria-checked=true]')?.scrollIntoView({ block: 'nearest' }); }
  function openPick() {
    chosen = entry(); pick.hidden = false; unfold(chosen);
    show(hooks.desk() ? 'list' : 'cats'); $('pick-cats').scrollTop = 0;
    if (hooks.desk()) flyNow.focus({ preventScroll: true });
  }
  function drop() { if (pick.hidden) return; pick.hidden = true; refresh(); if (hooks.desk()) $('mission').focus({ preventScroll: true }); }
  /** One page back, and from the first one to the hangar */
  function back() { if (view === 'find') show(hooks.desk() ? 'list' : 'cats'); else if (view === 'list' && !hooks.desk()) show(sought ? 'find' : 'cats'); else drop(); }
  $('mission').addEventListener('click', () => { if (wrong) { wrong = ''; draw(); } openPick(); });
  $('pick-close').addEventListener('click', back);
  $('pick-find').addEventListener('click', () => (view === 'find' ? back() : show('find')));
  $<HTMLInputElement>('pick-text').addEventListener('input', (e) => { filter.text = (e.target as HTMLInputElement).value; results(); });
  $('pick-now').parentElement!.addEventListener('submit', (e) => e.preventDefault());
  /** The story opens its page; everything else flies. */
  function lead() { if (chapter && !wrong) hooks.tale(chapter.chapter!); else if (chapter) void fetchPick(); else void fly(); }
  flyNow.addEventListener('click', () => {
    lead();
  });

  /** Two or more words side by side, one of them chosen */
  function either(label: string, key: string, ways_: [name: string, value: string, on: boolean][], then: () => void) {
    const box = el('div', 'from'); box.setAttribute('role', 'radiogroup'); called(box, label);
    for (const [name, value, on] of ways_) { const b = radio(() => { hooks.save(key, value); then(); }, el('span', '', name)); b.setAttribute('aria-checked', String(on)); box.append(b); }
    return box;
  }

  /** What the first screen offers: the next step. A mission that was picked and did not work out yet stays, until the game is opened again. */
  let fresh = true;
  function suggest() {
    const r = at(entry());
    if (fresh || r.done || r.locked) {
      const e = nextOf(hooks.saved, plane);
      chosen = e; chapter = e.chapter === undefined ? null : e;
      if (!chapter) { for (const [k, v] of Object.entries(e.set ?? {})) hooks.save(k, v); mission = e.mission; hooks.save('mission', mission); }
    }
    fresh = false;
  }

  function refresh() { draw(); hooks.moved(); }
  function pickMission(m: Mission) { const before = jet(); mission = m; wrong = ''; hooks.save('mission', m); if (jet() !== before) void fetchPick(); else refresh(); }
  function pickPlane(id: PlaneId) { if (bound() && bound() !== id) { chapter = null; mission = 'free'; hooks.save('mission', 'free'); } plane = id; hooks.save('plane', id); void fetchPick(); }

  /** Work that has to be fetched: the button says so, and says when it failed. */
  async function wait(work: Promise<boolean>) {
    busy = true; wrong = '';
    const late = setTimeout(refresh, 120); // no flicker when it is already here
    const ok = await work.catch((e) => { console.error(e); return false; });
    clearTimeout(late);
    busy = false; if (!ok && outdated.yes) hooks.renewed(); if (!ok) wrong = "Couldn't load. Check your connection. [Yuklab bo'lmadi. Internetni tekshiring.]";
    refresh();
    return ok;
  }
  let turn = 0;
  /** Pressed too early, and whether the flight itself is being made ready */
  let eager = false, flying = false;
  /** Another jet is picked: it comes, and the flight too if the button was pressed meanwhile. */
  async function fetchPick() { eager = false; if (await bring() && eager && !root.hidden) { eager = false; void fly(); } }
  async function bring() {
    const mine = ++turn, work = hooks.choose(jet());
    refresh();
    busy = true;
    const late = setTimeout(refresh, 120), ok = await work.catch((e) => { console.error(e); return false; });
    clearTimeout(late);
    // Another jet was picked meanwhile: its own wait shows the state.
    if (mine !== turn) return false;
    return wait(Promise.resolve(ok));
  }

  /** Which way lifts the nose: asked once, on the card before the first flight. Later it is among the settings. */
  let asked = false;
  const hands = (): Hands => (hooks.saved('stick') === 'up' ? 'up' : 'down');
  const stick = () => either("To raise the nose, the stick goes [Burunni ko'tarish uchun dastakni]", 'stick', [['Down, like a pilot [Pastga tortaman]', 'down', hands() === 'down'], ['Up [Tepaga suraman]', 'up', hands() === 'up']], explain);
  /** How this mode is flown: what to do, and with which hands */
  function explain() {
    asked ||= !hooks.saved('stick');
    const c = card(), desk = hooks.desk(), dead = mission === 'landing' && !shown() && trial() === 'glide';
    put($('brief-title'), dead ? "Land on the runway with no engine. [Dvigatelsiz yo'lakka qo'ning.]" : c.goal);
    const cold = parked();
    const tasks = cold ? ['Start the engine [Dvigatelni yoqing]', "Taxi slowly along the green lights to the runway [Yashil chiroqlar bo'ylab, sekin yurib, yo'lakka chiqing]", ...c.tasks] : dead ? ['Hold about 240 kt: that glides the farthest [Tezlikni 240 kt atrofida ushlang: shunda eng uzoqqa sirpanasiz]', "Put the gear down a mile from the runway [Yo'lakka 1,5 km qolganda shassini oching]", "Close to the ground, gently raise the nose [Yerga yaqin burunni ohista ko'taring]"] : c.tasks;
    $('brief-body').replaceChildren(el('ol', '', ...tasks.map((t) => el('li', '', el('span', '', t)))), el('h3', '', desk ? 'Main keys [Asosiy tugmalar]' : 'Controls [Boshqaruv]'), ways([...(cold && desk ? [[['Enter'], 'start the engine [dvigatelni yoqish]'], [['B'], 'brakes [tormoz]']] as Way[] : []), ...(desk ? c.keys : c.touch)], desk, hands()), ...(asked ? [el('h3', '', "To raise the nose, the stick goes [Burunni ko'tarish uchun dastakni]"), stick()] : []));
    brief.hidden = false; brief.querySelector('.scroll')!.scrollTop = 0;
    if (desk) go.focus({ preventScroll: true });
    hooks.moved();
  }
  function shut() { if (brief.hidden) return; brief.hidden = true; if (hooks.desk()) next.focus({ preventScroll: true }); hooks.moved(); }

  async function fly() {
    // Pressed while the jet is still on its way: the flight begins as soon as it is here.
    if (busy) { eager = !flying; return; }
    if (brief.hidden && unread()) { explain(); return; }
    const m = mission;
    flying = true;
    const ready = await bring() && await wait(hooks.prepare(m));
    flying = false;
    if (!ready || root.hidden || m !== mission) return;
    if (!(m === 'landing' && shown())) hooks.save(`seen-${m}`, '1');
    if (m !== 'learn') hooks.save(`seen-${entry().id}`, '1');
    (document.activeElement as HTMLElement | null)?.blur();
    if (!brief.hidden && !hooks.saved('stick')) hooks.save('stick', 'down');
    brief.hidden = true; asked = false; pick.hidden = yard.hidden = skies.hidden = true; root.classList.remove('yard');
    hooks.start(m);
  }

  next.addEventListener('click', lead);
  go.addEventListener('click', () => void fly());
  $('brief-close').addEventListener('click', shut);

  // Keyboard: left and right through the jets, up and down through the buttons, Enter flies.
  /** Up and down through the buttons of a panel */
  const walk = (box: HTMLElement, way: number) => {
    const all = [...box.querySelectorAll<HTMLButtonElement>('button')].filter((b) => !b.disabled && b.offsetParent);
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    all[at < 0 ? 0 : (at + way + all.length) % all.length]?.focus();
  };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const way = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key], stop = () => { e.preventDefault(); e.stopPropagation(); };
    const settings = $('settings'), dialog = $('dialog');
    if (!settings.hidden) {
      if (e.key === 'Escape') { stop(); close(); } else if (way) { stop(); walk(settings, way); }
      return;
    }
    if (!dialog.hidden) { if (way) { stop(); walk($('actions'), way); } return; }
    if (root.hidden) return;
    if (!brief.hidden) { if (e.key === 'Escape') { stop(); shut(); } else if (way) { stop(); walk(brief, way); } return; }
    if (!skies.hidden) { if (e.key === 'Escape') { stop(); shutSky(); } else if (way) { stop(); walk(skies, way); } return; }
    if (!pick.hidden) {
      if (e.key === 'Escape') { stop(); back(); } else if (way && !(e.target instanceof HTMLInputElement && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'))) { stop(); walk(pick, way); }
      else if (e.target instanceof HTMLInputElement) e.stopPropagation();
      return;
    }
    if (e.key === 'Escape' && !yard.hidden) { stop(); shutYard(); return; }
    if (way) {
      stop();
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') step(way); else walk(yard.hidden ? $('home') : yard, way);
    } else if (e.key === 'Enter' && !e.repeat) {
      const on = document.activeElement;
      if (on instanceof HTMLButtonElement && on.offsetParent) return; // the button's own press
      stop(); (yard.hidden ? next : $('yard-done')).click();
    }
  }, true);

  // Settings, one place for both the menu and the pause
  let from: HTMLElement | null = null;
  function open() { from = document.activeElement as HTMLElement; told(); $('settings').hidden = false; $('settings-close').focus({ preventScroll: true }); }
  const told = () => { $('help').replaceChildren(help(hooks.desk(), hands())); $('hands').setAttribute('aria-checked', String(hands() === 'up')); };
  $('hands').addEventListener('click', () => { hooks.save('stick', hands() === 'up' ? 'down' : 'up'); told(); });
  function close() { $('settings').hidden = true; from?.focus({ preventScroll: true }); }
  for (const b of document.querySelectorAll('.open-settings')) b.addEventListener('click', open);
  $('settings-close').addEventListener('click', close);

  return {
    /** Where the jet has to stand on the screen, in pixels: beside the card or above it while it is open */
    space() {
      const s = $('space'), x = s.offsetLeft, y = s.offsetTop, w = s.offsetWidth, h = s.offsetHeight;
      if (brief.hidden) return { x, y, w, h };
      const left = brief.offsetLeft + brief.offsetWidth;
      return left < root.offsetWidth - 200 ? { x: left, y: root.offsetHeight * 0.2, w: root.offsetWidth - left, h: root.offsetHeight * 0.6 } : { x: 0, y: 50, w: root.offsetWidth, h: Math.max(120, brief.offsetTop - 60) };
    },
    open() {
      suggest();
      root.hidden = false; brief.hidden = pick.hidden = yard.hidden = skies.hidden = true; root.classList.remove('yard'); wrong = ''; draw(); void fetchPick();
      // The other jets come quietly once the first picture stands.
      setTimeout(() => { hooks.fetchJets(); void menuPictures(); }, 1500);
    },
    refresh: draw,
    /** The name of the next step after a flight that went well; none when everything is behind the player */
    ahead() { const e = nextOf(hooks.saved, plane); return e.mission === 'free' ? '' : e.name; },
    /** From the page of a result straight on to the next step; the first screen stands behind it. */
    proceed() { fresh = true; suggest(); draw(); lead(); },
    /** A flight begins, from here or from a chapter of the story: no page of the menu may stay over it. */
    close() { brief.hidden = pick.hidden = yard.hidden = skies.hidden = true; root.classList.remove('yard'); },
    /** The task of the day: its mode and jet are chosen, and the card says how it is flown. */
    take(m: Mission, id: PlaneId) { chapter = null; mission = m; plane = id; wrong = ''; hooks.save('mission', m); hooks.save('plane', id); void fetchPick(); pick.hidden = true; explain(); },
  };
}
