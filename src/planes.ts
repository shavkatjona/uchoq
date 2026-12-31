/** Everything that makes one aircraft different from another: size, weight, engine, limits and moving parts. */

export type PlaneId = 'f16' | 'f35' | 'f18';

export interface FlightSpec {
  /** Two are started one after the other */
  engines?: 2;
  /** kg, without fuel */
  dryMass: number;
  fuel: number;
  /** kg on board when a flight begins */
  startFuel: number;
  /** m2 and m */
  wingArea: number;
  wingSpan: number;
  /** Newtons at sea level, standing still */
  dryThrust: number;
  burnerThrust: number;
  /** At sea level, kg/s at idle, added at full dry power, added at full burner */
  burn: [number, number, number];
  /** Lift per radian, and the extra lift of vortices above about 8 degrees */
  liftSlope: number;
  vortexLift: number;
  flapLift: number;
  /** Drag at rest, drag due to lift, and the wall near the speed of sound */
  drag: number;
  liftDrag: number;
  waveDrag: number;
  /** Mach number where that wall begins */
  dragRise: number;
  brakeDrag: number;
  /** Fastest speed for the wheels, and where the flaps begin and finish folding by themselves; m/s as shown on the instruments */
  gearSpeed: number;
  flapSpeed: [number, number];
  /** Fastest speed the airframe is built for, m/s as shown on the instruments */
  topSpeed: number;
  /** Landing: how fast it may sink and still count as soft, how fast before the legs break (m/s), and the nose angle at which the tail scrapes */
  soft: number;
  hard: number;
  tail: number;
  /** Where the jet can touch the ground, metres behind its middle: main wheels, how far they stand to the side, nose wheel, and the lowest part of the tail with its depth */
  feet: { main: number; side: number; nose: number; tail: [number, number] };
  /** Highest angle to the air the computer allows, radians */
  maxAlpha: number;
  maxLoad: number;
  minLoad: number;
  /** Highest roll rate when slow and what speed adds to it, rad/s */
  roll: [number, number];
  /** Seconds the jet needs to answer the stick in roll and pitch */
  answer: [number, number];
  /**
   * The stick asks for load instead of a turning speed of the nose: the jet bends its path at once, and lets go of it as soon as the
   * stick is free. `settle`: seconds in which the wing takes the load it is asked for; `chop`: how much uneven air moves the jet;
   * `buffet`: the angle to the air, radians, at which it begins to shake, and how hard it shakes against the others.
   */
  ride?: { settle: number; chop: number; buffet: [number, number] };
  /** How the landing mission begins: m/s, nose angle, throttle and kg of fuel */
  approach: { speed: number; pitch: number; throttle: number; fuel: number; /** Angle to the air that the bracket marks, radians */ angle: number };
}

export interface LookSpec {
  /** Metres from the nose to the centre of gravity */
  cg: number;
  /** x: with two engines, how far each stands from the middle */
  nozzle: { x?: number; y: number; core: number; flame: number; radius: number; swing: number };
  lamps: { red: [number, number, number]; white: [number, number, number][] };
  glass: { color: number; opacity: number; metalness: number };
  /** How far the wheels move in and up while they fold, and which way each leg swings */
  gear: { mainIn: number; mainUp: number; main: number; noseUp: number; nose: number; noseFirst: boolean };
  /** Where the pilot's eyes are, in the jet's own axes */
  eye: [number, number, number];
}

export interface Plane {
  id: PlaneId;
  name: string;
  /** Approach speeds for the hints, knots as shown on the instruments: too slow, too fast */
  approach: [number, number];
  /** Knots at which the nose comes up on take-off */
  rotate: number;
  /** Against the first jet: pitch of the turbine's whine, pitch of the roar, loudness of the roar,
   * extra roar when idling, loudness of the whine */
  sound: { whine: number; tone: number; roar: number; idle: number; fan: number };
  /** Rounds a second, how many it holds, their speed in m/s, and where they leave the jet, in its own axes */
  gun: { rate: number; rounds: number; speed: number; port: [number, number, number]; door?: boolean };
  flight: FlightSpec;
  look: LookSpec;
}

