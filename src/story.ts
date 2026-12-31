import type { PlaneId } from './planes';
import type { Trial } from './sim/trial';
import type { Mission } from './ui/coach';
import type { Weather } from './world/air';
import VOICES from './story-lines.json';

/** Who speaks; nobody for what is only told */
export type Who = '' | 'Siz' | 'Hisor' | 'Burgut' | "Quzg'un" | 'Buloq' | 'Uchuvchi' | "Qaldirg'och";
/** Where the voice of a line lies in story.webm: chapter, b before the flight or a after it, place in the scene. Undefined for what is only written */
export const voiceOf = (n: number, scene: 'b' | 'a', i: number) => (VOICES as unknown as Record<string, [from: number, length: number, clear: number] | undefined>)[`${n + 1}${scene}${i}`];
/** How long a line stands before the next one is spoken, in seconds: its voice, or the time to read it */
export const standing = (text: string, voice?: [number, number, number]) => (voice ? voice[1] + 0.3 : Math.max(1.4, text.length * 0.045 + 0.4));
export type Said = [who: Who, text: string];
export interface Chapter {
  title: string; mission: Mission; plane: PlaneId; weather?: Weather; trial?: Trial;
  /** Its own picture, where the one of the mode shows another jet or another hour */
  picture?: string;
  /** What is seen in the scene after the flight, where that is something new */
  then?: string;
  /** What has to be done, in one line */
  task: string;
  before: Said[]; after: Said[];
}

/**
 * The story: the modes of the game in an order that makes sense, with a scene before and after each flight.
 * The player's call sign belonged to somebody else before, and that somebody is Quzg'un.
 * The second season: a weak signal, tapped by hand. It is Qaldirg'och, Quzg'un's wingman of those days, who has waited three years on a
 * field that everybody took for empty, with people who could not get away either.
 * A scene must hold whether Burgut came home from the air fight in his jet or by parachute.
 */
