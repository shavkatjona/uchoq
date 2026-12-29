# uchoq

Realistik jet simulyator. Telegram Mini App sifatida, telefonda tik ekranda ishlaydi.

- Three.js + TypeScript + Vite. Natija `dist/` papkasi: `index.html` va yonidagi rasmlar, jami 6 MB atrofida.
- Vertikal ham, gorizontal ham o'ynaladi. Telefon ekrani burilmasa, menyudagi tugma o'yinning o'zini 90 gradusga aylantiradi.
- Joy haqiqiy: Shahrisabz vodiysi, sun'iy yo'ldosh rasmi va relyefi bilan. Aerodromning o'zi o'ylab topilgan.
- Uchta rejim: uchish, qo'nish (100 ballik baho), erkin parvoz.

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

Strelkalar yoki WASD: dastak. Shift / Q: tortqi. G: shassi, F: zakrilka, B: tormoz, C: kamera, P: pauza.

## Manbalar

- Yer rasmi: Copernicus Sentinel-2 L2A, 2025-yil 3-may (o'zgartirilgan ma'lumot, [sentinel-cogs](https://registry.opendata.aws/sentinel-2-l2a-cogs/)). Manba o'yin menyusida ham ko'rsatilgan, uni olib tashlamang.
- Relyef: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), AWS Open Data.
- Samolyot modeli, bo'yog'i va panel chiziqlari `tools/build_jet.py` da sonlardan yasalgan. Begona model ishlatilmagan, shuning uchun litsenziya cheklovi yo'q.
- Kabina rasmi Kie AI (nano-banana-pro) bilan yaratilgan, asboblar o'yinda jonli chiziladi.
