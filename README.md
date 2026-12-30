# uchoq

Realistik jet simulyator. Telegram Mini App sifatida, telefonda tik ekranda ishlaydi.

- Three.js + TypeScript + Vite. Natija `dist/` papkasi: `index.html` va yonidagi rasmlar, jami 9 MB atrofida.
- Vertikal ham, gorizontal ham o'ynaladi. Telefon ekrani burilmasa, menyudagi tugma o'yinning o'zini 90 gradusga aylantiradi.
- Joy haqiqiy: Shahrisabz vodiysi, sun'iy yo'ldosh rasmi va relyefi bilan. Aerodromning o'zi o'ylab topilgan.
- Kompyuterda butun oynada ochiladi. W A S D yoki strelkalar, sichqonchani bosib surish, Shift va Q (tortqi), G, F, B, C, Esc.
- Uch samolyot: F-16 uslubidagi yengil samolyot, F-35A va ikki dvigatelli F/A-18E. Har birining fayllari (1 MB atrofida) faqat tanlanganda yuklanadi. Tog' missiyasi F/A-18E da uchiladi.
- Menyu bitta ekranda (`src/ui/menu.ts`): samolyot, rejim va "Boshlash". Rejim birinchi marta ochilganda "qanday uchiladi" kartasi chiqadi, keyin so'ralganda. Rejim rasmlari o'yinning o'zidan olingan (`public/mode-*.webp`). Klaviaturada: chap va o'ng rejimni, tepa va past samolyotni almashtiradi, Enter boshlaydi, Esc yopadi. Ovoz, yonlama o'ynash va butun ekran "Sozlamalar"da.
- Boshqaruvga qo'shimchalar: Z va X burunni yonga siljitadi (pedal), sichqonchaning o'ng tugmasi yoki barmoq tashqi ko'rinishda kamerani samolyot atrofida aylantiradi. G'ildiraklar ochiq paytda oynadagi qavs qo'nish burchagini ko'rsatadi. 9 G atrofida chorak daqiqa tortgan uchuvchi hushidan ketadi (`src/sim/pilot.ts`). Tezlik chegaralari: F-35A 700 kt, F/A-18E 780 kt (e'lon qilingan), F-16 800 kt va dum burchagi 15° (norasmiy).
- Telefonda tortqi ostida pedal bor: yonga suriladi, qo'yib yuborilsa o'rtaga qaytadi. Kichik ekranda kabina ekranlari kamroq, lekin yirik yozuv ko'rsatadi. Minora yo'lakning ikkala tomonidan qo'nishni kuzatadi. Yo'lak chetidagi taxtalardagi raqam oxirigacha qancha qolganini bildiradi (1 = 1000 fut, 300 m atrofida). Tog' missiyasida boshlovchi samolyot 6,5 g dan ortiq tortmaydi.
- "O'rganish" rejimi (`src/ui/lesson.ts`): 29 qadamda oynadagi belgilar, kabina ekranlari va tugmalar bittalab yoritilib tushuntiriladi. Izoh paytida manzara to'xtab turadi, vazifalarda samolyot uchadi. Belgilarning ekrandagi joyi `hud.places` dan, ekranlarniki kabina `parts` idan olinadi.
- "Uchish" ikki joydan boshlanadi (menyuda tanlanadi): to'xtash joyidan yoki yo'lakdan. To'xtash joyida dvigatel sovuq, ekranlar o'chiq: Enter yoki tugma dvigatelni yoqadi (13 soniya, F/A-18E da ikkitasi navbat bilan), keyin yashil chiroqlar bo'ylab 700 metrcha yurib, yo'lakka chiqiladi. Yo'l, qoplama va binolar `src/sim/field.ts` da. Binoga urilish yoki yo'lakka to'g'ridan-to'g'ri o'tish (pauzada) ham bor. Yoqish vaqti haqiqiysidan qisqartirilgan.
- Kabinada bosh 150 gradusgacha buriladi: J va L, sichqonchaning o'ng tugmasi yoki osmondagi barmoq. Kabina rasmi ko'z atrofida aniq perspektiva bilan buriladi, undan narisini uch o'lchamli devor, o'rindiq va samolyotning o'z qanoti ko'rsatadi (`src/jet/inside.ts`, `drawOwn`). Yon devor va o'rindiq umumiy shaklda, aniq nusxa emas.
- Beshta uchish rejimi: uchish, qo'nish (100 ballik baho), nishon mashqi (90 soniyada sharlarni yorish, 6 ta mushak raketa shargacha o'zi boradi), tog' missiyasi, erkin parvoz.

