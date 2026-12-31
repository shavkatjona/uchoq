import { fileUrl, outdated } from '../files';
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

const LEVELS = ['Oson', "O'rta", 'Qiyin'];
const NOSE: Way = [['S', 'W'], 'burun tepaga, pastga'], TURN: Way = [['A', 'D'], "chapga, o'ngga burilish"], POWER: Way = [['Shift', 'Q'], 'tezroq, sekinroq'], PEDAL: Way = [['Z', 'X'], "burunni chapga, o'ngga siljitish"];
const STICK_T: Way = [['stick'], "O'ngdagi dastak: pastga tortsangiz, burun ko'tariladi"], POWER_T: Way = [['lever'], 'Chapdagi tortqi: tepaga sursangiz, tezlashadi'];

export const MISSIONS: Card[] = [
  {
    id: 'learn', name: "O'rganish", about: "Birinchi parvozingiz: samolyot havoda, uni burish va tezlatishni bir daqiqada o'rganasiz. Belgilar va ekranlar keyingi qismlarda.", level: 1, time: 'Har qismi 1-2 daqiqa',
    goal: "Belgilar va tugmalarni o'rganing.",
    tasks: ["Yoritilgan belgining izohini o'qing", "Vazifa chiqsa, o'zingiz bajarib ko'ring", "Bilganingizni o'tkazib yuboring"],
    keys: [NOSE, TURN, POWER, [['Enter'], 'keyingi izoh']], touch: [STICK_T, POWER_T],
  },
  {
    id: 'takeoff', name: 'Uchish', about: "Dvigatelni yoqib, yo'lakkacha o'zingiz borasiz va havoga ko'tarilasiz.", level: 1, time: 'Cheklanmagan',
    goal: "Yo'lakdan havoga ko'tariling.",
    tasks: ["Tortqini oxirigacha oshiring", "Yozuv chiqqanda burunni ohista ko'taring", "Shassini, ya'ni g'ildiraklarni yig'ing"],
    keys: [POWER, NOSE, TURN, [['G'], "shassini yig'ish"]], touch: [POWER_T, STICK_T, [['key'], "Shassi tugmasi: g'ildiraklarni yig'adi"]],
  },
  {
    id: 'landing', name: "Qo'nish", about: "Yo'lakkacha 7 km qolgan, havodasiz. Qancha yumshoq va aniq qo'nsangiz, shuncha ko'p ball.", level: 2, time: '2 daqiqa atrofida',
    goal: "Yo'lakka yumshoq va aniq qo'ning.",
    tasks: ["Yo'lakka to'g'rilanib, asta pasaying", "Yerga yaqin burunni biroz ko'taring", "Yo'lakda tormoz bosib, to'xtang"],
    keys: [NOSE, TURN, POWER, [['B'], 'tormoz']], touch: [STICK_T, POWER_T, [['key'], "Tormoz tugmasi: yo'lakda to'xtatadi"]],
  },
  {
    id: 'range', name: 'Nishon mashqi', about: "Osmondagi sharlarni to'p va raketa bilan yorasiz. Nechtasiga ulgurasiz?", level: 2, time: '90 soniya',
    goal: "90 soniyada iloji boricha ko'p shar yoring.",
    tasks: ["Halqani sharga to'g'rilang", "Yaqin borib, to'pdan oting", "Uzoqdagisiga raketa: u sharni o'zi topadi"],
    keys: [NOSE, TURN, [['Probel'], "to'pdan otish"], [['R'], 'raketa']], touch: [STICK_T, [['fire'], "Otish tugmasi: bosib tursangiz, to'p otadi"], [['rocket'], "Raketa tugmasi: raketa sharni o'zi topadi"]],
  },
  {
    id: 'strike', name: "Tog' missiyasi", about: "Tor darada radardan pastda uchasiz, nishonga bomba tashlab, raketalardan qochib chiqasiz.", level: 3, time: '2 daqiqa atrofida',
    goal: "Bombani nishonga tashlab, omon chiqing.",
    tasks: ["Yashil ramkalar ichidan, past uching", "TASHLA yozuvi chiqqanda bombani tashlang", "Burunni keskin ko'taring, raketa kelsa, tuzoq tashlang"],
    keys: [NOSE, TURN, [['R'], 'bombani tashlash'], [['Probel'], "issiq tuzoq: raketani chalg'itadi"]], touch: [STICK_T, [['rocket'], 'Tashlash tugmasi: bomba'], [['fire'], "Tuzoq tugmasi: raketani chalg'itadi"]],
  },
  {
    id: 'duel', name: 'Havo jangi', about: "Yo'lovchi samolyoti yordam so'rayapti. Sherigingiz Burgut bilan uni himoya qiling. Oxirida raqiblarning eng zo'ri Quzg'un keladi.", level: 3, time: '4 daqiqa atrofida',
    goal: "To'rtta raqib samolyotni urib tushiring.",
    tasks: ["Raqibni ramkada ushlab turing: romb chiqsa, raketa oting", "Yaqinda doirachani uning ustiga keltirib, to'pdan oting", "Sizga raketa kelsa, tuzoq tashlab, keskin buriling"],
    keys: [NOSE, TURN, [['R'], 'raketa'], [['Probel'], "to'p"], [['T'], "issiq tuzoq: raketani chalg'itadi"]], touch: [STICK_T, [['rocket'], 'Raketa tugmasi: romb chiqqanda bosing'], [['fire'], "Otish tugmasi: yaqindan to'p"], [['key'], "Tuzoq tugmasi: raketani chalg'itadi"]],
  },
  {
    id: 'race', name: 'Dara poygasi', about: "Qorli dara ichida halqalardan o'tib, vaqt bilan bellashasiz. Keyingi safar o'zingizning eng tez parvozingiz bilan yonma-yon uchasiz.", level: 3, time: '1 daqiqa atrofida',
    goal: "Halqalardan o'tib, marraga iloji boricha tez yeting.",
    tasks: ["To'q sariq halqa ichidan uching", "O'tkazib yuborilgan har halqa vaqtga 3 soniya qo'shadi", "Ko'priklar tagidan o'ting, qoyaga yaqinlashmang"],
    keys: [NOSE, TURN, POWER], touch: [STICK_T, POWER_T],
  },
  {
    id: 'escort', name: 'Sirli samolyot', about: "Bir yo'lovchi samolyoti radioga javob bermayapti. Uni topib, yoniga borasiz va aerodromga boshlab kelasiz. Otishma yo'q.", level: 2, time: '3 daqiqa atrofida',
    goal: "Jim qolgan samolyotni topib, orqangizdan ergashtiring.",
    tasks: ["Belgi bo'yicha uni toping", "Chap qanoti yonida 20 soniya turing", "Qanotingizni uch marta silkiting va yonida uching"],
    keys: [NOSE, TURN, POWER], touch: [STICK_T, POWER_T],
  },
  {
    id: 'refuel', name: "Havoda yoqilg'i", about: "Yoqilg'i tugayapti. Uchib ketayotgan tanker ostiga kirib, havoda bakni to'ldirasiz.", level: 3, time: '2 daqiqa atrofida',
    goal: "Tankerga ulanib, bakni to'ldiring.",
    tasks: ["Tankerga orqadan va pastdan yaqinlashing", "Oynadagi yo'l-yo'riqqa qarab, ohista to'g'rilang", "Ulangach, bak to'lguncha tinch turing"],
    keys: [NOSE, TURN, POWER], touch: [STICK_T, POWER_T],
  },
  {
    id: 'low', name: 'Past parvoz', about: "Tepaliklar ustida yerga tegay deb uchasiz. Qancha past va tez bo'lsangiz, ball shuncha tez yig'iladi.", level: 2, time: '90 soniya',
    goal: "Iloji boricha past va tez uchib, ball yig'ing.",
    tasks: ["120 metrdan pastga tushing: ball yozila boshlaydi", "Pastda qolsangiz, ball ikki va uch barobar o'sadi", "Tepalik oldida burunni erta ko'taring"],
    keys: [NOSE, TURN, POWER], touch: [STICK_T, POWER_T],
  },
  {
    id: 'free', name: 'Erkin parvoz', about: "Tog'lar orasida, havoda boshlaysiz. Baho ham, shoshilish ham yo'q.", level: 1, time: 'Cheklanmagan',
    goal: "Istagan tomoningizga uching.",
    tasks: ["Vodiy va tog'larni aylanib chiqing", "Tezlikni oshirib, past uchib ko'ring", "Xohlasangiz, aerodromga qaytib qo'ning"],
    keys: [NOSE, TURN, POWER, [['C'], "tashqaridan ko'rish"]], touch: [STICK_T, POWER_T, [['glance'], 'Osmonga barmoq qo\'yib suring: atrofga qaraysiz']],
  },
];

