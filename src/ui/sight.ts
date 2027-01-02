/** What the pilot's own eyes add to the picture: the dark edge and the lost colours under load, and a blink between two views. */
export function createSight(before: HTMLElement) {
  const layer = (css: string) => {
    const e = document.createElement('div');
    e.style.cssText = `position:absolute;pointer-events:none;${css}`;
    e.hidden = true;
    before.before(e);
    return e;
  };
  // The browser mixes these over the finished picture, and only while they are in sight, so a calm flight pays nothing.
  const pale = layer('inset:0;background:#777;mix-blend-mode:saturation');
  const round = (stops: string) => `left:0;top:0;width:200vmax;height:200vmax;margin:-100vmax;background:radial-gradient(closest-side,${stops})`;
  const dark = layer(round('#0000 10%,#00000052 21%,#000000b0 33%,#000000eb 55%'));
  const red = layer(round('#0000 6%,#7a0d0766 26%,#5a0503e0 60%'));
  const lid = layer('inset:0;background:#05070a');
  let shut = 0, pace = 1, gone = 0;
  const show = (e: HTMLElement, k: number) => { e.hidden = k < 0.02; if (!e.hidden) e.style.opacity = k.toFixed(3); };
  return {
    /** Closes the eye at once and opens it within so many seconds */
    blink(how: number, seconds: number) { shut = how; pace = how / seconds; },
    /** Wide awake at once */
    open() { shut = gone = 0; for (const e of [pale, dark, red, lid]) e.hidden = true; },
    /** x, y: where the pilot looks, in pixels */
    draw(dt: number, grey: number, blood: number, x: number, y: number, out = false) {
      gone += ((out ? 0.93 : 0) - gone) * Math.min(1, dt * (out ? 5 : 1.6));
      show(pale, Math.min(0.92, grey * 1.1));
      show(dark, Math.min(1, grey * 1.35)); show(red, blood);
      // The hole in the middle closes in as it goes on.
      const at = (k: number) => `translate(${x.toFixed(0)}px,${y.toFixed(0)}px) scale(${(2.1 - 1.15 * k).toFixed(3)})`;
      if (!dark.hidden) dark.style.transform = at(grey);
      if (!red.hidden) red.style.transform = at(blood);
      // The first frame of a flight is a long one and must not eat the whole blink.
      show(lid, Math.max(shut, gone)); shut = Math.max(0, shut - Math.min(dt, 0.05) * pace);
    },
  };
}
