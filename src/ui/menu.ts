import { fileUrl, outdated } from '../files';
import { both, en, put } from '../words';
import { worded, type Hands } from './hands';
import { PLANES, type Plane, type PlaneId } from '../planes';
import type { Mission } from './coach';
import { TRIALS, isTrial, type Trial } from '../sim/trial';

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
    id: 'takeoff', name: 'Takeoff [Uchish]', about: "Start the engine, taxi to the runway yourself and take off. [Dvigatelni yoqib, yo'lakkacha o'zingiz borasiz va havoga ko'tarilasiz.]", level: 1, time: 'No limit [Cheklanmagan]',
    goal: "Take off from the runway. [Yo'lakdan havoga ko'tariling.]",
    tasks: ['Push the throttle all the way up [Tortqini oxirigacha oshiring]', "When the hint shows, gently raise the nose [Yozuv chiqqanda burunni ohista ko'taring]", "Bring the gear up [Shassini, ya'ni g'ildiraklarni yig'ing]"],
    keys: [POWER, NOSE, TURN, [['G'], "gear up [shassini yig'ish]"]], touch: [POWER_T, STICK_T, [['key'], "Gear button: brings the wheels up [Shassi tugmasi: g'ildiraklarni yig'adi]"]],
  },
  {
    id: 'landing', name: "Landing [Qo'nish]", about: "You're in the air, 7 km from the runway. The softer and more precise the landing, the higher your score. [Yo'lakkacha 7 km qolgan, havodasiz. Qancha yumshoq va aniq qo'nsangiz, shuncha ko'p ball.]", level: 2, time: 'About 2 minutes [2 daqiqa atrofida]',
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
    tasks: ['Stay low, through the green gates [Yashil ramkalar ichidan, past uching]', 'Drop the bomb when DROP shows [TASHLA yozuvi chiqqanda bombani tashlang]', "Pull up hard, and drop flares if a missile comes [Burunni keskin ko'taring, raketa kelsa, tuzoq tashlang]"],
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
    id: 'escort', name: 'Silent airliner [Sirli samolyot]', about: "An airliner isn't answering the radio. Find it, fly up next to it and lead it to the airfield. No shooting. [Bir yo'lovchi samolyoti radioga javob bermayapti. Uni topib, yoniga borasiz va aerodromga boshlab kelasiz. Otishma yo'q.]", level: 2, time: 'About 3 minutes [3 daqiqa atrofida]',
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
    tasks: ['Get below 120 m and you start to score [120 metrdan pastga tushing: ball yozila boshlaydi]', "Stay low and the score counts double, then triple [Pastda qolsangiz, ball ikki va uch barobar o'sadi]", "Raise the nose early before a hill [Tepalik oldida burunni erta ko'taring]"],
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
const SAID: Record<PlaneId, string> = {
  f16: "Light, and the most agile. It lands faster and needs your attention. [Yengil va eng chaqqoni. Qo'nishda tezroq keladi, e'tibor so'raydi.]",
  f35: "The new generation. Its instruments are on one big screen and inside the helmet. [Yangi avlod. Ko'rsatkichlar katta ekranda va shlemning oynasida.]",
  f18: "Twin engines, heavy. The slowest and calmest to land. [Ikki dvigatelli, og'ir. Eng sekin va bosiq qo'nadi.]",
  f22: "The most powerful. Its nozzles turn to lift the nose with ease. [Eng kuchlisi. Soplosi burilib, burunni oson ko'taradi.]",
};
/** Modes that are flown in one jet only, and why */
const ONLY: Partial<Record<Mission, [PlaneId, string]>> = {
  strike: ['f18', 'This mission is flown in the F/A-18E only: it carries the bombs. [Bu missiya faqat F/A-18E bilan uchiladi: bombalar shunga osilgan.]'],
  duel: ['f35', 'The dogfight is flown in the F-35A: its helmet shows the targets. [Havo jangi F-35A bilan uchiladi: nishon belgilari uning shlemida.]'],
  race: ['f35', 'The race is flown in the F-35A, so that all times compare. [Poyga F-35A bilan uchiladi: hamma natija bir xil samolyotda solishtiriladi.]'],
  low: ['f35', 'Low flying is done in the F-35A, so that all scores compare. [Past parvoz F-35A bilan uchiladi: natijalar bir xil samolyotda solishtiriladi.]'],
  escort: ['f35', 'This mission is flown in the F-35A. [Bu vazifa F-35A bilan uchiladi.]'],
  refuel: ['f35', "This mission is flown in the F-35A: its fuel port is on its back. [Bu vazifa F-35A bilan uchiladi: yoqilg'i og'zi uning orqasida.]"],
};
/** Modes whose weather can be chosen */
const SKIES: Mission[] = ['takeoff', 'landing', 'free', 'range'];
const SKY: [string, string][] = [['Day [Kunduz]', ''], ['Dawn [Tong]', 'dawn'], ['Night [Tun]', 'night'], ["Rain [Yomg'ir]", 'rain'], ['Fog [Tuman]', 'fog']];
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
  /** The best result so far in words, or nothing */
  best(m: Mission, jet: PlaneId): string;
  /** Puts this jet on the runway. False if it could not be fetched. */
  choose(id: PlaneId): Promise<boolean>;
  /** Fetches the other jets quietly, so that they appear at once */
  fetchJets(): void;
  /** Whatever a flight needs that is not here yet */
  prepare(m: Mission): Promise<boolean>;
  /** The story: its card, and its page */
  tale: { card(): { label: string; picture: string }; open(): void };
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

/** One screen: the jet and the mode are chosen side by side, and one button leads on. The first time a mode is flown, a card says how. */
export function createMenu(hooks: Hooks) {
  const root = $('menu'), jets = $('jets'), modes = $('modes'), about = $('about'), next = $<HTMLButtonElement>('next'), brief = $('brief'), go = $<HTMLButtonElement>('brief-go');
  const known = (m: string | null): m is Mission => MISSIONS.some((c) => c.id === m), jetName = (p: string | null): p is PlaneId => !!p && p in PLANES;
  let busy = false, wrong = '';
  let mission: Mission = 'learn', plane: PlaneId = 'f16';
  { const m = hooks.saved('mission'), p = hooks.saved('plane'); if (known(m)) mission = m; if (jetName(p)) plane = p; }
  const card = () => MISSIONS.find((c) => c.id === mission)!;
  /** The mission is flown in one jet only; the player's own choice comes back afterwards. */
  const jet = (): PlaneId => (ONLY[mission]?.[0] ?? plane);

  function radio(pick: () => void, ...inside: (Node | string)[]) {
    const b = el('button', '', ...inside) as HTMLButtonElement;
    b.type = 'button'; b.setAttribute('role', 'radio');
    b.addEventListener('click', pick);
    return b;
  }
  // Made once, so that the pictures and the place of the row stay when something else is chosen
  const jetButtons = (Object.keys(PLANES) as PlaneId[]).map((id) => ({ id, b: radio(() => pickPlane(id), document.createTextNode(PLANES[id].name)) }));
  const modeButtons = MISSIONS.map(({ id, name }) => {
    const b = radio(() => pickMission(id), el('small'), el('b', '', name));
    b.style.backgroundImage = `url(${fileUrl(`mode-${id}.webp`)})`;
    return { id, b };
  });
  jets.replaceChildren(...jetButtons.map((x) => x.b)); 
  // The story comes first. It is no mode to choose: its card opens the next chapter at once.
  const tale = el('button', 'tale', el('small'), el('b', '', 'Story [Hikoya]')) as HTMLButtonElement; tale.type = 'button'; tale.addEventListener('click', () => hooks.tale.open());
  modes.replaceChildren(tale, ...modeButtons.map((x) => x.b));

  function draw() {
    const { label, picture } = hooks.tale.card(); put(tale.firstElementChild!, label); tale.style.backgroundImage = `url(${fileUrl(picture)})`;
    const c = card(), p = PLANES[jet()], only = ONLY[mission];
    for (const { id, b } of jetButtons) { const on = id === jet(); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; b.disabled = !!only && !on; }
    for (const { id, b } of modeButtons) { const on = id === mission; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; put(b.firstElementChild!, hooks.best(id, plane)); }
    $('jet-name').textContent = p.name;
    put($('jet-said'), only ? only[1] : SAID[jet()]);
    $('figures').replaceChildren(...figures(p).filter((_, i) => i !== 1 && i !== 4).map(([n, v]) => el('div', '', el('dt', '', n), el('dd', '', v))));
    const words = el('p', wrong ? 'wrong' : '', wrong || c.about);
    if (wrong) words.setAttribute('role', 'alert');
    about.replaceChildren(words, el('dl', '', level(c.level), line('Time [Vaqti]', c.time)), ...(mission === 'learn' ? [part()] : mission === 'takeoff' ? [from_()] : mission === 'landing' ? [by()] : []), ...(SKIES.includes(mission) ? [sky()] : []));
    for (const b of [next, go]) { b.setAttribute('aria-busy', String(busy)); put(b.firstElementChild!, busy ? 'Loading [Yuklanmoqda]' : wrong ? 'Try again [Qayta urinish]' : 'Fly [Boshlash]'); }
  }

  /** Take-off: from the parking place with a cold engine, or straight from the runway */
  const parked = () => hooks.saved('begin') !== 'runway';
  const from_ = () => either('Where to start [Qayerdan boshlash]', 'begin', [["From parking [To'xtash joyidan]", 'parking', parked()], ["From the runway [Yo'lakdan]", 'runway', !parked()]]);
  /** The lesson: which of its parts. After a part the next one is already chosen. */
  const part = () => either('Which part [Qaysi qism]', 'lesson-part', ['Stick [Dastak]', 'Symbols [Belgilar]', 'Screens [Ekranlar]', 'Buttons [Tugmalar]', "Landing [Qo'nish]"].map((name, i) => [name, String(i), (Number(hooks.saved('lesson-part')) || 0) === i]));
  /** Landing: with one's own hands, or looked at once while the instructor explains it */
  const shown = () => hooks.saved('landing-by') === 'teacher';
  const trial = (): Trial => { const t = hooks.saved('trial'); return isTrial(t) ? t : ''; };
  /** One row: alone, one of the trials, or the instructor */
  const by = () => {
    const box = either("How to land [Qanday qo'nish]", 'landing-how', [...TRIALS.map(([name, id]): [string, string, boolean] => [name, id, !shown() && trial() === id]), ['Instructor [Ustoz]', 'teacher', shown()]], () => {
      const how = hooks.saved('landing-how') ?? '', t = how === 'teacher'; hooks.save('landing-by', t ? 'teacher' : ''); if (!t) hooks.save('trial', how); refresh();
    });
    return box;
  };
  const sky = () => either('Weather [Havo]', 'weather', SKY.filter(([, id]) => mission !== 'range' || (id !== 'night' && id !== 'fog')).map(([name, id]) => [name, id, hooks.weather(mission) === (id || 'clear')]));
  function either(label: string, key: string, ways: [string, string, boolean][], then = refresh) {
    const box = el('div'); box.className = 'from'; box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', en(label));
    for (const [name, value, on] of ways) {
      const b = radio(() => { hooks.save(key, value); then(); }, ...both(name));
      b.setAttribute('aria-checked', String(on)); box.append(b);
    }
    return box;
  }

  function level(n: number) {
    const marks = el('span', 'level'); marks.setAttribute('aria-hidden', 'true');
    for (let i = 1; i <= 3; i++) marks.append(el('i', i <= n ? 'on' : ''));
    const row = line('Difficulty [Qiyinligi]', LEVELS[n - 1]);
    row.lastElementChild!.prepend(marks);
    return row;
  }

  function refresh() { draw(); hooks.moved(); }
  const show = (smooth = true) => modeButtons.find((x) => x.id === mission)!.b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: smooth ? 'smooth' : 'instant' });
  function pickMission(m: Mission) { const before = jet(); mission = m; wrong = ''; hooks.save('mission', m); if (jet() !== before) void fetchPick(); else refresh(); show(); }
  function pickPlane(id: PlaneId) { plane = id; hooks.save('plane', id); void fetchPick(); }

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
    const cold = mission === 'takeoff' && parked();
    const tasks = cold ? ['Start the engine [Dvigatelni yoqing]', "Taxi slowly along the green lights to the runway [Yashil chiroqlar bo'ylab, sekin yurib, yo'lakka chiqing]", ...c.tasks] : dead ? ['Hold about 240 kt: that glides the farthest [Tezlikni 240 kt atrofida ushlang: shunda eng uzoqqa sirpanasiz]', "Put the gear down 1.5 km from the runway [Yo'lakka 1,5 km qolganda shassini oching]", "Close to the ground, gently raise the nose [Yerga yaqin burunni ohista ko'taring]"] : c.tasks;
    $('brief-body').replaceChildren(el('ol', '', ...tasks.map((t) => el('li', '', el('span', '', t)))), el('h3', '', desk ? 'Main keys [Asosiy tugmalar]' : 'Controls [Boshqaruv]'), ways([...(cold && desk ? [[['Enter'], 'start the engine [dvigatelni yoqish]'], [['B'], 'brakes [tormoz]']] as Way[] : []), ...(desk ? c.keys : c.touch)], desk, hands()), ...(asked ? [el('h3', '', "To raise the nose, the stick goes [Burunni ko'tarish uchun dastakni]"), stick()] : []));
    brief.hidden = false; brief.querySelector('.scroll')!.scrollTop = 0;
    if (desk) go.focus({ preventScroll: true });
    hooks.moved();
  }
  function shut() { if (brief.hidden) return; brief.hidden = true; if (hooks.desk()) next.focus({ preventScroll: true }); hooks.moved(); }

  async function fly() {
    // Pressed while the jet is still on its way: the flight begins as soon as it is here.
    if (busy) { eager = !flying; return; }
    // The lesson itself says how: a newcomer is in the air after one press.
    if (brief.hidden && mission !== 'learn' && !(mission === 'landing' && shown()) && (!hooks.saved('stick') || !hooks.saved(`seen-${mission}`))) { explain(); return; }
    const m = mission;
    flying = true;
    const ready = await bring() && await wait(hooks.prepare(m));
    flying = false;
    if (!ready || root.hidden || m !== mission) return;
    if (!(m === 'landing' && shown())) hooks.save(`seen-${m}`, '1');
    (document.activeElement as HTMLElement | null)?.blur();
    if (!brief.hidden && !hooks.saved('stick')) hooks.save('stick', 'down');
    brief.hidden = true; asked = false;
    hooks.start(m);
  }

  next.addEventListener('click', () => void fly());
  go.addEventListener('click', () => void fly());
  $('guide').addEventListener('click', explain);
  $('brief-close').addEventListener('click', shut);

  // Keyboard: left and right through the modes, up and down through the jets, Enter flies.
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
    if (way) {
      stop();
      const row = e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? modeButtons : jetButtons, all = row.map((x) => x.b).filter((b) => !b.disabled);
      const b = all[(all.findIndex((x) => x.getAttribute('aria-checked') === 'true') + way + all.length) % all.length];
      b.focus({ preventScroll: true }); if (all.length > 1) b.click();
    } else if (e.key === 'Enter' && !e.repeat) {
      const on = document.activeElement;
      if (on instanceof HTMLButtonElement && on.offsetParent && !jets.contains(on) && !modes.contains(on)) return; // the button's own press
      stop(); next.click();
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
    /** Before the flight the camera comes nearer. */
    get near() { return !brief.hidden; },
    open() {
      root.hidden = false; brief.hidden = true; wrong = ''; draw(); if (hooks.saved('mission')) show(false); else modes.scrollLeft = 0; void fetchPick();
      // The other jets come quietly once the first picture stands.
      setTimeout(hooks.fetchJets, 1500);
    },
    refresh: draw,
    /** The task of the day: its mode and jet are chosen, and the card says how it is flown. */
    take(m: Mission, id: PlaneId) { mission = m; plane = id; wrong = ''; hooks.save('mission', m); hooks.save('plane', id); void fetchPick(); show(); explain(); },
  };
}
