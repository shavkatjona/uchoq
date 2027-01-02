import type { PlaneId } from './planes';
import type { Trial } from './sim/trial';
import type { Mission } from './ui/coach';
import type { Weather } from './world/air';
import { say, spokenIn } from './words';
import VOICES from './story-lines.json';

/** Who speaks; nobody for what is only told */
export type Who = '' | 'You' | 'Hisor' | 'Burgut' | "Quzg'un" | 'Buloq' | 'Captain' | "Qaldirg'och";
/** Names that differ between the languages */
export const named = (who: Who) => (who === 'You' ? 'You [Siz]' : who === 'Captain' ? 'Captain [Uchuvchi]' : who);
/** Where the voice of a line lies in story.webm, or story-uz.webm: chapter, b before the flight or a after it, place in the scene. Undefined for what is only written */
export function voiceOf(n: number, scene: 'b' | 'a', i: number): [from: number, length: number, clear: number] | undefined {
  const v = (VOICES as Record<string, number[] | undefined>)[`${n + 1}${scene}${i}`];
  return v && (spokenIn() === 'uz' ? [v[3], v[4], v[2]] : [v[0], v[1], v[2]]);
}
/** How long a line stands before the next one is spoken, in seconds: its voice, or the time to read it */
export const standing = (text: string, voice?: [number, number, number]) => (voice ? voice[1] + 0.3 : Math.max(1.4, say(text).length * 0.045 + 0.4));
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
    title: "The New Lochin [Yangi Lochin]", mission: 'takeoff', plane: 'f35', weather: 'dawn', picture: 'story-dawn.webp', task: "Take off, gear up, and climb. [Yo'lakdan ko'tariling, shassini yig'ing va balandlik oling.]",
    before: [
      ['', "Hisor Air Base, first light. Today you fly alone for the first time. [Hisor aerodromi, tong payti. Bugun birinchi marta yolg'iz uchasiz.]"],
      ['Burgut', "Burgut. I'm your wingman. Your jet's ready. [Men Burgutman, sherigingiz. Samolyotingiz tayyor.]"],
      ['Hisor', "Your call sign is Lochin One. Nobody's used it for three years. [Chaqiruv nomingiz Lochin bir. Bu nom uch yildan beri bo'sh turgan edi.]"],
      ['You', "Why not? [Nega bo'sh turgan?]"],
      ['Burgut', "Later. Fly first. [Keyin aytaman. Avval uching.]"],
    ],
    after: [
      ['Hisor', "Well done, Lochin One. That was a clean takeoff. [Barakalla, Lochin bir. Toza ko'tarildingiz.]"],
      ['You', "Okay, Burgut. Tell me. Who was Lochin One before me? [Burgut, endi ayting. Mendan oldin kim Lochin bir edi?]"],
      ['Burgut', "Best pilot we ever had. One day he flew behind those mountains... and he didn't come back. [Eng zo'r uchuvchimiz. Bir kuni tog' ortiga ketdi va qaytmadi.]"],
    ],
  },
  {
    title: "The Way Home [Uyga yo'l]", mission: 'landing', plane: 'f35', task: "Land safely on the runway. [Yo'lakka eson-omon qo'ning.]",
    before: [
      ['Burgut', "Taking off is easy. You know a pilot by his landing. [Ko'tarilish oson. Uchuvchini qo'nishidan taniydilar.]"],
      ['Hisor', "Lochin One, the runway's clear. Take your time, we'll wait. [Lochin bir, yo'lak bo'sh. Shoshilmang, biz kutamiz.]"],
    ],
    after: [
      ['Hisor', "While you were landing, I had something on radar. Somebody went by the mountains, very low. [Siz qo'nayotganda radarda bir dog' ko'rindi. Tog' tomonda kimdir juda past uchib o'tdi.]"],
      ['You', "One of ours? [Biznikilardanmi?]"],
      ['Burgut', "Nobody here flies that low. Well... there was one. [Bizda bunday past uchadigan odam yo'q. Bittasi bor edi.]"],
    ],
  },
  {
    title: "Under the Radar [Radar ostida]", mission: 'low', plane: 'f35', task: "Fly low and fast over the hills. [Tepaliklar ustida past va tez uching.]",
    before: [
      ['Burgut', "He's flying under the radar. If we want to find him, we learn to do the same. [U radardan pastda uchyapti. Uni topish uchun biz ham shunday uchishni o'rganamiz.]"],
      ['You', "How low? [Qancha past?]"],
      ['Burgut', "Until you can see the tops of the trees. [Daraxtlar uchi ko'ringuncha.]"],
    ],
    after: [
      ['Hisor', "Lochin One, I lost you twice while you were down there. But your radio's fine. [Lochin bir, pastda uchganingizda aloqa ikki marta uzildi. Lekin radiongiz soz.]"],
      ['Burgut', "So somebody's jamming us. On purpose. [Demak, kimdir aloqani ataylab bo'g'yapti.]"],
    ],
  },
  {
    title: "The Silent Airliner [Jim samolyot]", mission: 'escort', plane: 'f35', then: 'story-shadow.webp', task: "Find the silent airliner and lead it home. [Jim qolgan samolyotni topib, uyga boshlab keling.]",
    before: [
      ['Hisor', "I've got an airliner that hasn't answered for twenty minutes. And it's off its route. [Yo'lovchi samolyoti yigirma daqiqadan beri javob bermayapti. Yo'lidan ham chiqib ketgan.]"],
      ['You', "I'll go up next to him. If he sees me, he'll follow. [Yoniga boraman. Meni ko'rsa, ergashadi.]"],
      ['Hisor', "Careful. He can't hear you. He can only see you. [Ehtiyot bo'ling. U sizni eshitmaydi, faqat ko'radi.]"],
    ],
    after: [
      ['', "The airliner landed. Everyone is safe. The engineers checked the radio: nothing was broken. [Samolyot qo'ndi, hamma sog'. Muhandislar radioni tekshirdi: u buzilmagan ekan.]"],
      ['Captain', "A black jet went right past us. After that, the radio just... went dead. [Yonimizdan qora samolyot o'tdi. Shundan keyin radio jim bo'lib qoldi.]"],
      ['Burgut', "There's a jamming station out there. We're going to find it. [Aloqani bo'g'adigan stansiya bor. Uni topamiz.]"],
    ],
  },
  {
    title: "The Long Watch [Uzoq qo'riqlash]", mission: 'refuel', plane: 'f35', task: "Take fuel from the tanker in the air. [Havoda tankerdan yoqilg'i oling.]",
    before: [
      ['Burgut', "To find where that signal comes from, we need hours in the air. One tank won't do it. [Signal qayerdan kelayotganini topish uchun soatlab uchish kerak. Bitta bak yetmaydi.]"],
      ['Buloq', "This is Buloq. I've got all the gas you need. Come in easy, we'll do the rest together. [Men Buloq. Yoqilg'i yetarli. Ohista keling, qolganini birga qilamiz.]"],
    ],
    after: [
      ['', "Two hours later the instruments caught the signal. [Ikki soatdan keyin asboblar signalni ushladi.]"],
      ['You', "It's coming from the snow gorge, up north. [Shimoldagi qorli daradan kelyapti.]"],
      ['Burgut', "That's where the old Lochin was going. On his last flight. [Avvalgi Lochin ham oxirgi marta o'sha daraga uchgan edi.]"],
    ],
  },
  {
    title: "The Snow Gorge [Qorli dara]", mission: 'race', plane: 'f35', then: 'story-station.webp', task: "Fly through the gates to the end of the gorge. [Halqalardan o'tib, daraning oxirigacha yeting.]",
    before: [
      ['Burgut', "One pass through the gorge, and we film everything. Fly slow and they'll see you. [Daradan bir marta uchib o'tib, hammasini suratga olamiz. Sekin uchgan odam ko'rinib qoladi.]"],
      ['Hisor', "We marked the way with gates. And watch out for the bridges. [Yo'lni halqalar bilan belgiladik. Ko'priklarga ehtiyot bo'ling.]"],
    ],
    after: [
      ['You', "There's a building at the end of the gorge. The snow on its roof has melted. Something's running in there. [Dara oxirida bir bino bor. Tomidagi qor erigan, ichida nimadir ishlayapti.]"],
      ['', "Then a strange voice came on the radio. [Shu payt radioda begona ovoz eshitildi.]"],
      ["Quzg'un", "Nice flying, Lochin. You wear my name well. [Chiroyli uchding, Lochin. Nomimni yaxshi olib yuribsan.]"],
    ],
  },
  {
    title: "The Old Lochin [Avvalgi Lochin]", mission: 'duel', plane: 'f35', task: "Protect the airliner Humo One. [Yo'lovchi samolyoti Humoni himoya qiling.]",
    before: [
      ['You', "Burgut, who was that? [Burgut, bu kim edi?]"],
      ['Burgut', "The old Lochin One. He calls himself Quzg'un now. [Avvalgi Lochin bir. Endi o'zini Quzg'un deb ataydi.]"],
      ['Hisor', "Humo One crosses those mountains today. A hundred and sixty people on board. [Bugun Humo bir o'sha tog' ustidan o'tadi. Bortida bir yuz oltmish yo'lovchi bor.]"],
      ['Burgut', "Then he'll be there too. Let's go! [Demak, u ham keladi. Uchdik!]"],
    ],
    after: [
      ['Hisor', "Humo's safe. Quzg'un came down on a parachute. We have him. [Humo eson-omon ketdi. Quzg'un parashyutda tushdi, uni topdik.]"],
      ["Quzg'un", "You beat me, Lochin. But the station's still running. [Meni yengding, Lochin. Lekin stansiya hali ishlayapti.]"],
      ['You', "Whose is it? [U kimniki?]"],
      ["Quzg'un", "Land first. It's getting dark. [Avval qo'nib ol. Qorong'i tushyapti.]"],
    ],
  },
  {
    title: "Night Talk [Tungi suhbat]", mission: 'landing', plane: 'f35', weather: 'night', picture: 'story-night.webp', task: "Land at night, follow the lights. [Tunda, chiroqlarga qarab qo'ning.]",
    before: [
      ['', "It's dark now and there's little fuel left. Below, only the runway lights. [Qorong'i tushdi, yoqilg'i oz qoldi. Pastda faqat yo'lak chiroqlari ko'rinadi.]"],
      ['Hisor', "Lochin One, every light we have is on. Just follow them in. [Lochin bir, hamma chiroqlarni yoqdik. Shularga qarab keling.]"],
    ],
    after: [
      ["Quzg'un", "They shot me down in that gorge. Three years ago. And nobody came looking. [Uch yil oldin meni o'sha darada urib tushirishdi. Sizlar qidirib kelmadingiz.]"],
      ['Burgut', "Forty days. We looked for forty days! The station was jamming your signal. [Qirq kun qidirdik. Stansiya signalingni bo'g'ib qo'ygan ekan.]"],
      ["Quzg'un", "That's not... what they told me. [Ular menga boshqacha aytishgan edi.]"],
      ["Quzg'un", "The roof opens once a day. I'll tell you when. [Binoning tomi har kuni bir marta ochiladi. Qachonligini aytaman.]"],
    ],
  },
  {
    title: "The Gorge Mission [Tog' missiyasi]", mission: 'strike', plane: 'f18', then: 'story-hit.webp', task: "Fly low through the gorge and destroy the station. [Daradan past uchib, stansiyani yo'q qiling.]",
    before: [
      ['Burgut', "Today we take the F/A-18E, it carries the bombs. I lead, you follow. [Bugun F/A-18E da uchamiz, bombalar shunga osilgan. Men oldinda, siz ortimda.]"],
      ["Quzg'un", "Radar can't see you if you stay low. At the last ridge, don't rush. Everybody gets lost there. [Radar past uchganni ko'rmaydi. Oxirgi do'nglikdan oshganda shoshilma, u yerda hamma adashadi.]"],
      ['You', "Why are you helping us? [Nega bizga yordam beryapsiz?]"],
      ["Quzg'un", "Because that name is yours now. [Chunki bu nom endi seniki.]"],
    ],
    after: [
      ['Hisor', "The jamming's gone! I can hear them! I can hear everybody! [Aloqa tozalandi! Hamma samolyotlarni eshityapman!]"],
      ['Burgut', "Station's down. Let's go home, Lochin. [Stansiya jim. Uyga ketdik, Lochin.]"],
      ['You', "Burgut, I took a hit. I'm losing power. [Burgut, samolyotimga parcha tekkan. Quvvat tushib ketyapti.]"],
    ],
  },
  {
    title: "The Last Landing [So'nggi qo'nish]", mission: 'landing', plane: 'f18', weather: 'dawn', trial: 'glide', picture: 'story-glide.webp', then: 'story-rest.webp', task: "Glide to the runway with no engines. [Dvigatelsiz sirpanib, yo'lakka yeting.]",
    before: [
      ['', "First light. The airfield is in sight, but both engines have stopped. [Tong otyapti. Aerodrom ko'rindi, lekin dvigatellar o'chdi.]"],
      ["Quzg'un", "Lochin, listen to me. Hold your speed. Don't pull. She'll glide all the way. [Lochin, meni eshit. Tezlikni ushla, burunni ko'tarma. Samolyot sirpanib yetib boradi.]"],
      ['You', "I'm listening. [Eshityapman.]"],
    ],
    after: [
      ['', "The jet stopped on the runway. The first one to run up to it was Quzg'un. [Samolyot yo'lakda to'xtadi. Birinchi bo'lib Quzg'un yugurib keldi.]"],
      ['Burgut', "That name waited three years for somebody. It's got somebody now. [Bu nom uch yil egasini kutdi. Endi egasi bor.]"],
      ['Hisor', "Welcome home, Lochin One. [Uyga xush kelibsiz, Lochin bir.]"],
      ['', "That night Hisor's radio picked up another signal from behind the mountains. [O'sha kecha Hisor radiosida tog' ortidan yana bir signal eshitildi.]"],
    ],
  },
  {
    title: "New Wings [Yangi qanot]", mission: 'takeoff', plane: 'f22', weather: 'rain', picture: 'story-rain.webp', task: "Take off in the rain in the F-22, then gear up. [F-22 da yomg'irda ko'tariling va shassini yig'ing.]",
    before: [
      ['', "Two weeks went by. The rain didn't stop, and neither did the signal. [Ikki hafta o'tdi. Yomg'ir ham, tog' ortidagi signal ham tinmayapti.]"],
      ["Quzg'un", "That's no station. It's too weak. Somebody's tapping it out by hand. [Bu stansiya emas. Signal juda zaif, kimdir uni qo'lda uryapti.]"],
      ['Burgut', "We'll hear it better from up high. You're getting a new jet today. The F-22. [Uni balandda yaxshiroq eshitamiz. Bugun yangi samolyotda uchasiz: F-22.]"],
      ['You', "I'm ready. [Tayyorman.]"],
    ],
    after: [
      ['Hisor', "Lochin One, it came in clear up there. We recorded all of it. [Lochin bir, balandda signal tiniq eshitildi. Hammasini yozib oldik.]"],
      ["Quzg'un", "I know that hand. That's how Qaldirg'och used to tap. She was my wingman. [Bu qo'lni taniyman. Qaldirg'och shunday urardi. Mening sherigim.]"],
      ['You', "Did she disappear that day too? [U ham o'sha kuni yo'qolganmidi?]"],
      ["Quzg'un", "Yes. I thought she was dead. [Ha. Uni halok bo'lgan deb o'ylagandim.]"],
    ],
  },
  {
    title: "Message in the Fog [Tumandagi xabar]", mission: 'landing', plane: 'f22', weather: 'fog', picture: 'story-fog.webp', task: "Land on instruments in the fog. [Tumanda asboblarga qarab qo'ning.]",
    before: [
      ['', "The recording is on board and has to come down. But fog has covered the airfield. [Yozuv bortda, uni yerga olib tushish kerak. Aerodromni esa tuman bosdi.]"],
      ['Hisor', "Lochin One, I can't see the runway either. Trust your instruments. [Lochin bir, yo'lak bu yerdan ham ko'rinmayapti. Asboblarga ishoning.]"],
    ],
    after: [
      ['Burgut', "We read it. It's four words. \"I'm alive. I'm waiting.\" [Yozuvni o'qidik. Ikki so'z ekan: tirikman, kutyapman.]"],
      ["Quzg'un", "Three years. She waited three years. [Uch yil. Uch yil kutibdi.]"],
      ['Hisor', "The signal's coming from the old airfield. Everybody thought it was abandoned. [Signal eski aerodromdan kelyapti. Hamma uni tashlandiq deb o'ylardi.]"],
    ],
  },
  {
    title: "A Silent Hello [Jim salom]", mission: 'low', plane: 'f35', weather: 'dawn', picture: 'story-hills.webp', task: "Fly low between the hills to the old airfield. [Tepaliklar orasidan past uchib, eski aerodromga yeting.]",
    before: [
      ['Burgut', "There are radars around the old field, and they're not ours. Go low, between the hills. [Eski aerodrom atrofida begona radarlar bor. Tepaliklar orasidan, past borasiz.]"],
      ['You', "What do I do when I get there? [U yerda nima qilaman?]"],
      ["Quzg'un", "Fly over and rock your wings. She'll understand. [Ustidan o'tib, qanotingni silkit. Qaldirg'och tushunadi.]"],
    ],
    after: [
      ['You', "There was a pilot by the hangar. She waved at me! [Angar oldida bir uchuvchi menga qo'l silkitdi!]"],
      ["Quzg'un", "Was she alone? [Yolg'iz ekanmi?]"],
      ['You', "No. There's an old airliner next to her, and people all around it. [Yo'q. Yonida eski yo'lovchi samolyoti bor, atrofida odamlar.]"],
    ],
  },
  {
    title: "The Shortest Way [Eng qisqa yo'l]", mission: 'race', plane: 'f35', task: "Fly the gorge as fast as you can and deliver the bag. [Daradan iloji boricha tez o'tib, xaltani yetkazing.]",
    before: [
      ['Hisor', "There are twenty-three people stuck there. The radars have noticed them too. We don't have long. [U yerda yigirma uch kishi qolib ketgan. Radarlar ularni ham payqadi, vaqt oz.]"],
      ['Burgut', "We can't say it on the radio. So you go fast through the gorge and drop them a bag. [Radioda aytib bo'lmaydi. Daradan tez o'tib, ularga xalta tashlab kelasiz.]"],
      ['You', "What's in the bag? [Xaltada nima bor?]"],
      ['Burgut', "A map. And one word: fly. [Xarita va bitta so'z: uchinglar.]"],
    ],
    after: [
      ['', "The bag landed by the hangar. An hour later the signal stopped. [Xalta angar yoniga tushdi. Bir soatdan keyin signal to'xtadi.]"],
      ['Hisor', "New contact! Somebody just took off from the old airfield! [Radarda yangi nuqta! Eski aerodromdan samolyot ko'tarildi!]"],
      ["Quzg'un", "That's Qaldirg'och. She's flying! [Bu Qaldirg'och. Uchyapti!]"],
    ],
  },
  {
    title: "Twenty-Three Passengers [Yigirma uch yo'lovchi]", mission: 'escort', plane: 'f35', task: "Find Qaldirg'och's airliner and lead it home. [Qaldirg'ochning samolyotini topib, uyga boshlab keling.]",
    before: [
      ['Hisor', "That plane is ancient, and it has no radio. She could get lost in those mountains. [Samolyot juda eski, radiosi ham yo'q. Tog'lar orasida adashib qolishi mumkin.]"],
      ["Quzg'un", "I'd go myself, but they won't let me fly yet. Bring her home, Lochin. [O'zim borardim, lekin hali ucholmayman. Uni uyga olib kel, Lochin.]"],
      ['You', "I will. [Olib kelaman.]"],
    ],
    after: [
      ['Hisor', "Qaldirg'och is on the runway! Twenty-three passengers, all safe! [Qaldirg'och yo'lakda! Yigirma uch yo'lovchi, hammasi omon!]"],
      ['Burgut', "Lochin, the storm's here. Wind's coming from the side. Get down, now. [Lochin, bo'ron yetib keldi. Shamol yondan uryapti, siz ham qo'ning.]"],
    ],
  },
  {
    title: "Three Wings [Uchta qanot]", mission: 'landing', plane: 'f35', trial: 'cross', picture: 'story-cross.webp', task: "Land in a strong crosswind. [Kuchli yon shamolda yo'lakka qo'ning.]",
    before: [
      ['', "The passengers are down, but you're still in the air. And the wind is getting stronger. [Yo'lovchilar yerda, siz esa hali havodasiz. Shamol kuchayib boryapti.]"],
      ["Qaldirg'och", "Lochin One, this is Qaldirg'och. You brought me home. Now I'm waiting for you. [Lochin bir, men Qaldirg'och. Siz meni olib keldingiz, endi men sizni kutaman.]"],
      ['You', "I see you. Coming in. [Ko'rib turibman. Kelyapman.]"],
    ],
    after: [
      ['', "When you climbed out of the cockpit, the two of them were standing by the runway. [Siz kabinadan tushganingizda, ikkovi yo'lak chetida turardi.]"],
      ["Qaldirg'och", "Three years I sent that signal. You were the first one who heard it. [Uch yil signal berdim. Birinchi bo'lib siz eshitdingiz.]"],
      ["Quzg'un", "I'm sorry, Qaldirg'och. I didn't look for you. [Kechir, Qaldirg'och. Men seni izlamadim.]"],
      ["Qaldirg'och", "You're here now. That's enough. [Endi yonimdasan. Shuning o'zi yetadi.]"],
      ['', "That night the radio was silent. For the first time, that was good news. [O'sha kecha radio jim edi. Birinchi marta bu yaxshi xabar edi.]"],
    ],
  },
];