export const CHAPTERS: Chapter[] = [
  {
    title: 'Yangi Lochin', mission: 'takeoff', plane: 'f35', weather: 'dawn', picture: 'story-dawn.webp', task: "Yo'lakdan ko'tariling, shassini yig'ing va balandlik oling.",
    before: [
      ['', "Hisor aerodromi, tong payti. Bugun birinchi marta yolg'iz uchasiz."],
      ['Burgut', "Men Burgutman, sherigingiz. Samolyotingiz tayyor."],
      ['Hisor', "Chaqiruv nomingiz Lochin bir. Bu nom uch yildan beri bo'sh turgan edi."],
      ['Siz', "Nega bo'sh turgan?"],
      ['Burgut', "Keyin aytaman. Avval uching."],
    ],
    after: [
      ['Hisor', "Barakalla, Lochin bir. Toza ko'tarildingiz."],
      ['Siz', "Burgut, endi ayting. Mendan oldin kim Lochin bir edi?"],
      ['Burgut', "Eng zo'r uchuvchimiz. Bir kuni tog' ortiga ketdi va qaytmadi."],
    ],
  },
  {
    title: "Uyga yo'l", mission: 'landing', plane: 'f35', task: "Yo'lakka eson-omon qo'ning.",
    before: [
      ['Burgut', "Ko'tarilish oson. Uchuvchini qo'nishidan taniydilar."],
      ['Hisor', "Lochin bir, yo'lak bo'sh. Shoshilmang, biz kutamiz."],
    ],
    after: [
      ['Hisor', "Siz qo'nayotganda radarda bir dog' ko'rindi. Tog' tomonda kimdir juda past uchib o'tdi."],
      ['Siz', "Biznikilardanmi?"],
      ['Burgut', "Bizda bunday past uchadigan odam yo'q. Bittasi bor edi."],
    ],
  },
  {
    title: 'Radar ostida', mission: 'low', plane: 'f35', task: "Tepaliklar ustida past va tez uching.",
    before: [
      ['Burgut', "U radardan pastda uchyapti. Uni topish uchun biz ham shunday uchishni o'rganamiz."],
      ['Siz', "Qancha past?"],
      ['Burgut', "Daraxtlar uchi ko'ringuncha."],
    ],
    after: [
      ['Hisor', "Lochin bir, pastda uchganingizda aloqa ikki marta uzildi. Lekin radiongiz soz."],
      ['Burgut', "Demak, kimdir aloqani ataylab bo'g'yapti."],
    ],
  },
  {
    title: 'Jim samolyot', mission: 'escort', plane: 'f35', then: 'story-shadow.webp', task: "Jim qolgan samolyotni topib, uyga boshlab keling.",
    before: [
      ['Hisor', "Yo'lovchi samolyoti yigirma daqiqadan beri javob bermayapti. Yo'lidan ham chiqib ketgan."],
      ['Siz', "Yoniga boraman. Meni ko'rsa, ergashadi."],
      ['Hisor', "Ehtiyot bo'ling. U sizni eshitmaydi, faqat ko'radi."],
    ],
    after: [
      ['', "Samolyot qo'ndi, hamma sog'. Muhandislar radioni tekshirdi: u buzilmagan ekan."],
      ['Uchuvchi', "Yonimizdan qora samolyot o'tdi. Shundan keyin radio jim bo'lib qoldi."],
      ['Burgut', "Aloqani bo'g'adigan stansiya bor. Uni topamiz."],
    ],
  },
  {
    title: "Uzoq qo'riqlash", mission: 'refuel', plane: 'f35', task: "Havoda tankerdan yoqilg'i oling.",
    before: [
      ['Burgut', "Signal qayerdan kelayotganini topish uchun soatlab uchish kerak. Bitta bak yetmaydi."],
      ['Buloq', "Men Buloq. Yoqilg'i yetarli. Ohista keling, qolganini birga qilamiz."],
    ],
    after: [
      ['', "Ikki soatdan keyin asboblar signalni ushladi."],
      ['Siz', "Shimoldagi qorli daradan kelyapti."],
      ['Burgut', "Avvalgi Lochin ham oxirgi marta o'sha daraga uchgan edi."],
    ],
  },
  {
    title: 'Qorli dara', mission: 'race', plane: 'f35', then: 'story-station.webp', task: "Halqalardan o'tib, daraning oxirigacha yeting.",
    before: [
      ['Burgut', "Daradan bir marta uchib o'tib, hammasini suratga olamiz. Sekin uchgan odam ko'rinib qoladi."],
      ['Hisor', "Yo'lni halqalar bilan belgiladik. Ko'priklarga ehtiyot bo'ling."],
    ],
    after: [
      ['Siz', "Dara oxirida bir bino bor. Tomidagi qor erigan, ichida nimadir ishlayapti."],
      ['', "Shu payt radioda begona ovoz eshitildi."],
      ["Quzg'un", "Chiroyli uchding, Lochin. Nomimni yaxshi olib yuribsan."],
    ],
  },
  {
    title: 'Avvalgi Lochin', mission: 'duel', plane: 'f35', task: "Yo'lovchi samolyoti Humoni himoya qiling.",
    before: [
      ['Siz', "Burgut, bu kim edi?"],
      ['Burgut', "Avvalgi Lochin bir. Endi o'zini Quzg'un deb ataydi."],
      ['Hisor', "Bugun Humo bir o'sha tog' ustidan o'tadi. Bortida bir yuz oltmish yo'lovchi bor."],
      ['Burgut', "Demak, u ham keladi. Uchdik!"],
    ],
    after: [
      ['Hisor', "Humo eson-omon ketdi. Quzg'un parashyutda tushdi, uni topdik."],
      ["Quzg'un", "Meni yengding, Lochin. Lekin stansiya hali ishlayapti."],
      ['Siz', "U kimniki?"],
      ["Quzg'un", "Avval qo'nib ol. Qorong'i tushyapti."],
    ],
  },
  {
    title: 'Tungi suhbat', mission: 'landing', plane: 'f35', weather: 'night', picture: 'story-night.webp', task: "Tunda, chiroqlarga qarab qo'ning.",
    before: [
      ['', "Qorong'i tushdi, yoqilg'i oz qoldi. Pastda faqat yo'lak chiroqlari ko'rinadi."],
      ['Hisor', "Lochin bir, hamma chiroqlarni yoqdik. Shularga qarab keling."],
    ],
    after: [
      ["Quzg'un", "Uch yil oldin meni o'sha darada urib tushirishdi. Sizlar qidirib kelmadingiz."],
      ['Burgut', "Qirq kun qidirdik. Stansiya signalingni bo'g'ib qo'ygan ekan."],
      ["Quzg'un", "Ular menga boshqacha aytishgan edi."],
      ["Quzg'un", "Binoning tomi har kuni bir marta ochiladi. Qachonligini aytaman."],
    ],
  },
  {
    title: "Tog' missiyasi", mission: 'strike', plane: 'f18', then: 'story-hit.webp', task: "Daradan past uchib, stansiyani yo'q qiling.",
    before: [
      ['Burgut', "Bugun F/A-18E da uchamiz, bombalar shunga osilgan. Men oldinda, siz ortimda."],
      ["Quzg'un", "Radar past uchganni ko'rmaydi. Oxirgi do'nglikdan oshganda shoshilma, u yerda hamma adashadi."],
      ['Siz', "Nega bizga yordam beryapsiz?"],
      ["Quzg'un", "Chunki bu nom endi seniki."],
    ],
    after: [
      ['Hisor', "Aloqa tozalandi! Hamma samolyotlarni eshityapman!"],
      ['Burgut', "Stansiya jim. Uyga ketdik, Lochin."],
      ['Siz', "Burgut, samolyotimga parcha tekkan. Quvvat tushib ketyapti."],
    ],
  },
  {
    title: "So'nggi qo'nish", mission: 'landing', plane: 'f18', weather: 'dawn', trial: 'glide', picture: 'story-glide.webp', then: 'story-rest.webp', task: "Dvigatelsiz sirpanib, yo'lakka yeting.",
    before: [
      ['', "Tong otyapti. Aerodrom ko'rindi, lekin dvigatellar o'chdi."],
      ["Quzg'un", "Lochin, meni eshit. Tezlikni ushla, burunni ko'tarma. Samolyot sirpanib yetib boradi."],
      ['Siz', "Eshityapman."],
    ],
    after: [
      ['', "Samolyot yo'lakda to'xtadi. Birinchi bo'lib Quzg'un yugurib keldi."],
      ['Burgut', "Bu nom uch yil egasini kutdi. Endi egasi bor."],
      ['Hisor', "Uyga xush kelibsiz, Lochin bir."],
      ['', "O'sha kecha Hisor radiosida tog' ortidan yana bir signal eshitildi."],
    ],
  },
  {
    title: 'Yangi qanot', mission: 'takeoff', plane: 'f22', weather: 'rain', picture: 'story-rain.webp', task: "F-22 da yomg'irda ko'tariling va shassini yig'ing.",
    before: [
      ['', "Ikki hafta o'tdi. Yomg'ir ham, tog' ortidagi signal ham tinmayapti."],
      ["Quzg'un", "Bu stansiya emas. Signal juda zaif, kimdir uni qo'lda uryapti."],
      ['Burgut', "Uni balandda yaxshiroq eshitamiz. Bugun yangi samolyotda uchasiz: F-22."],
      ['Siz', "Tayyorman."],
    ],
    after: [
      ['Hisor', "Lochin bir, balandda signal tiniq eshitildi. Hammasini yozib oldik."],
      ["Quzg'un", "Bu qo'lni taniyman. Qaldirg'och shunday urardi. Mening sherigim."],
      ['Siz', "U ham o'sha kuni yo'qolganmidi?"],
      ["Quzg'un", "Ha. Uni halok bo'lgan deb o'ylagandim."],
    ],
  },
  {
    title: 'Tumandagi xabar', mission: 'landing', plane: 'f22', weather: 'fog', picture: 'story-fog.webp', task: "Tumanda asboblarga qarab qo'ning.",
    before: [
      ['', "Yozuv bortda, uni yerga olib tushish kerak. Aerodromni esa tuman bosdi."],
      ['Hisor', "Lochin bir, yo'lak bu yerdan ham ko'rinmayapti. Asboblarga ishoning."],
    ],
    after: [
      ['Burgut', "Yozuvni o'qidik. Ikki so'z ekan: tirikman, kutyapman."],
      ["Quzg'un", "Uch yil. Uch yil kutibdi."],
      ['Hisor', "Signal eski aerodromdan kelyapti. Hamma uni tashlandiq deb o'ylardi."],
    ],
  },
  {
    title: 'Jim salom', mission: 'low', plane: 'f35', weather: 'dawn', picture: 'story-hills.webp', task: "Tepaliklar orasidan past uchib, eski aerodromga yeting.",
    before: [
      ['Burgut', "Eski aerodrom atrofida begona radarlar bor. Tepaliklar orasidan, past borasiz."],
      ['Siz', "U yerda nima qilaman?"],
      ["Quzg'un", "Ustidan o'tib, qanotingni silkit. Qaldirg'och tushunadi."],
    ],
    after: [
      ['Siz', "Angar oldida bir uchuvchi menga qo'l silkitdi!"],
      ["Quzg'un", "Yolg'iz ekanmi?"],
      ['Siz', "Yo'q. Yonida eski yo'lovchi samolyoti bor, atrofida odamlar."],
    ],
  },
  {
    title: "Eng qisqa yo'l", mission: 'race', plane: 'f35', task: "Daradan iloji boricha tez o'tib, xaltani yetkazing.",
    before: [
      ['Hisor', "U yerda yigirma uch kishi qolib ketgan. Radarlar ularni ham payqadi, vaqt oz."],
      ['Burgut', "Radioda aytib bo'lmaydi. Daradan tez o'tib, ularga xalta tashlab kelasiz."],
      ['Siz', "Xaltada nima bor?"],
      ['Burgut', "Xarita va bitta so'z: uchinglar."],
    ],
    after: [
      ['', "Xalta angar yoniga tushdi. Bir soatdan keyin signal to'xtadi."],
      ['Hisor', "Radarda yangi nuqta! Eski aerodromdan samolyot ko'tarildi!"],
      ["Quzg'un", "Bu Qaldirg'och. Uchyapti!"],
    ],
  },
  {
    title: "Yigirma uch yo'lovchi", mission: 'escort', plane: 'f35', task: "Qaldirg'ochning samolyotini topib, uyga boshlab keling.",
    before: [
      ['Hisor', "Samolyot juda eski, radiosi ham yo'q. Tog'lar orasida adashib qolishi mumkin."],
      ["Quzg'un", "O'zim borardim, lekin hali ucholmayman. Uni uyga olib kel, Lochin."],
      ['Siz', "Olib kelaman."],
    ],
    after: [
      ['Hisor', "Qaldirg'och yo'lakda! Yigirma uch yo'lovchi, hammasi omon!"],
      ['Burgut', "Lochin, bo'ron yetib keldi. Shamol yondan uryapti, siz ham qo'ning."],
    ],
  },
  {
    title: 'Uchta qanot', mission: 'landing', plane: 'f35', trial: 'cross', picture: 'story-cross.webp', task: "Kuchli yon shamolda yo'lakka qo'ning.",
    before: [
      ['', "Yo'lovchilar yerda, siz esa hali havodasiz. Shamol kuchayib boryapti."],
      ["Qaldirg'och", "Lochin bir, men Qaldirg'och. Siz meni olib keldingiz, endi men sizni kutaman."],
      ['Siz', "Ko'rib turibman. Kelyapman."],
    ],
    after: [
      ['', "Siz kabinadan tushganingizda, ikkovi yo'lak chetida turardi."],
      ["Qaldirg'och", "Uch yil signal berdim. Birinchi bo'lib siz eshitdingiz."],
      ["Quzg'un", "Kechir, Qaldirg'och. Men seni izlamadim."],
      ["Qaldirg'och", "Endi yonimdasan. Shuning o'zi yetadi."],
      ['', "O'sha kecha radio jim edi. Birinchi marta bu yaxshi xabar edi."],
    ],
  },
];

