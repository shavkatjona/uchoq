/** Telegram Mini App glue. Outside Telegram nothing is loaded and nothing changes. */
interface Inset { top: number; bottom: number }
interface WebApp {
  ready(): void;
  expand(): void;
  isVersionAtLeast(v: string): boolean;
  disableVerticalSwipes(): void;
  requestFullscreen(): void;
  lockOrientation(): void;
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
        style.setProperty('--safe-top', `${sum('top')}px`);
        style.setProperty('--safe-bottom', `${sum('bottom')}px`);
      };
      app.onEvent('safeAreaChanged', insets);
      app.onEvent('contentSafeAreaChanged', insets);
      insets();
      if (/android|ios/.test(app.platform)) { app.requestFullscreen(); app.lockOrientation(); }
    }
  };
  document.head.append(script);
}

export function thump(style: 'light' | 'medium' | 'heavy') {
  if (app?.isVersionAtLeast('6.1')) app.HapticFeedback?.impactOccurred(style);
}
