# Ko'p o'yinchi uchun joylash

`npm run build:server` o'yinni `site/` papkasiga tayyorlaydi: 4 KB li sahifa va `assets/` dagi fayllar. Fayl o'zgarsa, nomi ham o'zgaradi, shuning uchun brauzer ularni bir yil saqlaydi. Yangilanish esa darrov hammaga yetadi.

Bitta o'yinchiga birinchi kirishda 6,7 MB, birinchi uchishda ratsiya uchun yana 1 MB kerak (eski iPhone da 1,6 MB). Boshqa samolyotlar va "Tog' missiyasi" tanlangandagina yuklanadi. Qayta kirganda faqat sahifa so'raladi.

## 1-yo'l: Cloudflare (100 ming va undan ko'p odam uchun)

O'z serveri kerak emas. Statik fayllarga so'rovlar [bepul va cheklanmagan](https://developers.cloudflare.com/workers/platform/pricing/), trafikka ham haq olinmaydi.

Ulangan (2026-12-31): Cloudflare'dagi `uchoq` Worker shu repo'ga bog'langan. `claude/project-thread-tl5kw0` shoxiga har push'da u `npm run build:server` va `npx wrangler deploy` ni o'zi bajaradi (sozlamasi `wrangler.jsonc` da). Shox almashsa, Worker'ning Settings, Builds, Production branch joyida ham almashtiriladi.

Yig'ish kaliti `uchoq-yigish`: huquqi faqat Workers Scripts (edit) va Account Settings (read). Cloudflare avtomatik ochadigan kalit R2 va boshqa omborlarga ham yoza oladi, shuning uchun qisqartirilgan. Qayta ulanganda yana qisqartirish kerak: avval "Disable builds" yoqib ulanadi, kalit cheklanadi, keyin yig'ish yoqiladi.

Boshida `uchoq.<akkaunt>.workers.dev` manzili yetadi. O'z domeni keyin shu Worker ga ulanadi.

O'z serverining oldiga oddiy Cloudflare (proksi) qo'yish bu o'yin uchun mos emas: [shartlariga ko'ra](https://www.cloudflare.com/service-specific-terms-application-services) trafikning katta qismi rasm va ovoz bo'lsa, xizmat cheklanishi mumkin.

Birinchi ochilish: menyu 1,4 MB bilan ochiladi (avval 6,7 MB edi). Katta rasmlarning kichik nusxasi oldin keladi, aniqlari orqada yuklanib o'rniga qo'yiladi (`src/assets.ts`). Rasm o'zgarsa `python3 tools/small.py`, samolyot yoki relyef o'zgarsa `node tools/pack.mjs` ishga tushiriladi.

## 2-yo'l: o'z serveri

1. Serverda `nginx` va `rsync` o'rnatiladi, `server/nginx.conf` dagi `oyin.example` o'z domeniga almashtiriladi va `/etc/nginx/nginx.conf` o'rniga qo'yiladi. Bu fayl butun sozlamani almashtiradi: serverda boshqa saytlar bo'lsa, faqat ikkita `server` bo'limini oling. Serverda IPv6 bo'lmasa, `listen [::]` larni olib tashlang.
2. Sertifikat olinadi (certbot).
3. `server/put.sh user@server` o'yinni tekshiradi, yig'adi va yuklaydi. Eski fayllar o'chirilmaydi: o'ynayotganlar uzilib qolmasin.

| Internet | Daqiqasiga yangi o'yinchi | 100 ming yangi o'yinchi |
|---|---|---|
| 100 Mbit/s | 100 ga yaqin | 17 soat |
| 1 Gbit/s | 970 ga yaqin | 1 soat 45 daqiqa |
| 10 Gbit/s | 9 700 ga yaqin | 10 daqiqa |

Jadval hisob-kitob: 7,7 MB, tarmoq to'la band. 100 ming yangi o'yinchi 770 GB trafik degani.

2026-12-31 da 4 yadroli mashinada, o'zining ichida (tarmoqsiz) sinaldi: 5000 ta bir vaqtdagi ulanishda sekundiga 26 000 sahifa, xatosiz; 1000 ta ulanishda sekundiga 2 GB fayl. Demak birinchi bo'lib protsessor emas, internet tezligi yetmay qoladi. Haqiqiy serverda sinalmagan.
