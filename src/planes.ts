/** Everything that makes one aircraft different from another: size, weight, engine, limits and moving parts. */

export type PlaneId = 'f16' | 'f35' | 'f18' | 'f22';

export interface FlightSpec {
  /** Pulls itself away from the ground at the last moment. F-16: since 2014; F-35: since 2019 (Lockheed Martin). The F-22 only has a set height instead, left out here; nothing found for the F/A-18E */
  guard?: boolean;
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
  /** How far the leading edge can go down, and how far the computer lowers the trailing edge by itself in a turn, in radians */
  lead: number; trail: number;
  /** How far the flaps hang at full, radians; twenty degrees where nothing is given */
  droop?: number;
  /** Drag at rest, drag due to lift, and the wall near the speed of sound */
  drag: number;
  liftDrag: number;
  waveDrag: number;
  /** Mach number where that wall begins */
  dragRise: number;
  /** How quickly that wall sinks again beyond the speed of sound; 0.6 unless the jet is made to cruise there */
  waveFall?: number;
  /** Extra dry thrust high up beyond the speed of sound, for engines that need no burner there: a share at Mach 1.5 and more */
  cruise?: number;
  /** What speed gives back to the burner's thrust: near the ground, and more of it in thin air (0.17 and 1.1 if not said) */
  ram?: [low: number, high: number];
  /** How much the pedals do at high angles to the air, against low ones; 1.8 if not said */
  pedal?: number;
  /**
   * Radians a second that the pedals swing the nose round while the jet falls with its nose held far up. The F-35 of the air shows makes 360 to
   * 630 degrees between about 4,500 and 2,500 feet (its flight profile at the FAA), some 30 degrees a second; the F-22 is a guess.
   */
  cone?: number;
  /** What part of that the pedals give without the stick; all of it if not said */
  alone?: number;
  /** Its nozzles swing up and down with the stick, so it turns its nose without any air over the tail */
  steered?: boolean;
  brakeDrag: number;
  /** Drag of the surfaces that turn against the wind by themselves once the wheels carry the jet, if it has that */
  dump?: number;
  /** Fastest speed for the wheels, and where the flaps begin and finish folding by themselves; m/s as shown on the instruments */
  gearSpeed: number;
  flapSpeed: [number, number];
  /** Fastest speed the airframe is built for, m/s as shown on the instruments */
  topSpeed: number;
  /** The least speed in knots that the air pressure tubes can measure and the figures show: standing still the F/A-18 says 48 (forum.dcs.world/topic/279662). */
  leastShown?: number;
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
   * stick is free. `settle`: seconds in which the wing takes the load it is asked for; `hold`: how much longer it takes to give a gentle load back, so that the nose stays where the thumb leaves it; `chop`: how much uneven air moves the jet;
   * `buffet`: the angle to the air, radians, at which it begins to shake, and how hard it shakes against the others.
   */
  ride?: { settle: number; hold: number; chop: number; buffet: [number, number] };
  /** How the landing mission begins: m/s, nose angle, throttle and kg of fuel */
  approach: { speed: number; pitch: number; throttle: number; fuel: number; /** Angle to the air that the bracket marks, radians */ angle: number };
}

export interface LookSpec {
  /** Metres from the nose to the centre of gravity */
  cg: number;
  /** Ailerons that hang as low as the flaps, and rudders turned inwards on the wheels, radians */
  toe?: number;
  /** With the wheels out only the rudders brake, the wing stays as it is */
  finsBrake?: boolean;
  /** How far the wing tips rise for each g, m */
  flex: number;
  /** x: with two engines, how far each stands from the middle */
  nozzle: { x?: number; y: number; core: number; flame: number; radius: number; swing: number; /** A flat mouth that steers up and down: half its width and height where the flame leaves */ flat?: [number, number] };
  lamps: { red: [number, number, number]; white: [number, number, number][] };
  /** The wing from above, metres: x, front and back edge behind the nose at its root, then at its tip */
  wing: [number, number, number, number, number, number];
  glass: { color: number; opacity: number; metalness: number };
  /** How far the wheels move in and up while they fold, and which way each leg swings */
  gear: { mainIn: number; mainUp: number; main: number; noseUp: number; nose: number; noseFirst: boolean; /** `main` swings the legs out to the side instead of along the jet */ aside?: boolean };
  /** Half the side of the square that the jet's outline on the ground needs, metres; 9 unless it is a long one */
  reach?: number;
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
  sound: { whine: number; tone: number; roar: number; idle: number; fan: number; /** Whose tone for the angle of attack it has */ horn?: 'f16' | 'f18' };
  /** Rounds a second, how many it holds, their speed in m/s, and where they leave the jet, in its own axes */
  /** `recoil`: mean push backwards while it fires, N: M61A1 3,200 lb at 6,000 a minute, GAU-22/A 3,700 lb (General Dynamics data sheets) */
  gun: { rate: number; recoil: number; rounds: number; speed: number; port: [number, number, number]; door?: boolean };
  flight: FlightSpec;
  look: LookSpec;
}

