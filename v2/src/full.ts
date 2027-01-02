/** The whole screen for the game. Computers, Android and iPads can do it at a press; no browser on an iPhone gives it to a page (only to films), so there the player is told how to put the game on the home screen, from where it opens without the browser's bars. Inside Telegram it is Telegram that fills the screen. */
type Side = 'top' | 'bottom' | 'left' | 'right'; type Data = Record<string, unknown>;
interface Old { webkitFullscreenElement?: Element | null; webkitFullscreenEnabled?: boolean; webkitExitFullscreen?: () => void }
const doc = document as Document & Old, root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
const w = window as unknown as { TelegramWebviewProxy?: { postEvent(t: string, d: string): void }; external?: { notify?: (s: string) => void }; Telegram?: { WebView?: object } };

const told = new URLSearchParams(location.hash.slice(location.hash.indexOf('?') + 1).replace(/^#/, '')), version = told.get('tgWebAppVersion') ?? '', platform = told.get('tgWebAppPlatform') ?? '';
const inTelegram = !!version || !!platform, knows = (n: number) => inTelegram && parseFloat(version || '6') >= n;
function post(type: string, data: Data | '' = '') { if (w.TelegramWebviewProxy) w.TelegramWebviewProxy.postEvent(type, JSON.stringify(data)); else if (w.external?.notify) w.external.notify(JSON.stringify({ eventType: type, eventData: data })); else if (parent !== window) parent.postMessage(JSON.stringify({ eventType: type, eventData: data }), '*'); }

const IPHONE = /iPhone|iPod/.test(navigator.userAgent), ALONE = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches && !document.fullscreenElement || (navigator as { standalone?: boolean }).standalone === true;
const able = () => !!(doc.fullscreenEnabled || root.webkitRequestFullscreen && doc.webkitFullscreenEnabled);
let filled = false; const ears = new Set<() => void>();
export const isFull = () => knows(8) ? filled : !!(doc.fullscreenElement ?? doc.webkitFullscreenElement);
export const onFull = (f: () => void) => { ears.add(f); };
const tell = () => { for (const f of ears) f(); };
/** Nothing to offer where the game already has the whole screen for good. */
export const canOffer = () => knows(8) || !ALONE;
/** Says false where the browser does not give its screen away. */
export async function toggle(): Promise<boolean> {
  if (knows(8)) { post(filled ? 'web_app_exit_fullscreen' : 'web_app_request_fullscreen'); return true; }
  if (isFull()) { if (doc.exitFullscreen) await doc.exitFullscreen().catch(() => 0); else doc.webkitExitFullscreen?.(); return true; }
  if (!able()) return false;
  try { if (root.webkitRequestFullscreen && !('requestFullscreen' in root)) (root as unknown as { webkitRequestFullscreen(): void }).webkitRequestFullscreen(); else await root.requestFullscreen({ navigationUI: 'hide' }); return true; } catch { return false; }
}
/** What to do by hand, in a few words. */
export function advice(): { title: string; lines: string[]; note: string } {
  if (IPHONE) { /* a long page lets the finger push the browser's bars away */ root.classList.add('tall'); return { title: 'iPhone’da to‘liq ekran', lines: ['Pastdagi yoki manzil qatoridagi <b>Ulashish</b> belgisini bosing (kvadratdan chiqqan strelka). Ko‘rinmasa, avval uch nuqtani bosing.', '<b>Add to Home Screen</b> (Bosh ekranga qo‘shish) ni tanlang.', 'O‘yinni bosh ekrandagi belgisidan oching: brauzer qatorlari bo‘lmaydi.'], note: 'iPhone saytlarga to‘liq ekranni o‘zi bermaydi, Chrome’da ham, Safari’da ham. Hozircha shu oynani barmoq bilan yuqoriga suring: qatorlar kichrayadi. Bosh ekrandan ochilganda samolyot bezaklari boshidan boshlanadi.' }; }
  return { title: 'Brauzer ruxsat bermadi', lines: [inTelegram ? 'Telegram ilovasini yangilang.' : 'O‘yin boshqa ilova ichida ochilgan bo‘lsa, uni Chrome’da oching.', 'Kompyuterda <b>F11</b>, Mac’da <b>Control + Command + F</b> tugmalarini bosing.'], note: 'Keyin to‘liq ekran tugmasini yana bosib ko‘ring.' };
}

for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, tell);
if (inTelegram) {
  const safe: Partial<Record<Side, number>> = {}, bars: Partial<Record<Side, number>> = {}, fit = () => { for (const [s, v] of [['top', '--t'], ['bottom', '--b'], ['left', '--l'], ['right', '--r']] as const) root.style.setProperty(v, `${(safe[s] ?? 0) + (bars[s] ?? 0)}px`); };
  const receive = (type: string, x: unknown) => { const d = (x ?? {}) as Data; if (type === 'fullscreen_changed') { filled = !!d.is_fullscreen; tell(); } else if (type === 'safe_area_changed' || type === 'content_safe_area_changed') { const o = type === 'safe_area_changed' ? safe : bars; for (const s of ['top', 'bottom', 'left', 'right'] as const) o[s] = Number(d[s]) || 0; fit(); } };
  const t = (w.Telegram ??= {}); t.WebView = { ...t.WebView, receiveEvent: receive }; Object.assign(window, { TelegramGameProxy_receiveEvent: receive, TelegramGameProxy: { receiveEvent: receive } });
  if (parent !== window) { addEventListener('message', (e) => { if (e.source !== parent || typeof e.data !== 'string') return; try { const d = JSON.parse(e.data) as { eventType?: string; eventData?: unknown }; if (d?.eventType) receive(d.eventType, d.eventData); } catch { /* not for us */ } }); post('iframe_ready', { reload_supported: false }); }
  post('web_app_ready'); post('web_app_expand'); if (knows(7.7)) post('web_app_setup_swipe_behavior', { allow_vertical_swipe: false }); /* pulling the stick must not close the game */
  if (knows(8)) { if (/^(android|android_x|ios)$/.test(platform)) post('web_app_request_fullscreen'); post('web_app_request_safe_area'); post('web_app_request_content_safe_area'); }
}
