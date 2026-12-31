export type Screen = [number, number, number, number];

/** Seconds between one screen and the next, and how long each needs: dark, its lamp warming, a test page that fills line by line, blank, picture */
const NEXT = 0.45, DARK = 0.3, LAMP = 0.5, TEST = 1.7, BLANK = 0.2;
export const bootTime = (screens: number) => (screens - 1) * NEXT + DARK + LAMP + TEST + BLANK;

/**
 * With the current from the engine the screens wake one after another and test themselves. `awake` is the time since then in seconds.
 * That screens show a test before they work is so in real jets; what stands on this one and how long it takes is by judgement.
 */
export function drawBoot(g: CanvasRenderingContext2D, screens: Screen[], awake: number) {
  if (awake >= bootTime(screens.length)) return;
  g.save(); g.textBaseline = 'middle'; g.textAlign = 'left';
  screens.forEach(([x, y, w, h], i) => {
    const t = awake - i * NEXT - DARK;
    if (t >= LAMP + TEST + BLANK) return;
    const warm = Math.min(1, Math.max(0, t / LAMP)), test = t - LAMP;
    g.fillStyle = `rgb(${2 + 8 * warm},${4 + 14 * warm},${6 + 15 * warm})`; g.fillRect(x, y, w, h);
    if (test < 0 || test > TEST) return;
    // Large enough to be read on a phone, but never more lines than fit
    const size = Math.min(30, w / 7), line = size * 1.35, left = x + w * 0.08, rows = Math.max(1, Math.floor((h - size) / line) - 1);
    g.fillStyle = '#7dffab'; g.font = `700 ${size}px "Courier New", monospace`; g.fillText('SINOV', left, y + size);
    const done = Math.floor(test / TEST * (rows + 0.6));
    for (let n = 0; n < rows; n++) {
      if (n > done) break;
      const at = y + size + line * (n + 1);
      g.fillText(`${n + 1}`, left, at); g.fillText(n < done ? 'OK' : '..', x + w * 0.92 - size * 1.3, at);
      g.globalAlpha = 0.35; g.fillRect(left + size, at + size * 0.2, w * 0.84 - size * 2.6, 2); g.globalAlpha = 1;
    }
  });
  g.restore();
}
