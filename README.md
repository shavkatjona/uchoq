# uchoq

Realistik jet simulyator. Telegram Mini App sifatida, telefonda tik ekranda ishlaydi.

- Three.js + TypeScript + Vite, natija bitta `dist/index.html` fayl.
- Uchta rejim: uchish, qo'nish (100 ballik baho), erkin parvoz.

```sh
npm install
npm run dev     # brauzerda ochish
npm test        # parvoz fizikasi testlari
npm run build   # dist/index.html
```

## Tuzilishi

| Papka | Vazifasi |
|---|---|
| `src/sim` | Parvoz fizikasi va yer balandligi, grafikaga bog'liq emas |
| `src/world` | Yer, osmon, bulut, aerodrom |
| `src/jet` | Samolyot modeli va kabina |
| `src/ui` | HUD, ekranlar, boshqaruv, maslahatlar |
| `src/telegram.ts` | Telegram SDK, faqat Telegram ichida yuklanadi |

## Klaviatura

Strelkalar yoki WASD: dastak. Shift / Q: tortqi. G: shassi, F: zakrilka, B: tormoz, C: kamera, P: pauza.