/** The last chapter of each season, from 0, and what its last page says */
export const SEASONS = [
  { last: 9, medal: 'heir', title: 'Siz Lochin birsiz', words: "Uch yil egasini kutgan nom endi sizniki.", more: "Tog' ortidan yangi signal keldi." },
  { last: 15, medal: 'swallow', title: 'Hamma uyda', words: "Signalni eshitdingiz va yigirma uch kishini uyga olib keldingiz.", more: "Yangi boblar yozilyapti." },
] as const;
/** The season that chapter n ends, or none */
export const endOf = (n: number) => SEASONS.find((s) => s.last === n);

export const pictureOf = (c: Chapter, after = false) => (after && c.then) || (c.picture ?? `mode-${c.mission}.webp`);
/** Chapters finished so far, from what the browser has kept */
export const finished = (text: string | null) => { const n = Number(text); return Number.isInteger(n) && n > 0 ? Math.min(n, CHAPTERS.length) : 0; };
/** Where a friend is sent: inside Telegram to the game's bot, elsewhere to its own address */
export const LINKS = { telegram: 'https://t.me/lochinair_game?startapp=story', web: 'https://lochinair.com/' };
export const boast = (chapters: number) => `Men Lochin birman! Lochin Air hikoyasining ${chapters} bobini uchib o'tdim. Endi navbat sizga.`;
/** Failed tries of one chapter after which it may be left out */
export const PATIENCE = 3;