```sh
npm install
npm run dev     # brauzerda ochish
npm test        # parvoz fizikasi testlari
npm run build   # dist/
```

## Tuzilishi

| Papka | Vazifasi |
|---|---|
| `src/sim` | Parvoz fizikasi va yer balandligi, grafikaga bog'liq emas |
| `src/world` | Yer, osmon, bulut, aerodrom |
| `src/jet` | Samolyot modeli va kabina |
| `src/ui` | HUD, ekranlar, boshqaruv, maslahatlar |
| `public` | Tayyor rasmlar va relyef |
| `tools` | Ularni ochiq ma'lumotlardan yasaydigan Python skriptlar |
| `src/telegram.ts` | Telegram SDK, faqat Telegram ichida yuklanadi |

## Klaviatura

Strelkalar yoki WASD: dastak. Shift / Q: tortqi. G: shassi, F: zakrilka, B: tormoz, C: kamera, V: asboblarga qarash, Probel: nishon mashqida otish, R: raketa yoki tog' missiyasida tashlash, P: pauza. Atrofga qarash: sichqonchaning o'ng tugmasini bosib suring, telefonda oyna ustida barmoqni suring.

## Manbalar

- Shrift: Barlow Semi Condensed (500 va 700), Copyright 2017 The Barlow Project Authors, SIL Open Font License 1.1 (`src/ui/fonts/OFL.txt`). `@fontsource/barlow-semi-condensed` paketidan olinib, faqat lotin harflari qoldirilgan, 28 KB.
- Menyudagi samolyot raqamlari `src/planes.ts` dan. Eng katta tezlik parvoz modelida o'lchangan: 1000 m balandlikda, forsajda (`tests/menu.test.ts` tekshiradi).
- Yer rasmi: Copernicus Sentinel-2 L2A, 2025-yil 3-may (o'zgartirilgan ma'lumot, [sentinel-cogs](https://registry.opendata.aws/sentinel-2-l2a-cogs/)). Manba o'yin menyusida ham ko'rsatilgan, uni olib tashlamang.
- F-35A ekranining tuzilishi (yuqori yo'lakcha, 10×7 dyuymli xarita, ikkita 5×7 bo'lim, ranglar) [Flight International, 2007](https://flightglobal.com/flight-test-f-35-simulator-virtual-fighter/75335.article) tavsifidan. Yo'lakchadagi tartibi qisman [IndiaFoxtecho o'yin qo'llanmasidan](https://orbx-user-guides.storage.googleapis.com/indiafoxtecho-f35-msfs-user-guide-00f623.pdf), ichidagi ko'rsatkichlar o'yinga moslangan.
- To'plar: F-16 da daqiqasiga 6000 o'q va 511 ta o'q ([General Dynamics](https://www.gdots.com/armaments/aircraft-guns-gun-systems/f-16/)), F-35A da 3300 va 180 ta ([The War Zone](https://www.twz.com/air/f-35as-beleaguered-25mm-cannon-is-finally-effective)). Ovozi, tarqalishi va 5 soniyada qayta to'lishi taxminiy.
- Tog' missiyasi: dara haqiqiy vodiy (aerodromdan 35-47 km shimolda) ustiga chizilgan, devorlari, do'ngligi va nishon turgan chuqurlik o'ylab topilgan (`src/sim/gorge.ts`). Radar balandligi, bombaning yo'nalishi va vaqt o'yin uchun tanlangan. Voqealar tartibi mashhur kinodagi missiyaga o'xshaydi (tahlili: [AIAA maqolasi, 2023](https://labs.engineering.asu.edu/aircraft-design/wp-content/uploads/sites/115/2023/05/AIAA-2023-3518-TopGunCommentary-final-final.pdf)); kinoning nomi, musiqasi va suratlari ishlatilmagan. Qor, ko'priklar, raketa qurilmalari va ularning tezligi ham o'ylab topilgan.
- F-35A to'pi chap yelkadagi yopiq qopqoq ostida, otganda qopqoq ochiladi (suratlar: The War Zone, Lockheed Martin videosi). Dubulg'a ekrani ko'rinishi: [Code One](https://www.codeonemagazine.com/article.html?item_id=12), [Aviation Today](https://www.aviationtoday.com/2010/07/01/such-a-capable-helmet/) va The War Zone'dagi dubulg'a videolari. To'p rejimidagi aniq belgilar e'lon qilinmagan: halqa, voronka va "OTING" belgisi umumiy ma'lum nishon tizimlari asosida.
- Relyef: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), AWS Open Data.
- Samolyot modellari, bo'yog'i va panel chiziqlari `tools/build_jet.py`, `tools/build_f35.py` va `tools/build_f18.py` da sonlardan yasalgan (umumiy qismi `tools/jetkit.py`). Begona model ishlatilmagan, shuning uchun litsenziya cheklovi yo'q.
- Yaqindan ko'rinadigan yer (ko'chalar, hovlilar, ekin qatorlari) `tools/build_ground.py` da chizilgan: sun'iy yo'ldosh rasmi bir pikselda 10 metrni ko'radi, undan maydasi o'ylab topilgan.
- F-35A raqamlari: o'lcham, vazn, dvigatel, 9 g va 1,6 Max [Lockheed Martin Fast Facts, 2020](https://www.lockheedmartin.com/content/dam/lockheed-martin/aero/documents/F-35/FastFacts%20_June_2020.pdf); qanot burchaklari [Virginia Tech, 2011](https://archive.aoe.vt.edu/mason/Mason_f/F35ASpr11.pdf); 4,6 g barqaror burilish [DOT&E hisoboti, 2012](https://www.dote.osd.mil/Portals/97/pub/reports/FY2012/dod/2012f35jsf.pdf). Burilish balandligi u yerda aytilmagan: 15 000 fut va 0,8 Max deb olindi. Qo'nish: 13° da 152 tugun atrofida [Air & Space Forces](https://www.airandspaceforces.com/eglin-f-35-crash-blamed-on-landing-speed-but-software-helmet-oxygen-also-faulted/); 50° chegara [Edwards AFB](https://www.edwards.af.mil/News/Article/394176/f-35-pushes-the-envelope); shassi tartibi (avval burun) [Code One](https://www.codeonemagazine.com/article.html?item_id=33). Qanot, dum, kabina, havo olgich, soplo va shassi joylari Wikimedia Commons'dagi ochiq suratlardan o'lchangan ([tik ostidan va yondan olinganlari](https://commons.wikimedia.org/wiki/Category:Lockheed_Martin_F-35A_Lightning_II)); suratlarning o'zi o'yinda ishlatilmagan. Aylanish tezligi, ovoz va korpus kesimlari taxminiy.
- F/A-18E raqamlari: o'lcham, vazn, yoqilg'i, dvigatellar, 7,5 g va 412 ta o'q [Wikipedia](https://www.wikiwand.com/en/articles/F/A-18E); qo'nishda 8,1° va 121–132 tugun, burunni ko'tarish 120 tugun, aylanish soniyasiga 225° (bomba bilan 150°), pastda 380 dan 605 tugungacha 29 soniya [Flight International](https://www.flightglobal.com/extreme-manoeuvres/32869.article); barqaror burilish dengiz sathida 18°/s, 15 000 futda 11,6°/s [War Thunder forumidagi yig'ma](https://forum.warthunder.com/t/boeing-f-a-18e-f-super-hornet-technical-data-and-discussion/20295) (kuchsiz manba). Qarshilik koeffitsiyentlari shularga moslangan. Shakli umumiy ko'rinishga qarab ko'z bilan chamalangan: qanot, dum, havo olgich joylari, korpus kesimlari, bombalar, bak va kamera podining o'lchami taxminiy. Osilgan yukning vazni hisobga olinmagan. Forsajsiz 25 000 futgacha ko'tarilish daqiqasiga 12 000 fut atrofida (manbada 12 500), 380 dan 605 tugungacha esa 16 soniya: bitta egri chiziq ikkalasini birdan bermaydi. Yo'lakdan uzilish tezligi haqiqiysidan yuqoriroq (150 tugun atrofida, manbada 125). Yonilg'i sarfi va ovoz taxminiy. Dumdagi harflar o'ylab topilgan. Kabina o'ziniki (`src/jet/hornet.ts`, `tools/build_cockpit18.py`): ekranlarning joylashuvi Flight International maqolasi va AQSh dengiz flotining [ochiq surati](https://commons.wikimedia.org/wiki/File:F-18E_cockpit_m02006112600499.jpg) (public domain) bo'yicha; rasmni shu suratga qarab Kie AI (nano-banana-pro) chizgan. Haqiqiyda sensorli panelda raqamli tugmalar turadi, o'yinda esa asosiy ko'rsatkichlar.
- Ratsiyadagi suhbat: dispetcher Hisor, uchuvchi Lochin bir va sherigi Burgut. Ovozlar ElevenLabs'da yaratilgan, tayyor ovozlar: Mirjalol (Hisor) va Bekzod (Burgut). Uchuvchining gaplari ovozsiz, faqat yozuvda chiqadi. Gaplar `tools/radio.txt` da, kesish va ratsiya ohangi `tools/build_radio.py` da, qachon nima deyilishi `src/radio.ts` da. Atamalar oddiy so'zlarda yozilgan, haqiqiy uchish iboralari emas. Balandlikni ogohlantirish samolyotning o'z ishi: shu payt ratsiya jim turadi.
- Daraxtlar va yer, devor, tom yuzalari `tools/build_realism.py` da Kie AI (nano-banana-pro) yaratgan ikki rasmdan kesilgan (`trees.webp`, `materials.webp`). Aerodrom binolari va mashinalar kodda yasalgan (`src/world/airport.ts`), turgan samolyotlar esa F-16 modelining yengil nusxasi (`parked.json`).
- Har parvozda yangi shamol bo'ladi: yerda 4-11 tugun, yo'lakka yondan yoki qiya oldidan. Yo'nalishini xaritadagi ko'k strelka va yo'lak yonidagi yengcha ko'rsatadi.
- Chegaralar: shassi 300 tugundan tez uchishda ochilmaydi, ochiq qolsa 345 tugundan keyin eshigi shikastlanib, yig'ilmay qoladi. Zakrilka 240 dan 370 tugungacha o'zi yig'iladi. Manba: [F-16 raqamlari](https://brainscape.com/flashcards/f-16-by-the-numbers-8760536/packs/14965827) (norasmiy); F-35A va F/A-18E uchun ham shu raqamlar olindi, bu taxmin. Shikastlanish tezligi o'ylab topilgan. F-16 yoqilg'i sarfi [F100 dvigateli](https://en.wikipedia.org/wiki/F100_engine) raqamlaridan.
- "Pull up" va "Bingo" (yoqilg'i kam) ovozlari ElevenLabs'da yaratilgan, tayyor ovoz: Tabitha. Haqiqiy samolyot yozuvi emas.
- Tog' missiyasining qoyasi, betoni va qarag'aylari `tools/build_winter.py` da Kie AI (nano-banana-pro) yaratgan uch rasmdan kesilgan (`snowrock.webp`, `concrete.webp`, `spruces.webp`), faqat missiya tanlanganda yuklanadi. Ko'priklar (`src/world/bridges.ts`), nishon (`src/world/bunker.ts`) va portlash (`src/world/blast.ts`) kodda yasalgan, joyi va o'lchami o'ylab topilgan.
- Balandlik hamma asboblarda yo'lakdan hisoblanadi; shlemdagi R qatori radar balandligi.
- Kabina rasmlari Kie AI (nano-banana-pro) bilan yaratilgan, asboblar o'yinda jonli chiziladi.