export const PLANES: Record<PlaneId, Plane> = {
  f16: {
    // 6,000 a minute and 511 rounds (General Dynamics)
    gun: { rate: 100, rounds: 511, speed: 1050, port: [-1.05, 0.38, -2.9] },
    id: 'f16', name: 'F-16', approach: [148, 174], rotate: 135, sound: { whine: 1, tone: 1, roar: 1, idle: 0, fan: 1 },
    flight: {
      dryMass: 9200, fuel: 3000, startFuel: 3000, wingArea: 28, wingSpan: 9.6, dryThrust: 76_000, burnerThrust: 125_000, burn: [0.12, 1.71, 5.3],
      liftSlope: 3.7, vortexLift: 0.45, flapLift: 0.05, drag: 0.02, liftDrag: 0.125, waveDrag: 0.044, dragRise: 0.86, brakeDrag: 0.07, gearSpeed: 154, flapSpeed: [123, 190],
      topSpeed: 411, soft: 0.8, hard: 6, tail: 0.262,
      feet: { main: 1.6, side: 1.18, nose: -1.9, tail: [6.9, 0.53] },
      maxAlpha: 0.42, maxLoad: 9, minLoad: -3, roll: [2.6, 1.6], answer: [0.14, 0.2],
      // The lighter jet is thrown about more by uneven air, and "hardly shakes at all" when pulled hard (the same F-35 pilot, who flew it for 2,200 hours).
      ride: { settle: 0.48, chop: 1, buffet: [0.24, 0.6] }, approach: { speed: 85, pitch: 0.14, throttle: 0.4, fuel: 3000, angle: 0.196 },
    },
    look: {
      cg: 8, nozzle: { y: -0.035, core: 13.45, flame: 14.88, radius: 0.47, swing: 1.5 },
      lamps: { red: [4.63, 0.03, 9.6], white: [[0, 0.72, 14.39]] },
      glass: { color: 0x2a2410, opacity: 0.42, metalness: 0.55 },
      gear: { mainIn: 0.42, mainUp: 0.2, main: 1.5, noseUp: 0.3, nose: -1.5, noseFirst: false },
      eye: [0, 1.05, -3.6],
    },
  },
  // Published: empty 29,300 lb, internal fuel 18,250 lb, wing 460 sq ft, span 35 ft, engine 25,000 / 40,000 lb, 9 g, Mach 1.6
  // (Lockheed Martin Fast Facts, 2020); 4.6 g sustained turn and 50,000 ft (DOT&E report, 2012). Drag is fitted to those.
  // About 152 kt at 13 degrees on approach (Air & Space Forces, on the 2020 Eglin accident); 50 degrees angle limit (Edwards AFB).
  f35: {
    // 3,300 a minute and 180 rounds (The War Zone, 2024)
    gun: { rate: 55, rounds: 180, speed: 1040, port: [-1.12, 0.5, -3.8], door: true },
    id: 'f35', name: 'F-35A', approach: [141, 163], rotate: 150, sound: { whine: 0.72, tone: 0.75, roar: 1.45, idle: 0.14, fan: 0.6 },
    flight: {
      dryMass: 13_290, fuel: 8278, startFuel: 4200, wingArea: 42.7, wingSpan: 10.7, dryThrust: 105_000, burnerThrust: 168_000, burn: [0.15, 2.64, 7.05],
      liftSlope: 2.9, vortexLift: 0.3, flapLift: 0.03, drag: 0.02, liftDrag: 0.215, waveDrag: 0.051, dragRise: 0.86, brakeDrag: 0.05, gearSpeed: 154, flapSpeed: [123, 190],
      topSpeed: 360, soft: 0.8, hard: 6, tail: 0.3,
      feet: { main: 1.15, side: 2.04, nose: -4.7, tail: [6.8, 0.2] },
      maxAlpha: 0.87, maxLoad: 9, minLoad: -3, roll: [1.9, 0.8], answer: [0.18, 0.16],
      // It answers the stick at once, "not delayed like the F-16", and shakes "quite a bit" when pulled hard, from moderate angles on
      // (a Norwegian F-35 pilot, The Aviationist, 2016). He gives no numbers: these are chosen by feel.
      ride: { settle: 0.42, chop: 1, buffet: [0.15, 1.7] },
      approach: { speed: 80, pitch: 0.18, throttle: 0.45, fuel: 2500, angle: 0.227 },
    },
    look: {
      cg: 8.8, nozzle: { y: -0.015, core: 12.65, flame: 14.06, radius: 0.51, swing: 1.4 },
      lamps: { red: [5.32, 0.02, 10.35], white: [[1.14, 0, 15.53], [-1.14, 0, 15.53]] },
      glass: { color: 0x4a3416, opacity: 0.6, metalness: 0.6 },
      gear: { mainIn: 1.0, mainUp: 0.55, main: 1.5, noseUp: 0.8, nose: 1.5, noseFirst: true },
      eye: [0, 0.95, -5.6],
    },
  },
  // Published: empty 32,081 lb, internal fuel 14,700 lb, wing 500 sq ft, two engines of 13,000 / 22,000 lb, 7.5 g. Flown by a
  // journalist (Flight International): 8.1 degrees on approach at 121 to 132 kt, nose up at 120 kt, 225 degrees a second in roll,
  // 150 with bombs, 380 to 605 kt low down in 29 s, 35 degrees to the air held with ease, 12,500 ft/min without the burner.
  // One drag curve cannot give both that climb and those 29 s. The climb is what one feels, so it wins: 11,400 ft/min to 25,000 ft
  // without the burner against his 12,500, and 16 s for the sprint (his began at 430 kt, slowed down).
  f18: {
    // 6,000 a minute and 412 rounds (General Dynamics)
    gun: { rate: 100, rounds: 412, speed: 1050, port: [0, 0.34, -9.1] },
    id: 'f18', name: 'F/A-18E', approach: [113, 127], rotate: 122, sound: { whine: 0.9, tone: 0.88, roar: 1.35, idle: 0.1, fan: 0.9 },
    flight: {
      engines: 2, dryMass: 14_552, fuel: 6668, startFuel: 4500, wingArea: 46.5, wingSpan: 13.6, dryThrust: 116_000, burnerThrust: 196_000, burn: [0.2, 2.45, 7.1],
      liftSlope: 3.6, vortexLift: 0.9, flapLift: 0.75, drag: 0.0265, liftDrag: 0.155, waveDrag: 0.055, dragRise: 0.84, brakeDrag: 0.06, gearSpeed: 128.6, flapSpeed: [123, 190],
      topSpeed: 401, soft: 3, hard: 7.5, tail: 0.27,
      feet: { main: 1.13, side: 1.56, nose: -4.54, tail: [6.3, 0.51] },
      maxAlpha: 0.61, maxLoad: 7.5, minLoad: -3, roll: [2.2, 1.73], answer: [0.18, 0.2],
      // Chosen by feel: a heavy jet, whose tail stands in the air that breaks from the wing's leading edge
      ride: { settle: 0.48, chop: 0.95, buffet: [0.18, 1.3] }, approach: { speed: 62.5, pitch: 0.07, throttle: 0.4, fuel: 2200, angle: 0.141 },
    },
    look: {
      cg: 10.6, nozzle: { x: 0.575, y: -0.03, core: 15.62, flame: 17.27, radius: 0.44, swing: 1.6 },
      lamps: { red: [6.62, 0.16, 11.9], white: [[1.41, 1.35, 15.1]] },
      glass: { color: 0x20262a, opacity: 0.38, metalness: 0.5 },
      gear: { mainIn: 0.55, mainUp: 0.35, main: -1.5, noseUp: 0.35, nose: 1.5, noseFirst: false },
      eye: [0, 1.12, -6.05],
    },
  },
};
