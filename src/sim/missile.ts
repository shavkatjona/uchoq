import { Vector3 } from 'three';

/** What a missile is made of: the push of its motor (m/s each second), for how many seconds, how many g its fins can pull, and how long it takes
 *  until it pulls them (s). Chosen for the game, after no one real type; what matters is the shape of the flight: a short hard push, then a long
 *  glide that every turn shortens, and a body that needs a moment to answer. */
export interface Kit { push: number; burn: number; most: number; late: number }
const G = 9.81, wish = new Vector3();
/** Full use of the fins from this speed on; below it the thin stream over them gives less, by its square */
const FIRM = 450;

/** One step of a missile towards `to` (a unit vector): bends `way` and `pull` (the load it holds, m/s2), gives back the new speed. The motor only
 *  burns for a few seconds, then the air slows it down, and each hard turn costs more. A jet that breaks hard in the last seconds turns faster than
 *  it can answer; one that flies straight on is always hit. */
export function guide(way: Vector3, pull: Vector3, speed: number, age: number, kit: Kit, to: Vector3, h: number, free = true) {
  const most = kit.most * G * Math.min(1, (speed / FIRM) ** 2);
  wish.set(0, 0, 0);
  if (free) {
    wish.copy(to).addScaledVector(way, -to.dot(way));
    const off = way.angleTo(to), side = wish.length();
    if (side > 1e-6) wish.multiplyScalar(Math.min(most, off * speed * 0.9 / kit.late) / side);
  }
  pull.lerp(wish, 1 - Math.exp(-h / kit.late)); pull.addScaledVector(way, -pull.dot(way));
  const load = pull.length();
  way.addScaledVector(pull, h / Math.max(speed, 60)).normalize();
  const drag = 6e-5 * speed * speed + 7.5e-4 * load * load * (FIRM / Math.max(speed, 120)) ** 2;
  return Math.max(40, speed + ((age < kit.burn ? kit.push : 0) - drag - way.y * G) * h);
}

/** Seconds until a missile of this speed can meet something `to` away that moves on at `move`; it aims at where that will be then */
export function meet(to: Vector3, move: Vector3, speed: number) {
  const a = Math.max(speed * speed - move.lengthSq(), speed * speed * 0.1), b = to.dot(move), c = to.lengthSq();
  return Math.min(6, (b + Math.sqrt(Math.max(0, b * b + a * c))) / a);
}
