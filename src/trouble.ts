/** Troubles that only a fresh page can cure. The game says what happened instead of standing still. */
const WORDS = {
  picture: ["Grafika to'xtab qoldi", "Boshqa ilovalarni yopib, o'yinni qayta oching. Natijalaringiz saqlangan."],
  none: ["Bu brauzerda 3D ishlamadi", "O'yinni Chrome yoki Safari'ning yangi versiyasida oching. Kompyuterda sozlamalardan grafik tezlatishni yoqing."],
  old: ["O'yinning yangi versiyasi chiqdi", "Davom etish uchun o'yinni qayta oching. Natijalaringiz saqlangan."],
  fault: ["O'yin ochilmadi", "Qayta ochib ko'ring. Yordam bermasa, brauzerni yangilang."],
} as const;

export function trouble(what: keyof typeof WORDS) {
  if (document.getElementById('trouble')) return;
  const box = document.createElement('section'), h = document.createElement('h2'), p = document.createElement('p'), b = document.createElement('button'), s = document.createElement('span');
  box.id = 'trouble'; box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-labelledby', 'trouble-title'); h.id = 'trouble-title';
  [h.textContent, p.textContent] = WORDS[what]; s.textContent = 'Qayta ochish';
  b.type = 'button'; b.className = 'sign'; b.append(s); b.addEventListener('click', () => location.reload());
  box.append(h, p, b); (document.getElementById('stage') ?? document.body).append(box); b.focus({ preventScroll: true });
}
/** Whether the loading screen still covers everything: an error now means that the game will never come. */
const loading = () => !!document.getElementById('loading');
export function watchLoading() {
  addEventListener('error', (e) => { if (e.error && loading()) trouble('fault'); });
  addEventListener('unhandledrejection', () => { if (loading()) trouble('fault'); });
}
