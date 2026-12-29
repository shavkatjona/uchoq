/** Telegram Mini App glue. Outside Telegram nothing is loaded and nothing changes. */
interface Inset { top: number; bottom: number; left: number; right: number }
interface WebApp {
  ready(): void;
  expand(): void;
  isVersionAtLeast(v: string): boolean;
  disableVerticalSwipes(): void;
  requestFullscreen(): void;
  setHeaderColor(c: string): void;
  setBackgroundColor(c: string): void;
  onEvent(name: string, fn: () => void): void;
  safeAreaInset?: Inset;
  contentSafeAreaInset?: Inset;
  platform: string;
  HapticFeedback?: { impactOccurred(style: 'light' | 'medium' | 'heavy'): void };
}

let app: WebApp | undefined;

export function startTelegram() {
  if (!/tgWebApp/.test(location.hash + location.search)) return;
  const script = document.createElement('script');
  script.src = 'https://telegram.org/js/telegram-web-app.js';
  script.onload = () => {
    app = (window as unknown as { Telegram?: { WebApp: WebApp } }).Telegram?.WebApp;
    if (!app) return;
    app.ready();
    app.expand();
    if (app.isVersionAtLeast('6.1')) { app.setHeaderColor('#0b0f13'); app.setBackgroundColor('#0b0f13'); }
    // Pulling the stick must not close the game.
    if (app.isVersionAtLeast('7.7')) app.disableVerticalSwipes();
    if (app.isVersionAtLeast('8.0')) {
      const insets = () => {
        const sum = (k: keyof Inset) => (app!.safeAreaInset?.[k] ?? 0) + (app!.contentSafeAreaInset?.[k] ?? 0);
        const style = document.getElementById('stage')!.style;
        for (const side of ['top', 'bottom', 'left', 'right'] as const) style.setProperty(`--safe-${side}`, `${sum(side)}px`);
      };
      app.onEvent('safeAreaChanged', insets);
      app.onEvent('contentSafeAreaChanged', insets);
      insets();
      if (/android|ios/.test(app.platform)) app.requestFullscreen();
    }
  };
  document.head.append(script);
}

export function thump(style: 'light' | 'medium' | 'heavy') {
  if (app?.isVersionAtLeast('6.1')) app.HapticFeedback?.impactOccurred(style);
  // In a plain browser only Android can do it; an iPhone has no such call.
  else if (matchMedia('(pointer: coarse)').matches) navigator.vibrate?.({ light: 12, medium: 28, heavy: 70 }[style]);
}
