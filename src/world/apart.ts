/**
 * How many times larger another jet is drawn, so that it can be seen and read as by a real pilot. A screen shows far less than an eye: at 600 m an
 * F-16 is three moons long in the sky, and a handful of dots on a phone. Flight simulators answer that by drawing other jets larger with the
 * distance. The curve is the one of G. Serfoss (Air Force Research Laboratory, 2003, DTIC ADA414893), by which pilots on a screen told how a jet
 * lies as well as real eyes do: 1 + 0.0923 R - 0.0015 R², R in thousands of feet, up to 30,000. It was found on a screen with about two minutes of
 * arc to a dot, "roughly 20/40"; a phone has three times coarser ones and gets more, about three times at 900 m, which is what the same study
 * measured for a jet seen straight from behind (3.13 at half a nautical mile). That it is this much for a phone, and the most of all, are guesses.
 * The nearest 80 m are left as they are.
 * `sharp`: dots on the screen for each radian.
 */
export function larger(far: number, sharp: number) {
  const r = Math.min(Math.max(0, far - 80) * 3.28084 / 1000, 30), coarse = Math.min(Math.max((60 * 180 / Math.PI / 2) / Math.max(sharp, 1), 1), 3);
  return Math.min(4, 1 + (0.09226 * r - 0.00148 * r * r) * (1 + (coarse - 1) * 3));
}

/** The same for a tanker or an airliner, three times as long: half as much, and from 480 m on in it has its own size, so that the boom and the place beside it fit. */
export const largerBig = (far: number, sharp: number) => 1 + (larger(Math.max(0, far - 400), sharp) - 1) / 2;
