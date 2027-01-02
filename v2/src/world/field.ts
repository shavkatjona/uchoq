import { Vector3 } from 'three';
/** Frame of the field: u along runway 07 (77 degrees), v to its left (north), from the middle of the runway. */
export const A = Math.atan2(.2315, .973), OX = -6, OZ = -49;
export const HEADING = 90 - A * 180 / Math.PI;
export const RUNWAY = { half: 1240, width: 40 };
export const world = (u: number, v: number, y = 0) => new Vector3(OX + u * Math.cos(A) - v * Math.sin(A), y, OZ - u * Math.sin(A) - v * Math.cos(A));
export const field = (p: { x: number; z: number }) => { const x = p.x - OX, z = p.z - OZ; return [x * Math.cos(A) - z * Math.sin(A), -x * Math.sin(A) - z * Math.cos(A)] as const; };
export const YAW = A;
/** Lamp masts beside the apron: u, v, height, turn. Their lamps look to the right of runway 07. */
export const MASTS: [number, number, number, number][] = [...[-1180, -1090, -990, -819, -762].map((u): [number, number, number, number] => [u, 361, 24, 0]), ...[-620, -500, -390].map((u): [number, number, number, number] => [u, 400 + (u + 660) * .45 + 145, 22, .42])];
/** The hangar: middle of its floor and where its front looks. */
export const HANGAR = { u: -900, v: 392, depth: 32, bays: [-26, 0, 26] };
export const HOLD = 7;