export const PLANES: Record<PlaneId, Plane> = {
  f16: {
    // 6,000 a minute and 511 rounds (General Dynamics)
    gun: { rate: 100, recoil: 14_200, rounds: 511, speed: 1050, port: [-1.05, 0.38, -2.9] },
    id: 'f16', name: 'F-16', approach: [148, 174], rotate: 135, sound: { whine: 1, tone: 1, roar: 1, idle: 0, fan: 1, horn: 'f16' },
    flight: {
      guard: true, dryMass: 9200, fuel: 3000, startFuel: 3000, wingArea: 28, wingSpan: 9.6, dryThrust: 76_000, burnerThrust: 125_000, burn: [0.12, 1.71, 5.3],
      liftSlope: 3.7, vortexLift: 0.45, lead: 0.436, trail: 0, flapLift: 0.05, drag: 0.02, liftDrag: 0.125, waveDrag: 0.044, dragRise: 0.86, brakeDrag: 0.07, gearSpeed: 154, flapSpeed: [123, 190],
      topSpeed: 411, soft: 0.8, hard: 6, tail: 0.262,
      feet: { main: 1.6, side: 1.18, nose: -1.9, tail: [6.9, 0.53] },
      pedal: 0.4, maxAlpha: 0.42, maxLoad: 9, minLoad: -3, roll: [2.6, 1.6], answer: [0.14, 0.2],
      // The lighter jet is thrown about more by uneven air, and "hardly shakes at all" when pulled hard (the same F-35 pilot, who flew it for 2,200 hours).
      ride: { settle: 0.48, hold: 2.6, chop: 1, buffet: [0.24, 0.6] }, approach: { speed: 85, pitch: 0.14, throttle: 0.33, fuel: 3000, angle: 0.196 },
    },
    look: {
      cg: 8, flex: 0.022, nozzle: { y: -0.035, core: 13.45, flame: 14.88, radius: 0.47, swing: 1.5 },
      wing: [1.05, 6.55, 10.76, 4.62, 9.55, 10.76], lamps: { red: [4.63, 0.03, 9.6], white: [[0, 0.72, 14.39]] },
      glass: { color: 0x2a2410, opacity: 0.42, metalness: 0.55 },
      gear: { mainIn: 0.42, mainUp: 0.2, main: 1.5, noseUp: 0.3, nose: -1.5, noseFirst: false },
      eye: [0, 1.05, -3.6],
    },
  },
  // Published: empty 29,300 lb, internal fuel 18,250 lb, wing 460 sq ft, span 35 ft, engine 25,000 / 40,000 lb, 9 g, Mach 1.6
  // (Lockheed Martin Fast Facts, 2020); 4.6 g sustained turn and 50,000 ft (DOT&E report, 2012). Drag is fitted to those.
  // 0.8 to 1.2 Mach in 63.9 s at 30,000 ft, armed (Osley to the Australian parliament, 2013, read in a blog); the weight, 19.75 t, is that blog's guess.
  // About 152 kt at 13 degrees on approach (Air & Space Forces, on the 2020 Eglin accident); 50 degrees angle limit (Edwards AFB).
  f35: {
    // 3,300 a minute and 180 rounds (The War Zone, 2024)
    gun: { rate: 55, recoil: 16_500, rounds: 180, speed: 1040, port: [-1.12, 0.5, -3.8], door: true },
    id: 'f35', name: 'F-35A', approach: [141, 163], rotate: 150, sound: { whine: 0.72, tone: 0.75, roar: 1.45, idle: 0.14, fan: 0.6 },
    flight: {
      guard: true, dryMass: 13_290, fuel: 8278, startFuel: 4200, wingArea: 42.7, wingSpan: 10.7, dryThrust: 105_000, burnerThrust: 168_000, burn: [0.15, 2.64, 7.05],
      liftSlope: 2.9, vortexLift: 0.3, lead: 0.52, trail: 0.17, flapLift: 0.03, drag: 0.02, liftDrag: 0.215, waveDrag: 0.0595, waveFall: 1, dragRise: 0.86, dump: 0.06, brakeDrag: 0.05, gearSpeed: 154, flapSpeed: [123, 190],
      topSpeed: 360, soft: 0.8, hard: 6, tail: 0.3,
      feet: { main: 1.15, side: 2.04, nose: -4.7, tail: [6.8, 0.2] },
      pedal: 2.4, cone: 0.52, maxAlpha: 0.87, maxLoad: 9, minLoad: -3, roll: [1.9, 0.8], answer: [0.18, 0.16],
      // It answers the stick at once, "not delayed like the F-16", and shakes "quite a bit" when pulled hard, from moderate angles on
      // (a Norwegian F-35 pilot, The Aviationist, 2016). He gives no numbers: these are chosen by feel.
      ride: { settle: 0.42, hold: 4.5, chop: 1, buffet: [0.15, 1.7] },
      approach: { speed: 80, pitch: 0.18, throttle: 0.45, fuel: 2500, angle: 0.227 },
    },
    look: {
      cg: 8.8, flex: 0.03, nozzle: { y: -0.015, core: 12.65, flame: 14.06, radius: 0.51, swing: 1.4 },
      wing: [1.4, 7.38, 12.48, 5.25, 9.95, 11.53], lamps: { red: [5.32, 0.02, 10.35], white: [[1.14, 0, 15.53], [-1.14, 0, 15.53]] },
      glass: { color: 0x4a3416, opacity: 0.6, metalness: 0.6 },
      gear: { mainIn: 1.0, mainUp: 0.55, main: 1.5, noseUp: 0.8, nose: 1.5, noseFirst: true },
      eye: [0, 0.95, -5.6],
    },
  },
  // Published: empty 32,081 lb, internal fuel 14,700 lb, wing 500 sq ft, two engines of 13,000 / 22,000 lb, 7.5 g. Flown by a
  // journalist (Flight International): 8.1 degrees on approach at 121 to 132 kt, nose up at 120 kt, 225 degrees a second in roll,
  // 150 with bombs, 380 to 605 kt low down in 29 s, 35 degrees to the air held to within one at 105 kt, sinking 6,000 ft/min; stick held back it settles at 48 degrees and 70 kt;
  // light shaking from 17 degrees; 180 degrees round on the pedals in 25 s; 12,500 ft/min without the burner.
  // Flaps and ailerons hang 30 degrees at half and 40 at full; on the wheels the rudders stand 40 degrees inwards, straight again at 12
  // degrees to the air (the Navy's manual A1-F18EA-NFM-000, as quoted in the Infinite Flight forum; the manual itself was not read).
  // Wing tips: nearly 16 in. up in NASA's loads test of an F/A-18A wing at up to 70% of its limit (ntrs.nasa.gov/citations/20020063604): about 8 cm
  // for each g, a little less here for the later wing. The other three jets are chosen: stiffer and shorter wings, not published.
  // Speed is fitted to the reports of the US Government Accountability Office (NSIAD-96-98, NSIAD-00-158), 60% fuel: 0.8 to 1.2 Mach in
  // 65 s at 35,000 ft and 50 s at 20,000, 0.8 to 1.08 in 53 s at 5,000, 0.8 to 1.6 in 184 s, 648 ft/s to spare at Mach 0.9 and 10,000 ft.
  f18: {
    // 6,000 a minute and 412 rounds (General Dynamics)
    gun: { rate: 100, recoil: 14_200, rounds: 412, speed: 1050, port: [0, 0.34, -9.1] },
    id: 'f18', name: 'F/A-18E', approach: [113, 127], rotate: 122, sound: { whine: 0.9, tone: 0.88, roar: 1.35, idle: 0.1, fan: 0.9, horn: 'f18' },
    flight: {
      engines: 2, dryMass: 14_552, fuel: 6668, startFuel: 4500, wingArea: 46.5, wingSpan: 13.6, dryThrust: 116_000, burnerThrust: 196_000, burn: [0.2, 2.45, 7.1],
      liftSlope: 3.6, vortexLift: 0.9, lead: 0.593, trail: 0.2, droop: 0.7, flapLift: 0.75, drag: 0.0244, liftDrag: 0.155, waveDrag: 0.0502, waveFall: 2.08, ram: [0.334, 0.463], dragRise: 0.829, dump: 0.2, brakeDrag: 0.06, gearSpeed: 128.6, flapSpeed: [123, 190],
      leastShown: 48, topSpeed: 401, soft: 3, hard: 7.5, tail: 0.27,
      feet: { main: 1.13, side: 1.56, nose: -4.54, tail: [6.3, 0.51] },
      // Nose high and slow, the pedals alone take 25 s for half a circle (above), but stick and pedal to one side together swing it right round,
      // above about 25 degrees to the air and below 210 kt (pilots in the DCS forum, from the jet's manual, which was not read). How fast that goes
      // and what the stick alone does there is not published: by judgement.
      pedal: 0.9, cone: 0.46, alone: 0.27, maxAlpha: 0.84, maxLoad: 7.5, minLoad: -3, roll: [2.2, 1.73], answer: [0.18, 0.2],
      // Chosen by feel: a heavy jet, whose tail stands in the air that breaks from the wing's leading edge
      ride: { settle: 0.48, hold: 2.6, chop: 0.95, buffet: [0.28, 1.1] }, approach: { speed: 62.5, pitch: 0.092, throttle: 0.44, fuel: 2200, angle: 0.141 },
    },
    look: {
      cg: 10.6, flex: 0.065, toe: 0.7, nozzle: { x: 0.575, y: -0.03, core: 15.62, flame: 17.27, radius: 0.44, swing: 1.6 },
      wing: [1.4, 8.96, 13.49, 6.36, 11.59, 13.39], lamps: { red: [6.62, 0.16, 11.9], white: [[1.41, 1.35, 15.1]] },
      glass: { color: 0x20262a, opacity: 0.38, metalness: 0.5 },
      gear: { mainIn: 0.55, mainUp: 0.35, main: -1.5, noseUp: 0.35, nose: 1.5, noseFirst: false },
      eye: [0, 1.12, -6.05],
    },
  },
  // Published: empty 43,340 lb, internal fuel 18,000 lb, wing 840 sq ft, two engines of 26,000 / 35,000 lb, +9 / -3 g, Mach 1.76
  // without the burner, about 2 with it, 800 kt low down, trimmed beyond 60 degrees to the air, 480 rounds (Wikipedia; US Air Force).
  // Lift slope from the Virginia Tech study (2005); 12 degrees to the air and flaps at 35 on approach; as a brake the
  // ailerons rise, the flaps drop and the rudders turn outwards, with the wheels out the rudders alone (F-22 test programme paper, FAS).
  // Not published, so chosen: fuel burn, roll rate, speed on approach, limits of wheels and flaps.
  f22: {
    // 6,000 a minute and 480 rounds
    gun: { rate: 100, recoil: 14_200, rounds: 480, speed: 1050, port: [1.5, 0.24, -3.9] },
    id: 'f22', name: 'F-22A', approach: [126, 146], rotate: 128, sound: { whine: 0.78, tone: 0.72, roar: 1.6, idle: 0.14, fan: 0.65 },
    flight: {
      engines: 2, dryMass: 19_660, fuel: 8165, startFuel: 5400, wingArea: 78, wingSpan: 13.56, dryThrust: 231_000, burnerThrust: 311_000, burn: [0.22, 4.6, 11.5],
      liftSlope: 3.27, vortexLift: 0.4, lead: 0.52, trail: 0.12, droop: 0.61, flapLift: 0.03, drag: 0.0165, liftDrag: 0.16, waveDrag: 0.043, waveFall: 1.2, cruise: 0.9, dragRise: 0.88, dump: 0.07, brakeDrag: 0.055, gearSpeed: 154, flapSpeed: [123, 190],
      topSpeed: 411, soft: 0.8, hard: 6, tail: 0.29,
      feet: { main: 0.95, side: 1.62, nose: -5.12, tail: [5.8, 0.45] },
      pedal: 2.4, cone: 0.65, steered: true, maxAlpha: 1.05, maxLoad: 9, minLoad: -3, roll: [2.1, 1.4], answer: [0.15, 0.15], ride: { settle: 0.4, hold: 2.6, chop: 0.8, buffet: [0.35, 1.2] }, approach: { speed: 70, pitch: 0.157, throttle: 0.28, fuel: 3000, angle: 0.209 },
    },
    look: {
      cg: 10.8, flex: 0.028, finsBrake: true, nozzle: { x: 0.675, y: -0.15, core: 15.1, flame: 16.62, radius: 0.47, swing: 0, flat: [0.49, 0.24] },
      wing: [1.95, 8.25, 14.8, 6.78, 12.64, 13.77], lamps: { red: [6.78, -0.36, 12.95], white: [[0, -0.12, 17.7]] },
      glass: { color: 0x4a3818, opacity: 0.5, metalness: 0.6 },
      gear: { mainIn: 0, mainUp: 0.42, main: 1.2, noseUp: 0.5, nose: 1.5, noseFirst: true, aside: true },
      eye: [0, 0.85, -6.85], reach: 11.5,
    },
  },
};