/** Top speed level and low (1000 m) with the burner lit, as the flight model really reaches it; checked in tests/menu.test.ts */
export const TOP_SPEED: Record<PlaneId, number> = { f16: 1480, f35: 1225, f18: 1380, f22: 1515 };
const SAID: Record<PlaneId, string> = {
  f16: "Yengil va eng chaqqoni. Qo'nishda tezroq keladi, e'tibor so'raydi.",
  f35: "Yangi avlod. Ko'rsatkichlar katta ekranda va shlemning oynasida.",
  f18: "Ikki dvigatelli, og'ir. Eng sekin va bosiq qo'nadi.",
  f22: "Eng kuchlisi. Soplosi burilib, burunni oson ko'taradi.",
};
/** Modes that are flown in one jet only, and why */
const ONLY: Partial<Record<Mission, [PlaneId, string]>> = {
  strike: ['f18', 'Bu missiya faqat F/A-18E bilan uchiladi: bombalar shunga osilgan.'],
  duel: ['f35', 'Havo jangi F-35A bilan uchiladi: nishon belgilari uning shlemida.'],
  race: ['f35', 'Poyga F-35A bilan uchiladi: hamma natija bir xil samolyotda solishtiriladi.'],
  low: ['f35', 'Past parvoz F-35A bilan uchiladi: natijalar bir xil samolyotda solishtiriladi.'],
  escort: ['f35', 'Bu vazifa F-35A bilan uchiladi.'],
  refuel: ['f35', 'Bu vazifa F-35A bilan uchiladi: yoqilg\'i og\'zi uning orqasida.'],
};
/** Modes whose weather can be chosen */
const SKIES: Mission[] = ['takeoff', 'landing', 'free', 'range'];
const SKY: [string, string][] = [['Kunduz', ''], ['Tong', 'dawn'], ['Tun', 'night'], ["Yomg'ir", 'rain'], ['Tuman', 'fog']];
/** The missions as they stand in their list */
export const GROUPS: [string, Mission[]][] = [
  ['Mashq', ['learn', 'takeoff', 'landing', 'free']],
  ['Topshiriq', ['strike', 'duel', 'escort', 'refuel']],
  ['Rekord uchun', ['race', 'low', 'range']],
];
const comma = (x: number) => x.toFixed(1).replace('.', ',');