/** The last chapter of each season, from 0, and what its last page says */
export const SEASONS = [
  { last: 9, medal: 'heir', title: 'You are Lochin One [Siz Lochin birsiz]', words: 'The name that waited three years is yours now. [Uch yil egasini kutgan nom endi sizniki.]', more: "There's a new signal from behind the mountains. [Tog' ortidan yangi signal keldi.]" },
  { last: 15, medal: 'swallow', title: "Everyone's home [Hamma uyda]", words: 'You heard the signal and brought twenty-three people home. [Signalni eshitdingiz va yigirma uch kishini uyga olib keldingiz.]', more: 'New chapters are on the way. [Yangi boblar yozilyapti.]' },
] as const;
/** The season that chapter n ends, or none */
export const endOf = (n: number) => SEASONS.find((s) => s.last === n);

export const pictureOf = (c: Chapter, after = false) => (after && c.then) || (c.picture ?? `mode-${c.mission}.webp`);
/** Chapters finished so far, from what the browser has kept */
export const finished = (text: string | null) => { const n = Number(text); return Number.isInteger(n) && n > 0 ? Math.min(n, CHAPTERS.length) : 0; };
/** Where a friend is sent: inside Telegram to the game's bot, elsewhere to its own address */
export const LINKS = { telegram: 'https://t.me/lochinair_game?startapp=story', web: 'https://lochinair.com/' };
export const boast = (chapters: number) => `I'm Lochin One! I flew ${chapters} chapters of the Lochin Air story. Your turn. [Men Lochin birman! Lochin Air hikoyasining ${chapters} bobini uchib o'tdim. Endi navbat sizga.]`;
/** Failed tries of one chapter after which it may be left out */
export const PATIENCE = 3;
