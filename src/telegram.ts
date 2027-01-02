/**
 * Telegram Mini App glue. Outside Telegram nothing here does anything.
 * It speaks Telegram's own page events (core.telegram.org/api/web-events) instead of loading telegram-web-app.js:
 * the game then goes full screen before anything else has come, and does not depend on telegram.org being reachable.
 */
type Data = Record<string, unknown>;
interface Bridge { postEvent(type: string, data: string): void }
type Side = 'top' | 'bottom' | 'left' | 'right';
const SIDES: Side[] = ['top', 'bottom', 'left', 'right'];
/** Of the 8.0 calls; older apps get only what they know. */
export const atLeast = (have: string, need: string) => { const [a, b] = [have, need].map((v) => v.split('.').map(Number)); for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d > 0; } return true; };

const page = typeof window === 'undefined' ? null : window, w = page as unknown as { TelegramWebviewProxy?: Bridge; external?: { notify?: (s: string) => void }; Telegram?: object } | null;
const given = page ? new URLSearchParams(location.hash.slice(location.hash.indexOf('?') + 1).replace(/^#/, '')) : new URLSearchParams();
const platform = given.get('tgWebAppPlatform') ?? '', version = given.get('tgWebAppVersion') ?? '6.0';
/** The game was opened inside Telegram. */
export const inTelegram = given.has('tgWebAppVersion') || given.has('tgWebAppPlatform');
const knows = (v: string) => inTelegram && atLeast(version, v);
/** Telegram on a phone, where the game fills the screen by itself */
export const tgPhone = inTelegram && /^(android|android_x|ios)$/.test(platform);
/** Android tells how strong the phone is. */
export const weakPhone = !!page && /Telegram-Android\/.*;\s*LOW\)/.test(navigator.userAgent);

const ears = new Map<string, ((d: Data) => void)[]>();
const on = (type: string, fn: (d: Data) => void) => { ears.set(type, [...(ears.get(type) ?? []), fn]); };
const receive = (type: string, data: unknown) => { for (const f of ears.get(type) ?? []) f((data ?? {}) as Data); };
function post(type: string, data: Data | '' = '') {
  if (w!.TelegramWebviewProxy) w!.TelegramWebviewProxy.postEvent(type, JSON.stringify(data));
  else if (w!.external && 'notify' in w!.external) w!.external.notify!(JSON.stringify({ eventType: type, eventData: data }));
  else if (page!.parent !== page) page!.parent.postMessage(JSON.stringify({ eventType: type, eventData: data }), '*');
}

let full = false, home = '';
const changed = new Set<() => void>();
export const tg = {
  /** Whether Telegram can fill the screen for the game, and whether it does now */
  get canFill() { return knows('8.0'); },
  get full() { return full; },
  fill(yes: boolean) { if (knows('8.0')) post(yes ? 'web_app_request_fullscreen' : 'web_app_exit_fullscreen'); },
  /** Whether an icon on the phone's home screen can still be offered */
  get canPin() { return home === 'missed' || home === 'unknown'; },
  pin() { if (this.canPin) post('web_app_add_to_home_screen'); },
  /** Full screen or the icon changed */
  onChange(fn: () => void) { changed.add(fn); },
  /** The game was put away or came back */
  onAway(fn: () => void) { on('visibility_changed', (d) => { if (d.is_visible === false) fn(); }); },
  /** Telegram's own page for choosing whom to send a link to. False where it cannot be opened from here. */
  send(link: string, text: string) { if (!knows('6.1')) return false; post('web_app_open_tg_link', { path_full: `/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}` }); return true; },
  /** What stood after ?startapp= in the link */
  get asked() { return inTelegram ? given.get('tgWebAppStartParam') ?? '' : ''; },
};

let backShown = false, guarded = false;
/** Telegram's back button leads one step back in the game; on its first page there is none, and back leaves the game. A flight is not closed without a question. */
export function guide(back: boolean, flying: boolean) {
  if (knows('6.1') && back !== backShown) { backShown = back; post('web_app_setup_back_button', { is_visible: back }); }
  if (knows('6.2') && flying !== guarded) { guarded = flying; post('web_app_setup_closing_behavior', { need_confirmation: flying }); }
}
export const onBack = (fn: () => void) => on('back_button_pressed', fn);

const calls = new Map<string, (d: Data) => void>();
let call = 0;
/** One request to the player's own store at Telegram, 1024 values of 4096 letters for each player */
function ask<T>(method: string, params: Data): Promise<T> {
  return new Promise((done, fail) => {
    const id = `g${++call}`, late = setTimeout(() => { calls.delete(id); fail(new Error(`${method}: no answer`)); }, 12_000);
    calls.set(id, (d) => { clearTimeout(late); calls.delete(id); if (d.error) fail(new Error(`${method}: ${String(d.error)}`)); else done(d.result as T); });
    post('web_app_invoke_custom_method', { req_id: id, method, params });
  });
}
export const cloud = knows('6.9') ? {
  keys: () => ask<string[]>('getStorageKeys', {}),
  read: (keys: string[]) => ask<Record<string, string>>('getStorageValues', { keys }),
  write: (key: string, value: string) => ask<boolean>('saveStorageValue', { key, value }),
} : null;

export function startTelegram() {
  if (!inTelegram) return;
  // The names under which the different apps call the page
  const t = (w!.Telegram ??= {}) as { WebView?: object };
  t.WebView = { ...t.WebView, receiveEvent: receive };
  Object.assign(page!, { TelegramGameProxy_receiveEvent: receive, TelegramGameProxy: { receiveEvent: receive } });
  if (page!.parent !== page) {
    addEventListener('message', (e) => {
      if (e.source !== page!.parent || typeof e.data !== 'string') return;
      let d: { eventType?: string; eventData?: unknown };
      try { d = JSON.parse(e.data); } catch { return; }
      if (d?.eventType === 'reload_iframe') { post('iframe_will_reload'); location.reload(); } else if (d?.eventType) receive(d.eventType, d.eventData);
    });
    post('iframe_ready', { reload_supported: true });
  }
  on('custom_method_invoked', (d) => calls.get(String(d.req_id))?.(d));

  const safe: Partial<Record<Side, number>> = {}, content: Partial<Record<Side, number>> = {};
  const insets = () => {
    const style = document.getElementById('stage')!.style;
    for (const side of SIDES) {
      let n = (safe[side] ?? 0) + (content[side] ?? 0);
      // Telegram for Android before 13.2 says 0 where the clock is (bugs.telegram.org/c/66082).
      if (side === 'top' && full && !safe.top && platform.startsWith('android') && innerWidth < innerHeight) n += 28;
      style.setProperty(`--safe-${side}`, `${n}px`);
    }
    // In full screen Telegram's own buttons stand in the corners of a strip under the clock; its middle is free for the game's hints.
    const strip = full ? content.top ?? 0 : 0;
    style.setProperty('--strip', `${strip}px`);
    document.getElementById('stage')!.classList.toggle('strip', strip >= 36);
  };
  const heard = (into: typeof safe) => (d: Data) => { for (const s of SIDES) into[s] = Number(d[s]) || 0; insets(); };
  on('safe_area_changed', heard(safe));
  on('content_safe_area_changed', heard(content));
  const tell = () => { for (const f of changed) f(); };
  on('fullscreen_changed', (d) => { full = !!d.is_fullscreen; if (safe.top !== undefined || full) insets(); tell(); });
  on('home_screen_checked', (d) => { home = String(d.status ?? ''); tell(); });
  on('home_screen_added', () => { home = 'added'; tell(); });

  post('web_app_ready');
  post('web_app_expand');
  if (knows('6.1')) { post('web_app_set_header_color', { color: '#0b0f13' }); post('web_app_set_background_color', { color: '#0b0f13' }); }
  if (knows('7.10')) post('web_app_set_bottom_bar_color', { color: '#0b0f13' });
  // Pulling the stick must not close the game.
  if (knows('7.7')) post('web_app_setup_swipe_behavior', { allow_vertical_swipe: false });
  if (knows('8.0')) {
    if (tgPhone) tg.fill(true);
    post('web_app_request_safe_area'); post('web_app_request_content_safe_area');
    post('web_app_check_home_screen');
  }
}

export function thump(style: 'light' | 'medium' | 'heavy') {
  if (inTelegram) { if (knows('6.1')) post('web_app_trigger_haptic_feedback', { type: 'impact', impact_style: style }); }
  // In a plain browser only Android can do it; an iPhone has no such call.
  else if (matchMedia('(pointer: coarse)').matches) navigator.vibrate?.({ light: 12, medium: 28, heavy: 70 }[style]);
}