/** Name, the figure as people say it, and the share of its bar, which starts from nothing */
export function figures({ id, flight, approach, gun }: Plane): [string, string, number][] {
  const roll = Math.round((flight.roll[0] + flight.roll[1]) * 180 / Math.PI / 5) * 5, tons = (flight.dryMass + flight.startFuel) / 1000;
  const touch = Math.round((approach[0] + approach[1]) / 2 * 1.852 / 5) * 5;
  return [
    ['Tezlik', `${TOP_SPEED[id]} km/soat`, TOP_SPEED[id] / 1600],
    ["Yonga ag'darilish", `soniyasiga ${roll}°`, roll / 260],
    ["Og'irlik", `${comma(tons)} tonna`, tons / 27],
    ["Qo'nish tezligi", `${touch} km/soat`, touch / 330],
    ["To'pdagi o'q", `${gun.rounds} ta`, gun.rounds / 560],
  ];
}

const el = (tag: string, cls = '', ...inside: (Node | string)[]) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...inside);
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
  NOSE, TURN, [['Sichqoncha'], 'bosib suring: bu ham dastak'], POWER, [['G', 'F', 'B'], 'shassi, zakrilka, tormoz'], PEDAL,
  [['Enter'], 'dvigatelni yoqish'],
  [['Probel', 'R'], "otish va raketa, tog' missiyasida tuzoq va bomba"], [['T'], 'havo jangida tuzoq'], [['K'], 'bosib tursangiz, jangda dushmanni kuzatadi'], [['C'], "ichkaridan yoki tashqaridan ko'rish"], [['J', 'L'], "boshni chapga, o'ngga va orqaga burish"], [["O'ng tugma"], 'sichqonchada bosib suring: atrofga, orqaga va tepaga qaraysiz'], [['V'], 'kabina ekranlariga qarash'], [['Esc'], 'pauza'],
];
const ALL_TOUCH: Way[] = [
  STICK_T, POWER_T, [['pedal'], "Pedal: burunni chapga, o'ngga siljitadi. Yerda samolyotni buradi"], [['key'], "Shassi: g'ildiraklar. Zakrilka: sekin uchishga yordam. Tormoz"], [['fire'], "Otish, missiyada tuzoq"], [['rocket'], "Raketa, missiyada bomba"], [['glance'], "Osmonga barmoq qo'yib suring: atrofga qaraysiz. Tepaga sursangiz, bosh pastga, ekranlarga egiladi"],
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
  tale: { card(): { label: string; title: string; picture: string }; open(): void };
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
  const root = $('menu'), jets = $('jets'), order = $('mission'), fields = $('fields'), pick = $('pick'), list = $('pick-body'), next = $<HTMLButtonElement>('next'), brief = $('brief'), go = $<HTMLButtonElement>('brief-go');
  const known = (m: string | null): m is Mission => MISSIONS.some((c) => c.id === m), jetName = (p: string | null): p is PlaneId => !!p && p in PLANES;
  let busy = false, wrong = '';
  let mission: Mission = 'learn', plane: PlaneId = 'f16';
  { const m = hooks.saved('mission'), p = hooks.saved('plane'); if (known(m)) mission = m; if (jetName(p)) plane = p; }
  const card = () => MISSIONS.find((c) => c.id === mission)!;
  /** The mission is flown in one jet only; the player's own choice comes back afterwards. */
  const jet = (): PlaneId => (ONLY[mission]?.[0] ?? plane);

  function radio(pick: () => void, ...inside: Node[]) {
    const b = el('button', '', ...inside) as HTMLButtonElement;
    b.type = 'button'; b.setAttribute('role', 'radio');
    b.addEventListener('click', pick);
    return b;
  }
  // Made once, so that the pictures and the place of the row stay when something else is chosen
  const jetButtons = (Object.keys(PLANES) as PlaneId[]).map((id) => ({ id, b: radio(() => pickPlane(id), document.createTextNode(PLANES[id].name)) }));
  jets.replaceChildren(...jetButtons.map((x) => x.b));

  function draw() {
    const c = card(), only = ONLY[mission], best = hooks.best(mission, plane);
    for (const { id, b } of jetButtons) { const on = id === jet(); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; b.hidden = !!only && !on; }
    $('jet-said').textContent = only ? only[1] : SAID[jet()];
    $('figures').replaceChildren(...figures(PLANES[jet()]).filter((_, i) => i !== 1 && i !== 4).map(([n, v]) => el('div', '', el('dt', '', n), el('dd', '', v))));
    order.children[1].textContent = c.name;
    order.children[2].textContent = wrong || c.about;
    order.classList.toggle('wrong', !!wrong);
    if (wrong) order.children[2].setAttribute('role', 'alert'); else order.children[2].removeAttribute('role');
    const boxes = choices().map((f) => {
      const now = f.ways.find((w) => w[2]) ?? f.ways[0], b = el('button', 'field', el('small', '', f.label), el('b', '', now[0])) as HTMLButtonElement;
      b.type = 'button'; b.dataset.key = f.key; b.setAttribute('aria-haspopup', 'dialog'); b.addEventListener('click', () => choose(f, b));
      return b;
    });
    const fact = (name: string, value: string) => el('div', 'field', el('small', '', name), el('b', '', value));
    fields.replaceChildren(...boxes, best ? fact(mission === 'learn' ? 'Holati' : 'Rekord', best.replace('Rekord ', '')) : fact('Vaqti', c.time.replace(' atrofida', '').replace('Har qismi ', '')));
    for (const b of [next, go]) { b.setAttribute('aria-busy', String(busy)); b.firstElementChild!.textContent = busy ? 'Yuklanmoqda' : wrong ? 'Qayta urinish' : 'Boshlash'; }
  }

  /** What can be set for a flight: each one is a box of the sheet, and its ways open over it. */
  interface Choice { label: string; key: string; ways: [name: string, value: string, on: boolean][]; then?: () => void }
  const parked = () => hooks.saved('begin') !== 'runway';
  const shown = () => hooks.saved('landing-by') === 'teacher';
  const trial = (): Trial => { const t = hooks.saved('trial'); return isTrial(t) ? t : ''; };
  function choices(): Choice[] {
    const all: Choice[] = [];
    // The lesson: which of its parts. After a part the next one is already chosen.
    if (mission === 'learn') all.push({ label: 'Qism', key: 'lesson-part', ways: ['Dastak', 'Belgilar', 'Ekranlar', 'Tugmalar', "Qo'nish"].map((name, i) => [name, String(i), (Number(hooks.saved('lesson-part')) || 0) === i]) });
    // Take-off: from the parking place with a cold engine, or straight from the runway
    if (mission === 'takeoff') all.push({ label: 'Boshlanishi', key: 'begin', ways: [["To'xtash joyidan", 'parking', parked()], ["Yo'lakdan", 'runway', !parked()]] });
    // Landing: alone, one of the trials, or looked at once while the instructor explains it
    if (mission === 'landing') all.push({
      label: 'Usuli', key: 'landing-how', ways: [...TRIALS.map(([name, id]): [string, string, boolean] => [name, id, !shown() && trial() === id]), ["Ustoz ko'rsatadi", 'teacher', shown()]],
      then: () => { const how = hooks.saved('landing-how') ?? '', t = how === 'teacher'; hooks.save('landing-by', t ? 'teacher' : ''); if (!t) hooks.save('trial', how); refresh(); },
    });
    if (SKIES.includes(mission)) all.push({ label: 'Havo', key: 'weather', ways: SKY.filter(([, id]) => mission !== 'range' || (id !== 'night' && id !== 'fog')).map(([name, id]) => [name, id, hooks.weather(mission) === (id || 'clear')]) });
    return all;
  }

  // One page for all choices: a short list opens over its own box, the list of missions takes the room it needs.
  let opener: HTMLElement | null = null, shutBy: string | null = null;
  function lay(title: string, by: HTMLElement, ...inside: Node[]) {
    $('pick-title').textContent = title; list.replaceChildren(...inside); opener = by;
    pick.hidden = false; list.scrollTop = 0;
    const on = list.querySelector<HTMLElement>('[aria-checked=true]');
    on?.scrollIntoView({ block: 'nearest' });
    if (hooks.desk()) (on ?? list.querySelector('button'))?.focus({ preventScroll: true });
  }
  function drop() {
    if (pick.hidden) return;
    pick.hidden = true;
    const key = opener?.dataset.key, back = key ? fields.querySelector<HTMLElement>(`[data-key=${key}]`) : opener;
    if (hooks.desk()) back?.focus({ preventScroll: true });
  }
  function choose({ label, key, ways, then = refresh }: Choice, by: HTMLElement) {
    if (shutBy === key) return;
    pick.className = 'paper small'; pick.style.setProperty('--at', `${by.getBoundingClientRect().left - root.getBoundingClientRect().left}px`);
    const box = el('div', 'ticks'); box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', label);
    for (const [name, value, on] of ways) { const b = radio(() => { hooks.save(key, value); then(); drop(); }, document.createTextNode(name)); b.setAttribute('aria-checked', String(on)); box.append(b); }
    lay(label, by, box);
  }
  /** Every mission, the story before all others; finished ones carry their record. */
  function missions() {
    if (shutBy === 'mission') return;
    pick.className = 'paper all';
    const picture = (file: string) => { const i = el('i'); i.style.backgroundImage = `url(${fileUrl(file)})`; return i; };
    const { label, picture: scene, title } = hooks.tale.card(), tale = el('button', 'tale', picture(scene), el('div', '', el('b', '', 'Hikoya'), el('small', '', [label, title].filter(Boolean).join('. '))), el('em', '', 'Ochish')) as HTMLButtonElement;
    tale.type = 'button'; tale.addEventListener('click', () => { drop(); hooks.tale.open(); });
    lay('Vazifa', order, tale, ...GROUPS.map(([name, ids]) => {
      const group = el('div', 'group', el('h3', '', name)); group.setAttribute('role', 'radiogroup'); group.setAttribute('aria-label', name);
      group.append(...ids.map((id) => {
        const c = MISSIONS.find((x) => x.id === id)!, best = hooks.best(id, plane).replace('Rekord ', '');
        const b = radio(() => { drop(); pickMission(id); }, picture(`mode-${id}.webp`), el('div', '', el('b', '', c.name), el('small', '', `${LEVELS[c.level - 1]}. ${c.time.replace(' atrofida', '')}`)), ...(best ? [el('em', '', best)] : []));
        b.setAttribute('aria-checked', String(id === mission)); return b;
      }));
      return group;
    }));
  }
  order.dataset.key = 'mission'; order.addEventListener('click', missions);
  $('pick-close').addEventListener('click', drop);
  // A press beside the list closes it. The box it came from does not open it again with the same press.
  document.addEventListener('pointerdown', (e) => {
    shutBy = null;
    if (pick.hidden || pick.contains(e.target as Node)) return;
    shutBy = (e.target as Element).closest<HTMLElement>('.field')?.dataset.key === opener?.dataset.key ? opener?.dataset.key ?? null : null;
    drop();
  }, true);

  /** Two or more words side by side, one of them chosen */
  function either(label: string, key: string, ways: Choice['ways'], then = refresh) {
    const box = el('div', 'from'); box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', label);
    for (const [name, value, on] of ways) { const b = radio(() => { hooks.save(key, value); then(); }, document.createTextNode(name)); b.setAttribute('aria-checked', String(on)); box.append(b); }
    return box;
  }

  function refresh() { draw(); hooks.moved(); }
  function pickMission(m: Mission) { const before = jet(); mission = m; wrong = ''; hooks.save('mission', m); if (jet() !== before) void fetchPick(); else refresh(); }
  function pickPlane(id: PlaneId) { plane = id; hooks.save('plane', id); void fetchPick(); }

  /** Work that has to be fetched: the button says so, and says when it failed. */
  async function wait(work: Promise<boolean>) {
    busy = true; wrong = '';
    const late = setTimeout(refresh, 120); // no flicker when it is already here
    const ok = await work.catch((e) => { console.error(e); return false; });
    clearTimeout(late);
    busy = false; if (!ok && outdated.yes) hooks.renewed(); if (!ok) wrong = "Yuklab bo'lmadi. Internetni tekshiring.";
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
  const stick = () => either("Burunni ko'tarish uchun dastakni", 'stick', [['Pastga tortaman', 'down', hands() === 'down'], ['Tepaga suraman', 'up', hands() === 'up']], explain);
  /** How this mode is flown: what to do, and with which hands */
  function explain() {
    asked ||= !hooks.saved('stick');
    const c = card(), desk = hooks.desk(), dead = mission === 'landing' && !shown() && trial() === 'glide';
    $('brief-title').textContent = dead ? "Dvigatelsiz yo'lakka qo'ning." : c.goal;
    const cold = mission === 'takeoff' && parked();
    const tasks = cold ? ['Dvigatelni yoqing', "Yashil chiroqlar bo'ylab, sekin yurib, yo'lakka chiqing", ...c.tasks] : dead ? ["Tezlikni 240 kt atrofida ushlang: shunda eng uzoqqa sirpanasiz", "Yo'lakka 1,5 km qolganda shassini oching", "Yerga yaqin burunni ohista ko'taring"] : c.tasks;
    $('brief-body').replaceChildren(el('ol', '', ...tasks.map((t) => el('li', '', t))), el('h3', '', desk ? 'Asosiy tugmalar' : 'Boshqaruv'), ways([...(cold && desk ? [[['Enter'], 'dvigatelni yoqish'], [['B'], 'tormoz']] as Way[] : []), ...(desk ? c.keys : c.touch)], desk, hands()), ...(asked ? [el('h3', '', "Burunni ko'tarish uchun dastakni"), stick()] : []));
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
    if (!pick.hidden) { if (e.key === 'Escape') { stop(); drop(); } else if (way) { stop(); walk(pick, way); } return; }
    if (way) {
      stop();
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const all = GROUPS.flatMap((g) => g[1]); pickMission(all[(all.indexOf(mission) + way + all.length) % all.length]); return; }
      const all = jetButtons.map((x) => x.b).filter((b) => !b.hidden);
      const b = all[(all.findIndex((x) => x.getAttribute('aria-checked') === 'true') + way + all.length) % all.length];
      b.focus({ preventScroll: true }); if (all.length > 1) b.click();
    } else if (e.key === 'Enter' && !e.repeat) {
      const on = document.activeElement;
      if (on instanceof HTMLButtonElement && on.offsetParent && !jets.contains(on)) return; // the button's own press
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
      root.hidden = false; brief.hidden = true; wrong = ''; draw(); pick.hidden = true; void fetchPick();
      // The other jets come quietly once the first picture stands.
      setTimeout(() => { hooks.fetchJets(); void menuPictures(); }, 1500);
    },
    refresh: draw,
    /** The task of the day: its mode and jet are chosen, and the card says how it is flown. */
    take(m: Mission, id: PlaneId) { mission = m; plane = id; wrong = ''; hooks.save('mission', m); hooks.save('plane', id); void fetchPick(); explain(); },
  };
}
