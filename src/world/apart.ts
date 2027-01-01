/**
 * How many times larger another jet is drawn, so that it can be seen and read as by a real pilot. A screen shows far less than an eye: at 600 m an
 * F-16 is three moons long in the sky, and a handful of dots on a phone. Flight simulators answer that by drawing other jets larger with the
 * distance. The curve is the one of G. Serfoss (Air Force Research Laboratory, 2003, DTIC ADA414893), by which pilots on a screen told how a jet
 * lies as well as real eyes do: 1 + 0.0923 R - 0.0015 R², R in thousands of feet, up to 30,000. It was found on a screen with about two minutes of
 * arc to a dot, "roughly 20/40"; a phone has three times coarser ones and gets more. How much more, and the most of all, are by judgement.
 * `sharp`: dots on the screen for each radian.
 */
export function larger(far: number, sharp: number) {
  const r = Math.min(far * 3.28084 / 1000, 30), coarse = Math.min(Math.max((60 * 180 / Math.PI / 2) / Math.max(sharp, 1), 1), 3);
  return Math.min(4, 1 + (0.09226 * r - 0.00148 * r * r) * (1 + (coarse - 1) * 1.45));
}
