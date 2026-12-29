/** Everything that makes one aircraft different from another: size, weight, engine, limits and moving parts. */

export type PlaneId = 'f16' | 'f35';

export interface FlightSpec {
  /** kg, without fuel */
  dryMass: number;
  fuel: number;
  /** m2 and m */
  wingArea: number;
  wingSpan: number;
  /** Newtons at sea level, standing still */
  dryThrust: number;
  burnerThrust: number;
  /** kg/s at idle, added at full dry power, added at full burner */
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
  /** Highest angle to the air the computer allows, radians */
  maxAlpha: number;
  maxLoad: number;
  minLoad: number;
  /** Highest roll rate when slow and what speed adds to it, rad/s */
  roll: [number, number];
  /** Seconds the jet needs to answer the stick in roll and pitch */
  answer: [number, number];
  /** How the landing mission begins: m/s, nose angle, throttle and kg of fuel */
  approach: { speed: number; pitch: number; throttle: number; fuel: number };
}

export interface LookSpec {
  /** Metres from the nose to the centre of gravity */
  cg: number;
  nozzle: { y: number; core: number; flame: number; radius: number; swing: number };
  lamps: { red: [number, number, number]; white: [number, number, number][] };
  glass: { color: number; opacity: number; metalness: number };
  /** How far the wheels move in and up while they fold, and which way each leg swings */
  gear: { mainIn: number; mainUp: number; main: number; noseUp: number; nose: number };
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
  /** Against the first jet: pitch of the turbine's whine, pitch of the roar, loudness of the roar */
  sound: { whine: number; tone: number; roar: number };
  flight: FlightSpec;
  look: LookSpec;
}

export const PLANES: Record<PlaneId, Plane> = {
  f16: {
    id: 'f16', name: 'F-16', approach: [146, 180], rotate: 135, sound: { whine: 1, tone: 1, roar: 1 },
    flight: {
      dryMass: 9200, fuel: 3000, wingArea: 28, wingSpan: 9.6, dryThrust: 76_000, burnerThrust: 125_000, burn: [0.1, 0.9, 3.5],
      liftSlope: 3.7, vortexLift: 0.9, flapLift: 0.15, drag: 0.02, liftDrag: 0.125, waveDrag: 0.044, dragRise: 0.86, brakeDrag: 0.07,
      maxAlpha: 0.33, maxLoad: 9, minLoad: -3, roll: [2.2, 1.1], answer: [0.14, 0.2], approach: { speed: 82, pitch: 0.14, throttle: 0.4, fuel: 3000 },
    },
    look: {
      cg: 8, nozzle: { y: -0.035, core: 13.45, flame: 14.6, radius: 0.47, swing: 1 },
      lamps: { red: [4.63, 0.03, 9.6], white: [[0, 0.72, 14.39]] },
      glass: { color: 0x2a2410, opacity: 0.42, metalness: 0.55 },
      gear: { mainIn: 0.42, mainUp: 0.2, main: 1.5, noseUp: 0.3, nose: -1.5 },
      eye: [0, 1.05, -3.6],
    },
  },
  // Published: empty 29,300 lb, internal fuel 18,250 lb, wing 460 sq ft, span 35 ft, engine 25,000 / 40,000 lb, 9 g, Mach 1.6
  // (Lockheed Martin Fast Facts, 2020); 4.6 g sustained turn and 50,000 ft (DOT&E report, 2012). Drag is fitted to those.
  f35: {
    id: 'f35', name: 'F-35A', approach: [130, 165], rotate: 140, sound: { whine: 0.8, tone: 0.82, roar: 1.18 },
    flight: {
      dryMass: 13_290, fuel: 5000, wingArea: 42.7, wingSpan: 10.7, dryThrust: 105_000, burnerThrust: 168_000, burn: [0.15, 1.3, 5],
      liftSlope: 3.5, vortexLift: 0.8, flapLift: 0.16, drag: 0.021, liftDrag: 0.25, waveDrag: 0.051, dragRise: 0.86, brakeDrag: 0.05,
      maxAlpha: 0.5, maxLoad: 9, minLoad: -3, roll: [1.9, 0.8], answer: [0.18, 0.24], approach: { speed: 76, pitch: 0.17, throttle: 0.4, fuel: 2500 },
    },
    look: {
      cg: 8.1, nozzle: { y: -0.015, core: 13.2, flame: 14.35, radius: 0.5, swing: 0.8 },
      lamps: { red: [5.32, 0.02, 9.3], white: [[1.27, 0, 15.03], [-1.27, 0, 15.03]] },
      glass: { color: 0x1c1a14, opacity: 0.5, metalness: 0.6 },
      gear: { mainIn: 1.0, mainUp: 0.55, main: -1.5, noseUp: 0.35, nose: 1.5 },
      eye: [0, 0.95, -3.45],
    },
  },
};
