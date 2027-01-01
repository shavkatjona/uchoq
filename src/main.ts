import { pounds, range as apart } from './ui/units';
import { Others } from './others';
import { reach } from './sim/reach';
import './style.css';
import './hangar.css';
import {
  ACESFilmicToneMapping, CircleGeometry, Color, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial, PCFShadowMap, PMREMGenerator, PerspectiveCamera, Quaternion,
  Matrix4, Scene, Vector3, WebGLRenderer, type MeshStandardMaterial,
  type Light, type Object3D,
} from 'three';
import { LEAN, loadAssets, loadJet, loadWinter, sharpenAll, type Assets, type JetFiles } from './assets';
import { Sound } from './audio';
import { Heard } from './heard';
import { CLASSIC, HOOD, createCockpit, type View } from './jet/cockpit';
import { classicPanel } from './jet/gauges';
import { createInside, FLOOD, ahead as hidden } from './jet/inside';
import { createJet, CUT } from './jet/model';
import { readings } from './jet/readings';
import { HORNET, clean, hornetPanel } from './jet/hornet';
import { RAPTOR, raptorPanel } from './jet/raptor';
import { PANORAMA, panoramaPanel } from './jet/panorama';
import { touch } from './jet/touch';
import { DAYLIGHT, exposure } from './world/nightsight';
import { createVapour } from './jet/vapour';
import { PLANES, type PlaneId } from './planes';
import { FEED, FEET, Flight, KNOTS, clamp, scoreLanding, type CrashReason, type LandingScore, type Touchdown } from './sim/flight';
import { RUNWAY, drawnHeight, groundHeight, setRelief } from './sim/terrain-height';
import { Tape, createCameras, cut, find, hold, lengthOf, type Pose, type Shot } from './film';
import { hand, makeMovie, muxing } from './movie';
import { Radio } from './radio';
import { Route, homeward, vacated } from './sim/field';
import { outdated } from './files';
import { cloud, guide, inTelegram, onBack, startTelegram, tg, tgPhone, thump, weakPhone } from './telegram';
import { createKeeper } from './keep';
import { en, join, put, say, speakIn, spokenIn, uz, type Lang } from './words';
import { hint, turned as hasTurned, type Mission } from './ui/coach';
import { createCanopy, createMist } from './ui/canopy';
import { createGlass } from './ui/glass';
import { createControls } from './ui/controls';
import { createFilmBar } from './ui/film';
import { worded, type Hands } from './ui/hands';
import { createHud } from './ui/hud';
import { PARTS, createLesson, partOf, type Step } from './ui/lesson';
import { SHOWN, Teacher } from './sim/teacher';
import { MISSIONS, createMenu, help, line, menuPictures, meter } from './ui/menu';
import { createDaily } from './ui/daily';
import { createMedals } from './ui/medals';
import { createStory } from './ui/story';
import { CHAPTERS, LINKS, PATIENCE, SEASONS, boast, endOf } from './story';
import { createMap, createScreens } from './ui/mfd';
import { plan } from './ui/plan';
import { createTrackPage, wayOf } from './ui/track';
import { Assist, Steady } from './sim/assist';
import { Guard } from './sim/guard';
import { Low } from './sim/low';
import { EARNED, TRIED } from './sim/rank';
import { createPace } from './pace';
import { CROSS, gliding, isTrial, type Trial } from './sim/trial';
import { createSight } from './ui/sight';
import { Pilot, wobble } from './sim/pilot';
import { PACE, RANGE, Range } from './sim/range';
import { along, grade, type Graded } from './sim/grade';
import { middle } from './sim/gorge';
import { Strike, pathHeight, type Lost } from './sim/strike';
import { MEET, Meet } from './sim/meet';
import { RACE, Race, type Best } from './sim/race';
import { createBalloons } from './world/balloons';
import { createBlast } from './world/blast';
import { createGunfire, createSmoke } from './world/gunfire';
import { createAirport } from './world/airport';
import { BEARING, LID, SUN_COLOR, SUN_DIR, WEATHER, WEATHERS, emerge, inDeck, lampBy, setWeather, type Weather } from './world/air';
import { createHangar } from './world/hangar';
import { CLOUDS, createClouds, createSky, inCloud } from './world/sky';
import { createMeetScene } from './world/meet';
import { larger } from './world/apart';
import { createRaceScene } from './world/race';
import { createStrikeScene } from './world/strike';
import { Wakes } from './sim/wake';
import { DUEL, Duel, type Foe } from './sim/duel';
import { createDuelScene } from './world/duel';
import { contacts, createTactical } from './ui/tactical';
import { photos } from './ui/chart';
import { createFlareScene } from './world/flares';
import { createStorm } from './world/storm';
import { createSpeed } from './world/speed';
import { createTarget } from './world/target';
import { createTerrain, THRIFT } from './world/terrain';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
startTelegram();

/** From index.html: runs before this code is here, shows the share that has arrived and says when the game cannot open */
declare const opening: { at(share: number): void; ready(): void; broken(title: string, say: string, copy: boolean): void };

const stage = $('stage');
// The glass and the signs of the airfield are painted with these letters; no page on the way there asks the browser for them.
for (const face of ['700 20px Sofia', '500 20px Narrow', '600 20px Narrow', '500 20px "Barlow Semi Condensed"', '700 20px "Barlow Semi Condensed"']) void document.fonts?.load(face).catch(() => { /* another narrow face stands in */ });
const renderer = new WebGLRenderer({ canvas: $<HTMLCanvasElement>('view'), antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = DAYLIGHT;
renderer.autoClear = false;

renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;

/** Choices of this visit, for browsers that keep nothing */
const chose = new Map<string, string>();
const saved = (key: string) => { try { return localStorage.getItem(key) ?? chose.get(key) ?? null; } catch { return chose.get(key) ?? null; } };
const note = (key: string, value: string) => { chose.set(key, value); try { localStorage.setItem(key, value); } catch { /* private mode */ } };
/** Records and choices go to the player's store at Telegram as well. What belongs to this phone alone stays on it. */
const keeper = cloud && createKeeper(cloud, { get: saved, set: note }), LOCAL = ['pin-asked', 'landing-by', 'sideways', 'muted', 'short'];
const save = (key: string, value: string) => { note(key, value); if (!LOCAL.includes(key)) keeper?.saved(key); };
if (keeper) {
  let had: string[] = [];
  try { had = Object.keys(localStorage).filter((k) => /^(best-|seen-|xp$|rank$|daily$|story$|medals$|learnt$|lesson-part$|stick$|easy$|lang$)/.test(k)); } catch { /* private mode */ }
  // The records come before the menu is drawn; a slow answer is not waited for and is seen on the next visit to the menu.
  await Promise.race([keeper.restore(had), new Promise((done) => setTimeout(done, 1500))]);
}

// Uzbek, until the player has chosen English in the settings
speakIn(saved('lang') === 'en' ? 'en' : 'uz');

const chosen = saved('plane'), first: PlaneId = chosen === 'f35' || chosen === 'f18' || chosen === 'f22' ? chosen : 'f16';

/** A newer version of the game has replaced this one on the server while the page stood open. */
const renewed = () => opening.broken("A new version of the game is out [O'yinning yangi versiyasi chiqdi]", 'Reopen the game to continue. Your progress is saved. [Davom etish uchun qayta oching. Natijalaringiz saqlangan.]', false);

async function load(): Promise<[Assets, JetFiles]> {
  const progress = (p: number) => opening.at(p);
  for (;;) {
    try {
      let land = 0, jet = 0;
      const all = () => progress(land * 0.85 + jet);
      return await Promise.all([loadAssets((p) => { land = p; all(); }), loadJet(first).then((j) => { jet = 0.15; all(); return j; })]);
    } catch (e) {
      console.error(e);
      if (outdated.yes) { renewed(); await new Promise(() => { /* only a new page helps */ }); }
      put($('load-text'), "Couldn't load. Check your connection and try again [Yuklab bo'lmadi. Internetni tekshirib, qayta urining]");
      $('load-text').hidden = false;
      $('retry').hidden = false;
      await new Promise((done) => $('retry').addEventListener('click', done, { once: true }));
      $('retry').hidden = true;
      $('load-text').hidden = true;
    }
  }
}
/** The phone ran out of memory with the game open less than two weeks ago, or says itself that it has little. */
LEAN.on = weakPhone || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 2 || Date.now() - Number(saved('short') ?? 0) < 14 * 864e5;
const [assets, firstJet] = await load(), slowNet = performance.now() > 2500;
const lone = setRelief(assets.world);
/** The game opens with small copies of the big pictures; this is when the real ones are all in their place. On slow internet the menu's pictures go first. */
const sharp = (slowNet ? menuPictures() : Promise.resolve()).then(() => sharpenAll(assets)), soon = (ms: number) => Promise.race([sharp, new Promise((done) => setTimeout(done, ms))]);

const world = new Scene();
const sun = new DirectionalLight(SUN_COLOR, 3.1);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 10, far: 70 });
sun.shadow.normalBias = 0.04;
const dome = new HemisphereLight(0xa9c6ee, 0x68655c, 1.0);
world.add(sun, sun.target, dome);
photos.mid = assets.mid; photos.far = assets.far;
const sky = createSky(assets.detail, assets.far), clouds = createClouds(assets.clouds), rush = createSpeed(), land = createTerrain(assets, lone), airport = createAirport(assets, renderer);
const vapour = createVapour(assets.detail), target = createTarget();
world.add(target.group);
world.onBeforeRender = (_r, _s, by) => { if (by === eye) airport.mirror(world, eye, craft.jet.group); };
world.add(sky, land.group, airport.group, clouds.mesh, rush.group, vapour.group);
/** What the F-16's radar may find */
const found = () => mission === 'range' ? range.balloons.map((b) => b.at) : contacts.map((c) => c.at);
const range = new Range(groundHeight), smoke = createSmoke(), gunfire = createGunfire(smoke), balloons = createBalloons(smoke);
world.add(smoke.points, gunfire.group);
const strike = new Strike(), ground = createStrikeScene(smoke), decoys = createFlareScene(), duel = new Duel(groundHeight), rivals = createDuelScene(decoys, assets.detail);
const low = new Low(), assist = new Assist(), steady = new Steady(), guard = new Guard(), apart_ = { right: 0, up: 0 };
const race = new Race(), course3 = createRaceScene(), meet = new Meet(), big = createMeetScene();
/** Modes in the winter gorge, and modes beside a big aircraft */
const canyon = (m: Mission) => m === 'strike' || m === 'race', beside = (m: Mission): m is 'escort' | 'refuel' => m === 'escort' || m === 'refuel';
const bestRace = (): Best | null => { try { const b = JSON.parse(saved('best-race') ?? 'null') as Best | null; return b && b.at?.length === RACE.rings && b.way?.length ? b : null; } catch { return null; } };
/** Lightning in the rain, for eyes that can bear it */
const storm = createStorm((far) => sound.thunder(far)); world.add(storm.mesh);
world.add(course3.group, big.group, balloons.group, ground.group, decoys.group, rivals.group);

// The jet's metal mirrors the same sky.
let mirror = new PMREMGenerator(renderer); const skyOnly = new Scene();
const floor = new Mesh(new CircleGeometry(4000, 32).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0x9a947c }));
floor.position.y = -60;
skyOnly.add(createSky(assets.detail, assets.far), floor);
let reflections = mirror.fromScene(skyOnly, 0, 0.1, 5000).texture;
/** One mirrored sky for each kind of weather, made when it is first needed */
const mirrored = new Map<Weather, typeof reflections>([['clear', reflections]]);
const eye = new PerspectiveCamera(60, 1, 3, 130_000);
const hud = createHud($<HTMLCanvasElement>('hud'));
const sound = new Sound();
/** What the jet did in this flight, for the film */
const record = new Tape();
const radio = new Radio((from, length, clear) => { sound.speak(from, length, clear); if (mode === 'flying') record.notes.push({ t: elapsed, kind: 'speak', from, length, clear }); }, () => sound.hush());
const glass = createGlass($('cockpit')), canopy = createCanopy($('tubes')), haze = createMist();
/** Where the jet stands while the menu is open */
const hall = createHangar(renderer);
const flight = new Flight(), pilot = new Pilot(), sight = createSight($('hud'));

/** Outside shape, cockpit and screens of one aircraft. */
function assemble(id: PlaneId, files: JetFiles) {
  const jet = createJet(files, PLANES[id].look, PLANES[id].gun);
  jet.group.traverse((o) => {
    const m = (o as Mesh).material as MeshStandardMaterial | undefined;
    if (m?.isMeshStandardMaterial) { m.envMap = reflections; m.envMapIntensity = 0.8; }
  });
  const room = createInside(id, PLANES[id].look.eye, reflections); jet.group.add(room);
  if (id === 'f35') {
    const map = createTactical();
    return { plane: PLANES[id], jet, room, files, screens: map, cockpit: createCockpit(files.panel, PANORAMA, panoramaPanel(map)) };
  }
  if (id === 'f18') {
    const map = createMap(320, 320);
    return { plane: PLANES[id], jet, room, files, screens: map, cockpit: createCockpit(files.panel, HORNET, hornetPanel(map.canvas)) };
  }
  if (id === 'f22') {
    const map = createMap(320, 320);
    return { plane: PLANES[id], jet, room, files, screens: map, cockpit: createCockpit(files.panel, RAPTOR, raptorPanel(map.canvas)) };
  }
  const screens = createScreens();
  return { plane: PLANES[id], jet, room, files, screens, cockpit: createCockpit(files.panel, CLASSIC, classicPanel(screens.left, screens.right)) };
}
/** The jet that leads the way in the gorge mission: the same shape, moved along its path instead of flown */
let leader: ReturnType<typeof createJet> | null = null;
const mist = createVapour(assets.detail); // what the leader's wings draw into the damp air of the gorge
const leading = new Flight(); leading.startInAir(1000, 230, 0.8); leading.gear = 0; leading.rpm = 0.85;
function bringLeader() {
  if (!leader) {
    leader = createJet(craft.files, craft.plane.look); leading.spec = craft.plane.flight;
    leader.group.traverse((o) => { const m = (o as Mesh).material as MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial) { m.envMap = reflections; m.envMapIntensity = 0.8; } });
    mist.fit(craft.plane.look); leader.group.add(mist.onJet); world.add(leader.group, mist.group);
  }
  leader.group.visible = mist.group.visible = true; mist.clear();
}

/** Weather is chosen for the flights over the valley; the fights and the lesson keep the clear noon they were drawn for. */
let weather: Weather = 'clear';
const AIRY: Mission[] = ['takeoff', 'landing', 'free', 'range'];
/** The chapter of the story that is flown, or -1. It brings its own weather and its own kind of landing. */
let chapter = -1;
const picked = (m: Mission): Weather => { if (chapter >= 0) return CHAPTERS[chapter].weather ?? 'clear'; const w = saved('weather'); return AIRY.includes(m) && WEATHERS.includes(w as Weather) && !(m === 'range' && (w === 'night' || w === 'fog')) ? w as Weather : 'clear'; };
/** Strength of the sun, the sky's light from above and from below, its strength, and the ground that the metal mirrors */
const LIGHT: Record<Weather, [number, number, number, number, number]> = {
  clear: [3.1, 0xa9c6ee, 0x68655c, 1, 0x9a947c], dawn: [2.3, 0x8f8fb4, 0x5c463c, 0.72, 0x55463c], rain: [0.25, 0x9aa6b2, 0x4c4f50, 0.85, 0x4a4b45],
  night: [0.17, 0x4a5f92, 0x2a241c, 0.10, 0x050506], fog: [0.7, 0xc6ced6, 0x8a8c8a, 1.05, 0x8d9296],
};
/** Light on the jet, some of the way from one weather's to another's */
const tint = new Color();
function lightUp(w: Weather, to: Weather, k: number) {
  const a = LIGHT[w], b = LIGHT[to];
  sun.color.copy(SUN_COLOR); sun.intensity = a[0] + (b[0] - a[0]) * k; sun.shadow.intensity = w === 'rain' ? k : 1;
  dome.color.set(a[1]).lerp(tint.set(b[1]), k); dome.groundColor.set(a[2]).lerp(tint.set(b[2]), k); dome.intensity = a[3] + (b[3] - a[3]) * k;
}
/** Out of the rain into the sun: above the cloud the light, the metal and the sky are those of a clear day. */
let risen = 0;
function rise() {
  const k = emerge(eye.position.y);
  if (weather !== 'rain' || k === risen) return;
  lightUp('rain', 'clear', k); if (k > 0.5 !== risen > 0.5) reflect(k > 0.5 ? 'clear' : 'rain');
  risen = k;
}
function change(w: Weather) {
  if (w === weather) return;
  unseen = true; weather = w; setWeather(w);
  floor.material.color.set(LIGHT[w][4]); lightUp(w, w, 0); sun.castShadow = w !== 'fog'; risen = 0;
  land.night(w === 'night');
  airport.sun();
  if (!mirrored.has(w)) mirrored.set(w, mirror.fromScene(skyOnly, 0, 0.1, 5000).texture);
  reflect(w);
}
/** The metal mirrors the sky of this weather. */
function reflect(w: Weather) {
  const next = mirrored.get(w)!; if (next === reflections) return;
  const old = reflections; reflections = next;
  const swap = (o: object) => { const m = (o as Mesh).material as MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial && m.envMap === old) m.envMap = reflections; };
  world.traverse(swap); for (const h of hangar.values()) h.jet.group.traverse(swap);
}

type Hangar = ReturnType<typeof assemble>;
const hangar = new Map<PlaneId, Hangar>([[first, assemble(first, firstJet)]]);
let craft: Hangar = hangar.get(first)!;

/** Puts an aircraft on the runway in place of the current one. */
function board(next: Hangar) {
  hall.give(reflections);
  world.remove(craft.jet.group, craft.jet.shadow.quad);
  craft = next; unseen = true;
  world.add(craft.jet.group, craft.jet.shadow.quad);
  craft.jet.group.add(vapour.onJet);
  vapour.fit(craft.plane.look);
  flight.spec = craft.plane.flight;
}
/** Files on their way or already here, so that a jet is never fetched twice */
const coming = new Map<PlaneId, Promise<JetFiles>>();
function fetchJet(id: PlaneId) {
  let files = coming.get(id);
  if (!files) { files = loadJet(id); coming.set(id, files); files.catch(() => coming.delete(id)); }
  return files;
}
let wanted = first;

/** Brings a jet out. False if it could not be fetched, or if the player has picked another or taken off meanwhile. */
async function choose(id: PlaneId) {
  wanted = id;
  let next = hangar.get(id);
  if (!next) { next = assemble(id, await fetchJet(id)); hangar.set(id, next); }
  if (wanted !== id || mode !== 'menu') return false;
  if (craft !== next) { board(next); flight.startOnRunway(); }
  return true;
}

type Mode = 'menu' | 'flying' | 'paused' | 'over';
let mode: Mode = 'menu';
let mission: Mission = 'takeoff';
/** Time to the next sound of a tail that drags along the runway */
let grind = 0;
let outside = false;
/** Outside, and the camera stands still while the jet passes it */
let passing = false;
const heardAt = new Heard(), others = new Others(), still = new Vector3();
/** The other jets in the air now */
const company = (): { pos: Vector3; vel: Vector3 }[] => mission === 'duel' ? [...duel.foes.filter((e) => e.life > 0), ...(duel.mate?.life > 0 ? [duel.mate] : [])] : beside(mission) ? [large] : [];
let elapsed = 0, clock = 0;
let width = 0, height = 0;
let ratio = Math.min(devicePixelRatio || 1, weakPhone ? 1 : 2);
let shake = 0;
let view!: View;
/** Wide: the layout for a phone held sideways. Turned: the game rotates itself, because the phone's screen did not. */
let wide = false, turned = false;
/** A computer: a mouse and a window with room for a wide cockpit. */
let desk = false;
const mouse = matchMedia('(hover: hover) and (pointer: fine)');
/** The view with the head straight ahead, and how far it is turned now */
let ahead!: View;
const head = { x: 0, y: 0 };
/** Further than the picture of the panel reaches the head turns for real: to the left and up, in radians. `aim` is the whole angle to the side. */
const gaze = { aim: 0, side: 0, up: 0, lean: 0, key: 0, /** How fast the head turns, radians a second */ pace: 0 };
/** Whether the world is drawn over the full height of the screen, because the panel has moved out of the way */
let tall = false;
let canvasHeight = 0, lastTop = 190;
let wasOnGround = true;

const controls = createControls(() => flight.controls, () => turned, () => mode === 'flying' && !taught && !(mission === 'learn' && lesson.still), nextView, () => {
  if (film) return; // Escape closes the film, and the game behind it stays as it was
  if (mode === 'flying') pause(); else if (mode === 'paused') resume();
}, () => mission === 'range' || mission === 'strike' || mission === 'duel', () => (flight.onGround ? null : flight.attitude().bank), () => flight.gear, () => (hands() === 'up' ? -1 : 1));

/** Cockpit, behind the jet, beside its way, and the cockpit again */
function nextView() {
  if (!outside) { outside = true; passing = false; } else if (!passing) { passing = true; post.left = 0; } else outside = passing = false;
  snap = true; sight.blink(0.7, 0.22); aim();
}

const hands = (): Hands => (saved('stick') === 'up' ? 'up' : 'down');
let sideways = saved('sideways') === '1';
/** The harder landing that is chosen in the menu. Each one, night and fog have a record of their own. */
const tried = (): Trial => { if (chapter >= 0) return CHAPTERS[chapter].trial ?? ''; const t = saved('trial'); return isTrial(t) ? t : ''; };
const bestKey = (id = craft.plane.id) => {
  const air = picked('landing'), more = tried() || (air === 'night' || air === 'fog' ? air : '');
  return `best-landing${id === 'f16' ? '' : `-${id}`}${more && `-${more}`}`;
};
const easy = () => saved('easy') === '1';
const store = {
  get sideways() { return sideways; },
  set sideways(on: boolean) { sideways = on; save('sideways', on ? '1' : '0'); },
  get best() { return Number(saved(bestKey())) || 0; },
  set best(x: number) { save(bestKey(), String(x)); },
};

/** Sideways the world fills the whole screen, twice as many pixels as above the panel. */
const sharpest = () => Math.min(devicePixelRatio || 1, wide ? 1.6 : 2);

function resize() {
  desk = mouse.matches && innerWidth >= 560 && innerWidth > innerHeight * 0.7;
  const upright = innerWidth < innerHeight && !desk;
  // Only the flight lies on its side. The hangar stands as the phone does, also at the next visit.
  turned = upright && store.sideways && mode !== 'menu';
  [width, height] = turned ? [innerHeight, innerWidth] : [innerWidth, innerHeight];
  wide = desk || width > height * 1.25;
  // Squarish windows get a view shaped like an upright phone.
  if (!wide) width = Math.min(width, Math.round(height * 0.62));
  ratio = Math.min(ratio, sharpest());
  stage.style.width = `${width}px`;
  stage.style.height = `${height}px`;
  stage.classList.toggle('wide', wide);
  stage.classList.toggle('desk', desk);
  stage.classList.toggle('turned', turned);
  for (const b of document.querySelectorAll<HTMLElement>('.turn')) { b.hidden = !upright; b.setAttribute(b.role === 'switch' ? 'aria-checked' : 'aria-pressed', String(upright && store.sideways)); }
  if (mode === 'menu') steps.refresh();
  hud.resize(width, height, Math.min(devicePixelRatio || 1, 2.5));
  if (film) { if (!bar.busy) screenFilm(); } else aim();
}

/** Into the flight and out of it: turns the picture if the player flies sideways on an upright phone. */
function face() { if (store.sideways && turned === (mode === 'menu')) resize(); }

/** 0 when slow, 1 near the speed of sound. */
const haste = () => clamp((flight.speed - 60) / 240, 0, 1);
let widened = 0, pull = 0, lastSpeed = 0;

/** The faster the jet, the wider the view: the edges, where the ground streams past, come into sight. */
function widen(dt: number) {
  if (mode !== 'flying') return;
  const push = clamp((flight.speed - lastSpeed) / Math.max(dt, 0.001), -12, 14);
  lastSpeed = flight.speed;
  if (snap) pull = 0; else pull += (push - pull) * Math.min(1, dt * 2.6);
  if (snap || !outside || Math.abs(haste() - widened) > 0.004) { widened = snap ? haste() : widened + (haste() - widened) * Math.min(1, dt * 1.2); if (!outside) turnHead(dt); lens(); }
}

/** Sets the camera's angle. The symbols use the same focal length, so they stay on the horizon. */
function lens() {
  const inside = mode !== 'menu' && !outside;
  if (inside) {
    // A push from behind presses the head back, brakes let it come forward.
    view.focal = view.lens * (0.92 - 0.17 * widened) * (1 - 0.0045 * pull);
    const { x, y } = view.boresight, h = canvasHeight;
    const full = 2 * Math.max(y, h - y), across = 2 * Math.max(x, width - x);
    eye.fov = 2 * Math.atan(full / 2 / view.focal) * 180 / Math.PI;
    eye.aspect = across / full;
    eye.setViewOffset(across, full, across / 2 - x, full / 2 - y, width, h);
  } else {
    eye.fov = mode === 'menu' ? (wide ? 30 : 44) : (wide ? 44 : 62) + 16 * widened;
    eye.updateProjectionMatrix();
  }
}

/** The pilot's head follows the finger, leans into turns and sinks under load. */
function turnHead(dt: number) {
  const want = mission === 'learn' && lesson.down ? { x: 0, y: -9999 } : controls.look(), { reach } = ahead, { bank } = flight.attitude(),
    // Head and helmet weigh some seven kilos, and as many times more as the jet pulls: under load the head turns slowly. How slowly is by judgement.
    heavy = 1 + 0.35 * clamp(flight.load - 2.5, 0, 6.5), k = snap ? 1 : 1 - Math.exp(-dt * 9 / heavy), slow = snap ? 1 : 1 - Math.exp(-dt * 2.5);
  // Hardly at all: a panel that slowly slides aside in every turn makes the whole jet seem to hang and swing.
  const lean = flight.onGround ? 0 : -clamp(Math.sin(bank), -1, 1) * 0.006 * ahead.lens;
  // Small movements slide the picture; the further the finger goes, the more a pixel turns, up to a look over the shoulder.
  const F = ahead.lens, free = want.y > -9000, key = controls.turn(), far = Math.abs(want.x) / (0.42 * Math.min(width, 900));
  gaze.key = key ? clamp(gaze.key + key * dt * (Math.abs(gaze.key) < 1.5 ? 4 : 1.1), -OVER, OVER) : 0;
  // Beside the airliner the head turns to it by itself, unless the finger says otherwise. In the fight it does so for the enemy while the button is held.
  const enemy = hunted(), chase = enemy ? v.copy(enemy).sub(flight.pos).applyQuaternion(headTilt.copy(flight.quat).invert()) : null, chaseUp = chase ? Math.atan2(chase.y, Math.hypot(chase.x, chase.z)) : 0, chaseAside = chase ? Math.atan2(chase.x, -chase.z) : 0;
  const across = !chase && beside(mission) && mode === 'flying' && !want.x && !want.y && meet.looking ? v.copy(meet.big.pos).sub(flight.pos).applyQuaternion(headTilt.copy(flight.quat).invert()) : null;
  const goal = chase ? clamp(-chaseAside, -OVER, OVER) : key ? gaze.key : across ? clamp((wide ? 0.42 : 0.2) - Math.atan2(across.x, -across.z), -1.1, 0) : Math.sign(want.x) * Math.min(OVER, Math.abs(want.x) / F + 2.2 * Math.max(0, far - 0.2) ** 1.4);
  // A head has a weight: it needs a tenth of a second to reach its full speed.
  const most = 6 / heavy, gain = most * 10 * dt, was = gaze.aim;
  gaze.aim += snap ? (goal - gaze.aim) * k : clamp((goal - gaze.aim) * k, Math.max(-most, Math.min(gaze.pace, 0) - gain) * dt, Math.min(most, Math.max(gaze.pace, 0) + gain) * dt);
  gaze.pace = dt > 0 && !snap ? (gaze.aim - was) / dt : 0;
  if (Math.abs(gaze.aim) < 1e-4) gaze.aim = 0;
  const edge = Math.atan(reach.x / F) * 0.85, past = Math.max(0, Math.abs(gaze.aim) - edge), left = Math.min(Math.abs(gaze.aim), edge) * (1 - smooth(past / 0.9));
  const round_ = smooth((Math.abs(gaze.aim) - left) / 0.5);
  gaze.side = Math.sign(gaze.aim) * (Math.abs(gaze.aim) - left);
  gaze.lean += ((want.x || key ? 0 : lean) - gaze.lean) * slow;
  head.x = Math.sign(gaze.aim) * Math.tan(left) * F + gaze.lean;
  head.y += (clamp(want.y, -reach.down, reach.up) * (1 - round_) - head.y) * k;
  const above = chase ? Math.max(0, chaseUp - 0.3) * (1 - round_) + round_ * clamp(chaseUp + Math.atan((0.4 * canvasHeight - view.boresight.y) / F), -0.6, 1.25) : free ? (1 - round_) * Math.max(0, want.y - reach.up) / F * 2 + round_ * clamp(want.y / F * 1.5, -0.6, 2) : 0;
  gaze.up += (Math.min(1.25, above) - gaze.up) * k; if (Math.abs(gaze.up) < 1e-4) gaze.up = 0;
  // Upright the picture reaches only a little past the screen: as soon as its edge comes into sight, the cockpit in depth has to stand behind it.
  // Sideways the flat struts beside the picture give way to it, little by little.
  const spare = wide ? 12 : Math.max(4, -ahead.left - 3), slid = Math.abs(head.x);
  if (tall !== (gaze.side !== 0 || gaze.up !== 0 || slid > (tall ? spare - 5 : spare))) stretch(!tall);
  if (tall) {
    const turned = Math.max(smooth((slid - spare) / (wide ? 60 : 10)), smooth(Math.abs(gaze.side) / 0.12), smooth(Math.abs(gaze.up) / 0.12));
    craft.cockpit.blend(turned); if (craft.room.userData.cord) craft.room.userData.cord.opacity = turned * 0.8;
  }
  // The head sinks under load, nods with the brakes, is pressed back by the burner, and the whole seat trembles.
  const rough = roughness(), dip = Math.max(-11, pilot.sag + pilot.jolt - pull * 0.7 + wobble(clock * 17, 1) * rough * 1.5) * ahead.scale;
  const aside = head.x + (wobble(clock * 14, 2) * rough * 0.9 - pilot.sway) * ahead.scale;
  view.boresight.x = ahead.boresight.x + aside; view.boresight.y = ahead.boresight.y + head.y;
  view.left = ahead.left + aside; view.top = ahead.top + head.y - dip;
  // The flat picture swings away exactly as the world behind it does: it is turned round the pilot's eye.
  const { x, y } = view.boresight, f = view.focal.toFixed(1), swing = (x: number) => tall ? `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) perspective(${f}px) translateZ(${f}px) rotateX(${gaze.up.toFixed(4)}rad) rotateY(${(-gaze.side).toFixed(4)}rad) translateZ(-${f}px) translate(${(-x).toFixed(1)}px,${(-y).toFixed(1)}px) ` : '';
  craft.cockpit.slide(aside, head.y - dip, swing(x - ahead.left));
  const gone = Math.abs(gaze.side) > 1.75;
  craft.cockpit.hide(gone); $('hud').style.transform = swing(x); $('hud').style.visibility = gone ? 'hidden' : '';
  snap = false;
}

/** The furthest look over the shoulder */
const OVER = 2.62;
const smooth = (t: number) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };

/** The world behind the panel is drawn only while the head is turned away from it. */
function stretch(on: boolean) {
  tall = on; craft.cockpit.melt(on);
  if (wide) return;
  canvasHeight = on ? height : Math.min(height, ahead.bottom + ahead.reach.up);
  renderer.setSize(width, canvasHeight, false); renderer.domElement.style.height = `${canvasHeight}px`;
}
/** Looks straight ahead at once, and gives the symbols back their place */
function faceFront() { gaze.aim = gaze.side = gaze.up = gaze.key = gaze.lean = 0; tall = false; const s = $('hud').style; s.transform = s.visibility = ''; craft.cockpit.hide(false); craft.cockpit.melt(false); }

/** Own wings, tail and cockpit, drawn over the world with a nearer view: the world's own starts three metres from the eye. */
const kept: boolean[] = [];
function drawOwn() {
  const { jet, room } = craft, { near, far } = eye, under = world.children;
  under.forEach((o, i) => { kept[i] = o.visible; o.visible = o === jet.group || (o as DirectionalLight).isLight === true; });
  room.visible = true; const feet = room.getObjectByName('feet')!, bow = feet.children[0] as Mesh | undefined; feet.visible = !wide;
  if (bow) bow.morphTargetInfluences![0] = (view.lens / view.focal - 1) * (1 - smooth(Math.abs(gaze.side) / 1.1));
  CUT.value.fromArray(hidden(craft.plane.id, craft.plane.look.eye)); FLOOD.value = WEATHER.uNight.value * 0.9; eye.near = 0.06; eye.far = 60; eye.updateProjectionMatrix();
  renderer.clearDepth(); renderer.render(world, eye);
  eye.near = near; eye.far = far; eye.updateProjectionMatrix(); room.visible = false; FLOOD.value = 0; CUT.value.set(1e3, -1e3, 0);
  under.forEach((o, i) => { o.visible = kept[i]; });
}

const wakes = new Wakes(), ABOVE = new Vector3(0, 1, 0), large = { pos: meet.big.pos, vel: meet.big.vel, load: 1 };
/** The stirred air behind the jets, and how much of it this one flies through now */
function stir(dt: number) {
  const was = flight.wash;
  if (!flight.onGround) wakes.leave(dt, flight, flight.up);
  if (mission === 'duel') { for (const e of duel.foes) if (e.life > 0) wakes.leave(dt, e, e.up); if (duel.mate?.life > 0) wakes.leave(dt, duel.mate, duel.mate.up); }
  if (beside(mission)) wakes.leave(dt, large, ABOVE, true);
  // Crossed at speed it is over in a tenth of a second; the jet needs a little longer to lie still again.
  flight.wash = flight.onGround ? 0 : Math.max(wakes.felt(flight), was * Math.exp(-dt / 0.3));
  if (flight.wash > 0.22 && was <= 0.22) thump(flight.wash > 0.4 ? 'heavy' : 'medium');
}

/** How hard the jet shakes: on the wheels, with the burner lit, fast and low, and when the air breaks away from the wing. */
function roughness() {
  const air = flight.onGround ? 0 : 1, [from, hard] = craft.plane.flight.ride?.buffet ?? [0.2, 1], buffet = hard * clamp((flight.alpha - from) / 0.12, 0, 1) * clamp((flight.speed / 120) ** 2, 0.3, 1);
  return calm * (shake + (1 - air) * Math.min(flight.speed / 90, 1) * (flight.onPavement() ? 0.22 : 1.2) + flight.afterburner * 0.15
    + canopy.white * 0.45 + air * (buffet * 0.9 + flight.wash * 1.3 + (flight.recoil ? 0.4 : 0) + flight.dragged * 0.3 + flight.doors * 0.5 * Math.min(flight.indicated / 180, 1.3) ** 2 + Math.max(...flight.hurt) * 0.4 * Math.min(flight.indicated / 220, 1.2) ** 2 + (flight.stalling ? 0.4 : 0) + (flight.tooFast ? 1.1 : 0) + Math.max(0, flight.load - 5) * 0.1 * hard + haste() ** 2 * (0.25 + 0.5 * clamp(1 - flight.heightAboveGround / 500, 0, 1))));
}
/** Some people feel sick from a shaking picture and have told their device so. */
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.3 : 1;
pilot.nods = calm;

/** Inside, only the part of the world above the instrument panel is drawn. */
/** How far up the picture should be moved while the end of a flight is watched, in pixels, how far it is, and since when */
let lifting = 0, lifted = 0, liftedAt = 0;
function aim() {
  const inside = mode !== 'menu' && !outside;
  faceFront();
  let h = height;
  if (inside) {
    stage.classList.toggle('high', craft.cockpit.high);
    ahead = craft.cockpit.layout(width, height, controlsTop(), Math.min(devicePixelRatio || 1, 2.5), wide, $('fire').hidden && !craft.cockpit.high ? undefined : $('top').offsetTop + 96);
    view = { ...ahead, boresight: { ...ahead.boresight } };
    h = Math.min(height, ahead.bottom + (wide ? 0 : ahead.reach.up));
  } else {
    // Outside, the jet flies above the controls, not behind them.
    // A result covers the left of a wide screen, so the scene moves into the free part.
    // On an upright one it covers the lower part: the jet moves up into the strip that is left (see `watchEnd`).
    const strip = !wide && mode === 'over' && !$('dialog').hidden ? $('dialog').offsetTop : 0;
    lifting = strip > 90 ? Math.max(h * 0.12, h / 2 - strip * 0.62) : h * 0.12;
    if (mode !== 'menu') eye.setViewOffset(width, h, wide && mode === 'over' && !$('dialog').hidden ? -width * 0.21 : 0, h * (wide ? 0.05 : 0.12), width, h);
    eye.aspect = width / h;
  }
  craft.cockpit.show(inside);
  canvasHeight = h;
  lens();
  renderer.setPixelRatio(ratio);
  renderer.setSize(width, h, false);
  renderer.domElement.style.height = `${h}px`;
}

/** The controls keep their size while they are hidden behind a dialog. */
function controlsTop() {
  const top = $('controls').offsetTop;
  if (top) lastTop = height - top;
  return height - lastTop;
}
addEventListener('resize', resize);
mouse.addEventListener('change', resize);
for (const b of document.querySelectorAll('.turn')) {
  b.addEventListener('click', () => { store.sideways = !store.sideways; resize(); });
}

// Cameras
const course = new Vector3(0, 0, -1), camPos = new Vector3(), want = new Vector3(), look = new Vector3(), v = new Vector3();
const headTilt = new Quaternion();
/** The speed the outside camera has caught up with, and how far the jet has run away from its place before it, in metres */
const trail = new Vector3(), drift = new Vector3(), toward = new Vector3();
/** Where the eye would look with the head straight: the symbols belong there */
const straight = new Quaternion(), turnedEye = new Quaternion();
let snap = true;

/** Nose, tail, wing tips and fins, in metres from the middle of the jet, and the same points on the screen */
const outline = Array.from({ length: 9 }, () => new Vector3());
const nudge = new Quaternion();

/** How far the outside camera is led round the jet, and up, in radians */
const round = { x: 0, y: 0, fast: 0, lift: 0 };
/** How far it leans to the side, radians, and how fast that changes; `abreast`: to its right, level */
const leaning = { at: 0, fast: 0 }, abreast = new Vector3();
/** One step of a spring that never swings past its goal: it sets off and stops gently. Gives back the new distance from the goal and the new speed. */
function glide(off: number, speed: number, pace: number, dt: number): [number, number] { const a = (speed + pace * off) * dt, e = Math.exp(-pace * dt); return [(off + a) * e, (speed - pace * a) * e]; }

/** How far a wing tip `at` is brought back so that it never passes `edge`: nothing well inside, then more and more, without a corner */
function yields(at: number, edge: number, room = 0.16) { const u = Math.max(0, at - edge + room); return u - room * (1 - Math.exp(-u / room)); }

/** How much farther back the outside camera stands for the whole jet to be seen, and how far it is turned for that, in radians */
const framing = { back: 1, side: 0, up: 0 }, stood = new Vector3(), faced = new Quaternion();

/** Turns the outside camera, and moves it back if it must, until the whole jet is on the screen and above the controls.
    It gets there in a moment, not at once: the figures move when a hint comes or goes, and in a roll another wing tip or fin is the outermost from one frame to the next. */
function frameJet(dt: number, fresh: boolean) {
  stood.copy(eye.position); faced.copy(eye.quaternion);
  let back = 1, side_ = 0, up_ = 0;
  const { cg, lamps: { red: [tip, y, z] } } = craft.plane.look;
  // On an upright phone the numbers for speed and height stand across the top, and in most missions a second row: the nose stays below them.
  const top = 1 - 2 * (wide ? Math.min(0.12, 60 / canvasHeight) : Math.min(0.28, (skyTop() + 112 + (['takeoff', 'landing', 'free', 'learn'].includes(mission) ? 0 : 46)) / canvasHeight)), side = 0.94;
  const bottom = wide ? -0.8 : 1 - 2 * Math.min(1, (controlsTop() - 8) / canvasHeight);
  const tan = Math.tan(eye.fov * Math.PI / 360);
  for (let i = 0, first = true; i < 7; i++) {
    outline[0].set(0, 0, -cg);
    for (const s of [0, 1]) {
      const m = s ? 1 : -1;
      outline[1 + s].set(m * (tip + 0.3), y, z - cg - 2.2);
      outline[3 + s].set(m * (tip + 0.3), y, z - cg + 1.2);
      outline[5 + s].set(m * 3.6, 0, 15.8 - cg);
      outline[7 + s].set(m * 1.9, 3.5, 15.4 - cg);
    }
    eye.updateMatrixWorld();
    let left = 9, right = -9, low = 9, high = -9, east = 0, west = 0;
    for (const p of outline) {
      p.applyQuaternion(flight.quat).add(flight.pos).applyMatrix4(eye.matrixWorldInverse);
      // A point beside or behind the camera has no place on the screen: treat it as very near.
      p.z = Math.min(p.z, -2);
      p.applyMatrix4(eye.projectionMatrix);
      left = Math.min(left, p.x); right = Math.max(right, p.x); east += Math.exp(14 * p.x); west += Math.exp(-14 * p.x); low = Math.min(low, p.y); high = Math.max(high, p.y);
    }
    const big = Math.max((right - left) / (2 * side - 0.1), (high - low) / (top - bottom));
    if (big > 1.001) {
      back *= big; v.copy(eye.position).sub(flight.pos).multiplyScalar(big);
      eye.position.copy(flight.pos).add(v);
      eye.position.y = Math.max(eye.position.y, groundHeight(eye.position.x, eye.position.z) + 2.5);
      continue;
    }
    // Only as far as needed, so the picture never jumps.
    // Sideways it gives way early and softly: stopped short at the edge, the jet jerks back while it rolls out of a turn.
    // `east` and `west` pass smoothly from the fin to the wing tip when another one becomes the outermost.
    const x = !first ? Math.max(0, right - side) + Math.min(0, left + side) : yields(Math.log(east) / 14, side) - yields(Math.log(west) / 14, side);
    first = false;
    const up = Math.max(0, high - top) + Math.min(0, low - bottom);
    if (Math.abs(x) < 0.002 && Math.abs(up) < 0.002) break;
    const pitch = Math.atan(up * tan), yaw = -Math.atan(x * tan * eye.aspect); up_ += pitch; side_ += yaw;
    eye.quaternion.multiply(nudge.set(pitch / 2, yaw / 2, 0, 1).normalize());
  }
  const k = fresh ? 1 : 1 - Math.exp(-dt * 5);
  // Back at once when the wings need the room, closer again only slowly: or the camera would pump in and out with each half roll of a wide jet.
  framing.back += (back - framing.back) * (back > framing.back || fresh ? k : 1 - Math.exp(-dt * 0.6)); framing.side += (side_ - framing.side) * k; framing.up += (up_ - framing.up) * k;
  eye.position.copy(stood).sub(flight.pos).multiplyScalar(framing.back).add(flight.pos);
  eye.position.y = Math.max(eye.position.y, groundHeight(eye.position.x, eye.position.z) + 2.5);
  eye.quaternion.copy(faced).multiply(nudge.set(framing.up / 2, framing.side / 2, 0, 1).normalize());
}

/** The camera beside the way: where it stands, and for how many more seconds */
const post = { at: new Vector3(), left: 0, side: 1 }, push = new Vector3(), before = new Vector3(), dodge = new Vector3();
/** A jet that turns towards the camera does not come nearer to it than this, in m: the camera gives way in time. */
const APART = 25;

/** Puts it where the jet will be in about two seconds, a little aside, so that the jet rushes past. */
function standAhead() {
  post.side = -post.side;
  for (const s of [post.side, -post.side]) for (const ahead of [2.1, 1.3, 0.7]) {
    // The way bends as much as the wing pulls just now.
    const way = Math.min(ahead * Math.max(flight.speed, 30), 420), t = way / Math.max(flight.speed, 30);
    look.copy(flight.vel); if (flight.speed < 8) look.set(0, 0, -30).applyQuaternion(flight.quat);
    v.crossVectors(look, eye.up.set(0, 1, 0)).normalize();
    post.at.copy(flight.pos).addScaledVector(look, t).addScaledVector(push, t * t / 2).addScaledVector(v, s * (17 + way * 0.03));
    if (!flight.onGround) post.at.y += s * 5 - 3;
    post.at.y = Math.max(post.at.y, groundHeight(post.at.x, post.at.z) + (flight.onGround ? 1.7 : 4));
    post.left = t + 1.1; dodge.set(0, 0, 0);
    // Not behind a hill
    let clear = true;
    for (let k = 0.15; k < 0.95; k += 0.16) { v.lerpVectors(post.at, flight.pos, k); if (v.y < groundHeight(v.x, v.z) + 1.5) clear = false; }
    if (clear) return;
  }
}

function watchPass(dt: number) {
  if (dt > 0 && !snap) push.lerp(v.copy(flight.vel).sub(before).divideScalar(dt).clampLength(0, 90), 1 - Math.exp(-dt * 5)); else push.set(0, 0, 0);
  before.copy(flight.vel); snap = false;
  if (mode === 'flying' && ((post.left -= dt) <= 0 || post.at.distanceTo(flight.pos) > 900)) standAhead();
  if (!flight.onGround && mode === 'flying') {
    // Where will it pass, the way it turns just now?
    const t = clamp(v.copy(post.at).sub(flight.pos).dot(flight.vel) / Math.max(flight.vel.lengthSq(), 900), 0, 2);
    v.addScaledVector(flight.vel, -t).addScaledVector(push, -t * t / 2);
    const miss = Math.max(v.length(), 0.1);
    v.multiplyScalar(t > 0 && miss < APART ? Math.min((APART - miss) / Math.max(t, 0.2), 45) / miss : 0);
    dodge.lerp(v, 1 - Math.exp(-dt * 8)); post.at.addScaledVector(dodge, dt);
    post.at.y = Math.max(post.at.y, groundHeight(post.at.x, post.at.z) + 4);
  }
  const far = post.at.distanceTo(flight.pos);
  eye.position.copy(post.at); eye.up.set(0, 1, 0); eye.lookAt(flight.pos);
  // Held by hand, and shaken by the air of a close pass
  const s = (0.0012 + 0.012 * clamp(1 - far / 70, 0, 1) * haste()) * calm;
  eye.quaternion.multiply(headTilt.set(wobble(clock * 6, 5) * s, wobble(clock * 5, 6) * s, 0, 1).normalize());
  // The operator zooms: the jet keeps about the same size until it is too near for that.
  eye.fov = clamp(2 * Math.atan(15 / far / Math.min(1, eye.aspect)) * 180 / Math.PI, 9, 58);
  eye.updateProjectionMatrix();
}

/** After a landing or a crash the camera walks round the jet, or round the smoke where it was. */
function watchEnd() {
  // When the airliner is lost, it is the airliner that one wants to see.
  const humo = mission === 'duel' && duel.phase === 'lost' && duel.why === 'plane', at = humo ? duel.plane.pos : flight.pos;
  const lost = !craft.jet.group.visible, falls = !lost && duel.fate, far = lost ? 95 : falls ? 55 + 7 * Math.min(clock - ended, 8) : wide ? 27 : 34, a = ending + (clock - ended) * 0.07;
  eye.position.set(at.x + Math.sin(a) * far, at.y + (lost ? 30 : falls ? 12 : 3.4), at.z + Math.cos(a) * far);
  eye.position.y = Math.max(eye.position.y, groundHeight(eye.position.x, eye.position.z) + 1.8);
  eye.up.set(0, 1, 0); eye.lookAt(at.x, at.y + (lost ? (humo ? 0 : 12) : 0.4), at.z);
  if (wide) return;
  // It glides there when the words come up.
  const plain = canvasHeight * 0.12; if (lifting === plain) lifted = plain; else lifted += (lifting - lifted) * (1 - Math.exp((liftedAt - clock) * 5));
  liftedAt = clock; eye.setViewOffset(width, canvasHeight, 0, lifted, width, canvasHeight);
}

/** How far the outside camera has dropped back, 0 to 1 */
let aback = 0, abackWish = 0;

/** The menu's camera in the hangar: on an upright screen high before the nose, so that the jet lies along the picture; on a wide one low beside it.
    `lens`: the angle a picture as wide as 100 takes of it, `tall`: the share of that which the jet needs in height. */
const VIEWS = { tall: { from: new Vector3(-6.5, 8.5, -21.5), to: new Vector3(0.2, 1.2, -1.2), lens: 1.98, tall: 0.41 }, wide: { from: new Vector3(-11.5, 2.1, -17), to: new Vector3(0, 2, 0), lens: 1.6, tall: 0.3 } };
const spot = { x: 0, y: 0, k: 0 }, stand = new Vector3(), aimed = new Vector3();
/** It sways a little before the jet, slowly. */
function parade(dt: number) {
  const { x, y, w, h } = steps.space(), k = snap || calm < 1 ? 1 : 1 - Math.exp(-dt * 4), view_ = wide ? VIEWS.wide : VIEWS.tall, { long, mid } = hall.size;
  // Pixels the camera's angle may take, and the middle of the free space, both reached gently. A short jet is drawn a little larger, not as large as a long one.
  const scale = Math.min(w * view_.lens, h / view_.tall) * (18.9 / long) ** 0.55;
  spot.k += (scale - spot.k) * k; spot.x += (x + w * (wide ? 0.5 : 0.52) - spot.x) * k; spot.y += (y + h / 2 - spot.y) * k; snap = false;
  const turn = calm < 1 ? 0 : Math.sin(clock * 0.16) * 0.045;
  aimed.copy(view_.to).add(v.set(flight.pos.x, 0, flight.pos.z + mid + 1.34));
  stand.copy(view_.from).sub(view_.to).applyAxisAngle(v.set(0, 1, 0), turn).add(aimed);
  eye.position.copy(stand); eye.up.set(0, 1, 0); eye.lookAt(aimed);
  eye.fov = 2 * Math.atan(height / 2 / Math.max(spot.k, 1)) * 180 / Math.PI; eye.near = 0.5;
  eye.setViewOffset(width, height, width / 2 - spot.x, height / 2 - spot.y, width, height);
}

function placeCamera(dt: number) {
  if (mode === 'menu') { parade(dt); return; }
  if (mode === 'over' && mission === 'strike' && strike.phase === 'done') {
    // Behind the result: the target once more, from the slope above it
    const a = 2.4 + (clock - ended) * 0.03;
    eye.position.set(strike.target.x + Math.sin(a) * 640, strike.target.y + 210, strike.target.z + Math.cos(a) * 640);
    eye.up.set(0, 1, 0);
    eye.lookAt(strike.target.x, strike.target.y + 95, strike.target.z);
    return;
  }
  if (watching) { watchEnd(); return; }
  if (entry.on) { filmAce(mode === 'flying' ? dt : 0); return; }
  if (outside && passing) { watchPass(dt); return; }
  if (outside) {
    // The camera follows level behind the jet, however steeply it climbs or dives. Which way is behind comes from
    // the flight over the ground; straight up or down there is no such way, so the last one holds.
    want.copy(flight.vel).setY(0);
    const level = clamp(want.length() / Math.max(flight.vel.length(), 1), 0, 1);
    if (flight.speed < 15) want.set(0, 0, -1).applyQuaternion(flight.quat).setY(0);
    want.normalize();
    if (snap) course.copy(want);
    else {
      const turn = Math.atan2(course.z * want.x - course.x * want.z, course.dot(want));
      // After a half loop the jet flies the other way: the camera walks round it instead of jumping.
      course.applyAxisAngle(v.set(0, 1, 0), clamp(turn * (1 - Math.exp(-dt * 3 * level ** 2)), -1.5 * dt, 1.5 * dt));
    }
    // Left behind a little when the jet speeds up.
    // While flares leave, the camera drops back to see them fall away, and then closes up again.
    const thrown = (mission === 'strike' ? strike.flares : mission === 'duel' ? duel.decoys.list : []).some((a) => a.age < 1.5);
    // It sets off gently: eased once only, it would leap seven metres in the first picture.
    abackWish += ((thrown ? 1 : 0) - abackWish) * (snap ? 1 : 1 - Math.exp(-dt * (thrown ? 3.3 : 1.6))); aback += (abackWish - aback) * (snap ? 1 : 1 - Math.exp(-dt * (thrown ? 3.3 : 1.6)));
    const far = 24 - 4.5 * widened + 0.45 * pull + 38 * aback;
    // A finger or the right mouse button walks the camera round the jet. Let go, and it comes back.
    const drag = controls.look(), free = drag.y > -9000;
    const enemy = hunted(); let side = free ? clamp(-drag.x * 0.009, -Math.PI, Math.PI) : 0, high = free ? clamp(drag.y * 0.006, -0.15, 1.2) : 0.6;
    if (enemy) {
      // The camera stands so that the jet is between it and the enemy: both are in the picture.
      v.copy(enemy).sub(flight.pos); side = Math.atan2(course.z * v.x - course.x * v.z, course.x * v.x + course.z * v.z); high = clamp(0.12 - Math.atan2(v.y, Math.hypot(v.x, v.z)), -0.9, 0.9);
    }
    // A finger is followed closely. Towards an enemy, and back behind the jet, the camera swings like something with a weight.
    const off = Math.atan2(Math.sin(round.x - side), Math.cos(round.x - side)), pace = enemy ? 6 : free && (drag.x || drag.y) ? 20 : 9;
    if (snap) { round.x = side; round.y = high; round.fast = round.lift = 0; }
    else { const [x, fast] = glide(off, round.fast, pace, dt), [y, lift] = glide(round.y - high, round.lift, pace, dt); round.x = side + x; round.fast = fast; round.y = high + y; round.lift = lift; }
    round.x = Math.atan2(Math.sin(round.x), Math.cos(round.x));
    const aside = Math.min(1, Math.hypot(round.x, round.y) * 2.5);
    // At the shelter there is a wall behind the jet: there it is seen from the front, and the camera walks back as it rolls out.
    const door = way.active && !way.home ? 2.45 * (1 - smooth((way.at - 6) / 40)) : 0;
    camPos.copy(course).applyAxisAngle(v.set(0, 1, 0), round.x + door).multiplyScalar(-far * Math.cos(round.y)).setY(4.6 - 0.8 * widened + 5 * aback + far * Math.sin(round.y));
    const fresh = snap; snap = false;
    // The camera has a weight of its own: when the wing bends the path, the jet moves off first and the camera comes after it.
    // Held at one fixed distance the jet would only turn on the spot, like a model on a string.
    if (fresh) { trail.copy(flight.vel); drift.set(0, 0, 0); } else trail.lerp(flight.vel, 1 - Math.exp(-dt * 1.9));
    drift.copy(flight.vel).sub(trail); drift.addScaledVector(v.copy(flight.vel).normalize(), -drift.dot(v)).multiplyScalar(0.17);
    // In a climb it also stays a little lower than the jet's own path, in still flight it floats like another jet beside it. Never below the jet.
    drift.y += flight.vel.y * 0.012; drift.x += wobble(clock * 0.45, 21) * 0.35 * calm; drift.y += wobble(clock * 0.55, 22) * 0.3 * calm; drift.z += wobble(clock * 0.35, 23) * 0.5 * calm;
    drift.multiplyScalar((1 - aside) * (wide ? 1 : 0.5)).clampLength(0, 8.5).setY(clamp(drift.y, -5, 3.4));
    eye.position.copy(flight.pos).sub(drift).add(camPos);
    eye.position.y = Math.max(eye.position.y, groundHeight(eye.position.x, eye.position.z) + 2.5);
    look.copy(course).multiplyScalar(30 * (1 - aside) * (1 - Math.min(1, door))).add(flight.pos).sub(drift).setY(flight.pos.y - drift.y + 1);
    // It leans with the jet in turns, less so when the jet points up or down. On its back the jet leaves it level: so a roll right round passes
    // from one side to the other without a jerk. And it comes after the jet, as one does who flies behind and has to see the turn first.
    abreast.set(-course.z, 0, course.x);
    const lean = 0.46 * v.set(0, 1, 0).applyQuaternion(flight.quat).dot(abreast) * level * (1 - aside);
    if (fresh) { leaning.at = lean; leaning.fast = 0; } else { const [x, fast] = glide(leaning.at - lean, leaning.fast, 7, dt); leaning.at = lean + x; leaning.fast = fast; }
    eye.up.set(0, Math.cos(leaning.at), 0).addScaledVector(abreast, Math.sin(leaning.at));
    eye.lookAt(look);
    frameJet(dt, fresh);
    // The one who follows shares a little of the ride.
    const s = roughness() * 0.0009;
    eye.quaternion.multiply(headTilt.set(wobble(clock * 15, 3) * s, wobble(clock * 13, 4) * s, 0, 1).normalize());
    eye.position.y -= pilot.jolt * 0.012;
    return;
  }
  // Looking back the pilot leans out past the seat.
  const out = smooth((Math.abs(gaze.side) - 1) / 1.2);
  eye.position.set(...craft.plane.look.eye); eye.position.x -= Math.sign(gaze.side) * 0.17 * out; eye.position.y += 0.04 * out; eye.position.z -= 0.06 * out;
  eye.position.applyQuaternion(flight.quat).add(flight.pos);
  eye.quaternion.copy(flight.quat);
  const s = roughness() * 0.0042;
  // The gun is a buzz through the whole seat, too fast for a swing.
  const buzz = mode === 'flying' && gunner()?.firing ? 0.0011 : 0;
  headTilt.set(wobble(clock * 18, 7) * s + (Math.random() - 0.5) * buzz, wobble(clock * 15, 8) * s * 0.5 + (Math.random() - 0.5) * buzz, wobble(clock * 11, 9) * s * 0.6, 1).normalize();
  eye.quaternion.multiply(headTilt);
  straight.copy(eye.quaternion);
  // Turned aside the head sinks as well, and a jolt goes through it.
  if (tall) eye.position.addScaledVector(v.set(0, 1, 0).applyQuaternion(flight.quat), -clamp(pilot.sag, -8, 20) * 0.0022 - pilot.jolt * 0.0015);
  if (tall) eye.quaternion.multiply(headTilt.setFromAxisAngle(v.set(0, 1, 0), gaze.side)).multiply(headTilt.setFromAxisAngle(v.set(1, 0, 0), gaze.up));
}

// Screens around the flight

/** Every flight has its own wind of 4 to 11 knots, in fog 2 to 5. As on a real airfield the runway in use faces it, more or less. */
function changeWind() {
  flight.wet = weather === 'rain'; flight.unrest = { clear: 1, dawn: 0.6, rain: 1.45, night: 0.6, fog: 0.35 }[weather];
  if (trial === 'cross') { flight.setWind(CROSS.speed, (Math.random() < 0.5 ? -1 : 1) * CROSS.from); airport.wind(flight.breeze); return; }
  flight.setWind(weather === 'fog' ? 1 + Math.random() * 1.5 : 2 + Math.random() * 3.5, // fog needs still air
    (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 1.05));
  airport.wind(flight.breeze);
}

/** Where this flight began: 0 at its beginning, else a place saved on an earlier try. Only whole flights count as records. */
let midway = 0;
/** From the parking place to the runway, in a take-off with a cold engine */
const way = new Route();
/** From here a landing can be tried again, in metres before the runway */
const SHORT = 3000;

/** Where the wheels came down in the landings of this visit */
const tries: { x: number; z: number }[] = [];

/** The instructor lands, and the player looks on */
const teacher = new Teacher();
let taught = false;
/** What makes this landing harder, if anything */
let trial: Trial = '';
/** Crashes one after another: after one the easy controls are offered. And what the flight in hand has earned */
let fell = 0, gain = 0;
/** The result of the flight in hand, for the task of the day */
let result: { mode: Graded; points: number } | null = null;
/** Failed tries of this chapter, and for how long its take-off has been good */
let stumbled = 0, risen_ = 0;
/** For the picture of the way: what the result was called, and its points */
const outcome = { title: '', score: '' };
/** The enemy that the head or the camera stays on */
const hunted = () => { if (mission !== 'duel' || mode !== 'flying' || !controls.track()) return null; const e = duel.target ?? duel.alive[0]; return e ? e.pos : null; };

/** The part of the lesson that the button "again" begins */
let lessonAgain = 0;
const learn = (part: number) => start('learn', PARTS[part].from);

/** A take-off that begins at the parking place. The story goes straight to the runway. */
const cold = () => chapter < 0 && saved('begin') !== 'runway';
/** A free flight may begin in the air, on the runway or at the parking place. */
const begins = () => (chapter < 0 ? saved('free-from') : null);
/** A free flight that began on the ground is helped like a take-off, by the words on the glass and by the tower, until it has climbed away. */
let leaving = false;
const helped = (): Mission => (leaving ? 'takeoff' : mission);
function start(m: Mission, from = 0, show = false) {
  if (craft.jet.group.parent !== world) roll();
  steps.close(); leaveAce(); entry.seen = from === 2; entry.over = false; slipped = 0; duel.feats.length = praised = 0;
  mission = m; midway = from; taught = show;
  controls.untrack(); trial = m === 'landing' && !show ? tried() : ''; gain = 0; result = null; outcome.title = outcome.score = ''; assist.reset(); steady.reset(); guard.reset(); guard.low = m === 'low'; low.feats.length = range.feats.length = 0;
  change(picked(m)); canopy.clear();
  changeWind(); flight.phase = Math.random() * 900;
  const onLand = m === 'free' && (begins() === 'runway' || begins() === 'parking'), parked = !from && (m === 'takeoff' ? cold() : onLand && begins() === 'parking');
  leaving = onLand;
  way.start(parked); way.open = chapter < 0 && !show;
  if (parked) flight.startParked(); else if (m === 'takeoff' || onLand) flight.startOnRunway(); else if (taught) teacher.begin(flight); else if (trial === 'glide') flight.startGliding(); else if (m === 'landing') flight.startOnFinal(from ? SHORT : undefined); else if (m !== 'learn') flight.startInAir(420, 235, 0.75); // low and fast, where speed is seen
  mode = 'flying'; replay = 0; record.clear(); duel.fate = null; craft.jet.shear(0);
  elapsed = risen_ = 0; shake = bangs.length = 0; snap = true; outside = false;
  wasOnGround = flight.onGround;
  vapour.clear(); wakes.clear(); others.clear(); flight.wash = 0; target.group.visible = m === 'landing';
  balloons.clear(); smoke.clear(); decoys.clear(); balloons.group.visible = m === 'range';
  land.gorge(canyon(m)); craft.cockpit.snow(canyon(m)); hud.snow(canyon(m) || picked(m) === 'fog' || picked(m) === 'dawn' || (picked(m) === 'night' && amplified)); sky.material.uniforms.winter.value = canyon(m) ? 1 : 0; ground.group.visible = canyon(m);
  // The race runs through the same gorge, with the same bridges in it.
  if (canyon(m)) { strike.start(flight, m === 'strike' ? from : 0); ground.clear(strike); }
  if (m === 'strike') bringLeader(); else if (leader) leader.group.visible = mist.group.visible = false;
  course3.group.visible = m === 'race'; big.group.visible = beside(m);
  if (m === 'race') { race.start(flight, bestRace()); if (race.best) course3.fit(craft.files, craft.plane, reflections); }
  if (beside(m)) { meet.start(flight, m); big.show(m, reflections); }
  controls.arm($('fire'), m === 'strike' ? 'Flares [Tuzoq]' : 'Fire [Otish]');
  controls.arm($('rocket'), m === 'strike' ? 'Drop [Tashlash]' : 'Missile [Raketa]');
  if (m === 'low') low.start(flight);
  if (m === 'range') { flight.startInAir(750, 185, PACE[craft.plane.id]); range.start(flight, craft.plane.gun); }
  rivals.group.visible = m === 'duel'; rivals.clear(); contacts.length = 0;
  if (m === 'duel') { rivals.fit(craft.jet.group, reflections); duel.start(flight, craft.plane.gun, from); } else rivals.strip();
  $('fire').hidden = $('rocket').hidden = m !== 'range' && m !== 'strike' && m !== 'duel'; $('decoy').hidden = $('track').hidden = m !== 'duel'; ($('rocket') as HTMLButtonElement).disabled = false;
  $('menu').hidden = true; $('dialog').hidden = true; $('flight').hidden = false; $('flight').classList.toggle('taught', taught); $('seen').hidden = !taught; $('controls').inert = taught; $('spot').hidden = true;
  face();
  sound.start(); void sound.tune(); radio.start(from > 0); said = ''; put($('hint'), '');
  readings.reset(flight); touch.reset(); aim();
  if (m === 'learn') { lessonAgain = partOf(from); lesson.start(from); } else lesson.stop();
}

function menu() {
  leaveAce(); lesson.stop(); way.start(false);
  mode = 'menu'; chapter = -1; stumbled = 0; snap = true; outside = false; radio.silence(); daily.draw();
  duel.fate = null; craft.jet.shear(0); balloons.group.visible = ground.group.visible = rivals.group.visible = course3.group.visible = big.group.visible = false; rivals.strip(); contacts.length = 0; land.gorge(false); sky.material.uniforms.winter.value = 0; smoke.clear();
  if (leader) leader.group.visible = mist.group.visible = false;
  flight.startOnRunway();
  $('dialog').hidden = true; $('flight').hidden = true; target.group.visible = false;
  steps.open();
  hud.clear();
  aim(); face();
}

let flown = 0;
/** `first`: a button before all the others, for a way on that only this result has */
function dialog(title: string, body: Node[], canResume: boolean, first?: { text: string; go: () => void }, again = 'Restart [Boshidan boshlash]') {
  put($('title'), title);
  if (chapter >= 0 && mode === 'over' && !taught) {
    const n = chapter;
    const end = gain ? endOf(n) : undefined;
    if (end && !medals.has(end.medal)) { body.push(...medals.award({ mode: 'story', season: SEASONS.indexOf(end) })); sound.chime(true); }
    if (gain) { story.pass(n); first = { text: 'Continue the story [Hikoyaning davomi]', go: () => { menu(); story.after(n); } }; }
    else if (++stumbled >= PATIENCE && n + 1 < CHAPTERS.length) {
      const b = el('button', "Skip this chapter [Bu bobni o'tkazib yuborish]", 'plain') as HTMLButtonElement; b.type = 'button';
      b.addEventListener('click', () => { story.pass(n); menu(); story.open(n + 1); });
      const box = el('div', '', 'offer'); box.append(el('p', "Is this chapter too hard? You can go on with the story and come back to it later. [Bu bob qiyin chiqdimi? Hikoyani davom ettirib, unga keyin qaytsangiz ham bo'ladi.]"), b); body.push(box);
    }
  }
  // A flight that has ended counts for the pilot, also one that went wrong; a new rank is said first.
  if (mode === 'over' && !taught && mission !== 'learn' && !(way.home && told_)) {
    flown++;
    const task = result && daily.settle({ ...result, weather, trial, whole: !midway }); result = null;
    const { row, risen } = medals.earn(Math.round((gain || TRIED) * (midway && gain ? 0.5 : 1)) + (task ? task.xp : 0));
    if (task) { body.unshift(task.row); sound.chime(true); }
    if (risen) { body.unshift(el('p', `New rank: ${en(risen)}! [Yangi unvon: ${uz(risen) || risen}!]`, 'risen')); radio.tell('h_rank'); sound.chime(true); }
    if (gain) { body.push(row); fell = 0; }
  }
  // It went well, or was shown: the way on is the first button, and it is the same one as on the first screen.
  if (mode === 'over' && taught) save('seen-landing-teacher', '1');
  if (mode === 'over' && !first && chapter < 0 && mission !== 'learn' && (gain || taught)) {
    const on = steps.ahead();
    if (on) first = { text: `Next: ${en(on)} [Keyingi: ${uz(on)}]`, go: () => { menu(); steps.proceed(); } };
  }
  $('body').replaceChildren(...body);
  $('resume').hidden = $('tune').hidden = !canResume;
  $('extra').hidden = !first;
  // Who pauses mostly wants to go on: that is the first button then, and any other way comes after it.
  if (canResume) $('resume').after($('extra')); else $('extra').parentElement!.prepend($('extra'));
  put($('again'), again);
  if (first) { put($('extra'), first.text); $('extra').onclick = first.go; }
  $('mentor').hidden = mission !== 'landing' || taught;
  $('watch').hidden = $('path').hidden = !FILMED.includes(mission) || record.count < 60 || record.to - record.from < 10;
  $('dialog').hidden = false; $('dialog').classList.toggle('over', mode === 'over');
  $('flight').hidden = true;
  if (mode === 'over') aim();
  if (desk) (canResume ? $('resume') : first && first.text !== NEARER ? $('extra') : $('again')).focus({ preventScroll: true });
  hud.clear();
}

/** What is said on the radio stands like a film's subtitle, small and see-through in the middle of the width: in the cockpit on the dark
 *  edge under the glass and under a mission's counters and alarms, seen from outside over the controls. It never hides the glass. */
let hintHigh = 0, radioAt = NaN, said = '', heardLast = '';
function placeRadio(inside: boolean) {
  let y: number;
  if (inside) y = wide ? hood() : Math.max(hood(), hud.foot() + 1);
  else y = -(wide ? height - 14 : controlsTop() - ($('fire').hidden ? 10 : 104));
  y = Math.round(y);
  if (y === radioAt) return;
  radioAt = y; $('radio').style.top = `${Math.abs(y)}px`; $('radio').style.translate = y < 0 ? '0 -100%' : '';
}
/** The panel's edge under the glass */
const hood = () => view.top + (view.symbols.helmet ? HOOD : Math.max(...view.symbols.outline.map((p) => p[1]))) * view.scale + 4;
/** Where the figures drawn on the glass may begin: under the buttons, or under a hint of three lines between them */
const skyTop = () => $('top').offsetTop + (wide || stage.classList.contains('strip') ? 0 : Math.max(0, hintHigh - 44));

function pause() { leaveAce(); mode = 'paused'; radio.hold(); dialog('Paused [Pauza]', [el('p', taught ? "The instructor is showing you the landing [Ustoz qo'nishni ko'rsatyapti]" : join([MISSIONS.find((c) => c.id === mission)!.name, craft.plane.name], ', ')), ...(desk ? [help(true, hands())] : [])], true, taught ? OWN : way.home ? { text: 'Finish here [Shu yerda tugatish]', go: parked } : way.active ? { text: "Skip to the runway [Darhol yo'lakka o'tish]", go: () => start('takeoff', 1) } : undefined, taught ? "Show me again [Boshidan ko'rsatish]" : undefined); }
const NEARER = 'Practice from closer in [Yaqinroqdan mashq qilish]';
const OWN = { text: "I'll land it myself [O'zim qo'naman]", go: () => start('landing') };
function resume() { mode = 'flying'; radio.resume(); $('dialog').hidden = true; $('flight').hidden = false; }

const el = (tag: string, text: string, cls = '') => {
  const e = document.createElement(tag);
  put(e, text);
  if (cls) e.className = cls;
  return e;
};

const CRASH: Record<CrashReason, [string, string]> = {
  terrain: ['You flew into the ground [Samolyot yerga urildi]', "Watch your altitude. When PULL UP shows on the glass, raise the nose at once. [Balandlikni kuzatib boring. Oynada PULL UP yozuvi chiqsa, darhol burunni ko'taring.]"],
  hard: ["Hard landing [Juda qattiq qo'ndingiz]", "Close to the ground, gently raise the nose: the jet will sink more slowly. [Yerga yaqinlashganda burunni ohista ko'taring: samolyot sekinroq pasayadi.]"],
  gear: ['The gear was still up [Shassi ochilmagan edi]', "Put the gear down before landing and wait for three green lights. [Qo'nishdan oldin shassini oching va uchta yashil chiroq yonishini kuting.]"],
  bank: ['Wing strike [Qanot yerga tegdi]', 'Level the wings before you touch down. [Yerga tegishdan oldin qanotlarni tekislang.]'],
  nose: ["The nose wheel touched first [Avval burun g'ildiragi tegdi]", "For the last 10 meters hold the nose a little up, so the main wheels touch first. [Oxirgi 10 metrda burunni biroz tepada ushlang: orqa g'ildiraklar birinchi tegsin.]"],
  building: ['You hit a building [Binoga urildingiz]', 'Taxi slowly and stay on the green lights. [Yerda sekin yuring va yashil chiroqlardan chetga chiqmang.]'],
  bridge: ["You hit a bridge [Ko'prikka urildingiz]", "Go under the bridge, between its pillars. [Ko'prikning tagidan, ustunlari orasidan o'ting.]"],
  grass: ["You landed on the grass, not the runway [Yo'lakka emas, o'tga qo'ndingiz]", "The wheels sink into soft ground. Aim for the white stripes at the start of the runway and land in the middle. [G'ildiraklar yumshoq yerga botadi. Yo'lak boshidagi oq chiziqlarni mo'ljal qilib, o'rtasiga qo'ning.]"],
  offRunway: ["You ran off the runway [Yo'lakdan chiqib ketdingiz]", "Steer gently on the ground and stay on the centerline. [Yerda ohista buriling va yo'lakning o'rtasidan chiqmang.]"],
};

const BELLY = ['Belly landing: you walk away [Qorinda qo\'ndingiz: sog\'-omonsiz]', "The jet slides to a stop on its belly in one piece, but it won't fly again soon. Next time put the gear down and wait for three green lights. [Samolyot qornida sirpanib butun to'xtaydi, lekin endi uzoq ta'mirlanadi. Keyingi safar shassini oching va uchta yashil chiroqni kuting.]"];

/** The letter for a flight, and how much is missing for the next one */
function graded(mode: Graded, points: number, most: number, unit: string) {
  const { letter, next, missing } = grade(mode, points); gain = EARNED[letter]; result = { mode, points }; outcome.score = `${points} ${en(unit)} [${points} ${uz(unit)}]`;
  const row = el('div', '', `grade ${letter}`), bar = el('i', '');
  bar.style.setProperty('--share', String(along(mode, points, most)));
  row.append(el('b', letter), el('span', next ? `${missing} ${en(unit)} to grade ${next} [${next} bahogacha ${missing} ${uz(unit)} qoldi]` : 'Top grade [Eng yuqori baho]'), bar);
  return row;
}

/** The end of the flight is seen from outside for a moment before the words cover it. */
let watching = false, ending = 0, verdict: (() => void) | null = null, due = 0;
let wreck: ReturnType<typeof createBlast> | null = null, smoulder = 0;
function watch(seconds: number, show: () => void) {
  outside = watching = snap = true; ended = clock; ending = flight.attitude().heading * -1 + 2.4; due = clock + seconds; verdict = show;
  $('flight').hidden = true; hud.clear(); sight.blink(1, 0.35); aim();
}

/** How fast the jet still slides after a landing that went wrong, and when it last threw up dust */
let sliding = 0, dusty = 0, lit = -9;
/** What leaves the jet on its metal instead of on its tyres */
const SHARP: CrashReason[] = ['gear', 'hard', 'bank', 'nose'];

/** The button that takes a failed flight up again near the place where it failed */
function goOn() {
  const from = mission === 'strike' ? strike.mark : mission === 'duel' ? duel.mark : mission === 'learn' ? lesson.at : mission === 'landing' && trial !== 'glide' && flight.pos.z < RUNWAY.aimZ + SHORT + 300 ? 1 : 0;
  if (!midway && (mission === 'takeoff' ? cold() : mission === 'free' && begins() === 'parking')) return { text: "Continue from the runway [Yo'lakdan davom etish]", go: () => start(mission, 1) };
  return from ? { text: 'Continue from here [Shu joydan davom etish]', go: () => start(mission, from) } : undefined;
}

/** The way through the gorge, for the easy controls */
const GORGE = (z: number): [number, number] => [middle(z), pathHeight(z)];
/** After a crash, or a flight in which hardly anything went right: a jet that levels itself, and in the gorge keeps off the walls */
function offer(hard = fell > 0) {
  if (!hard || easy() || taught) return [];
  const box = el('div', '', 'offer'), b = el('button', 'Turn on easy controls [Oson boshqaruvni yoqish]', 'plain') as HTMLButtonElement; b.type = 'button';
  b.addEventListener('click', () => { save('easy', '1'); told(); fell = 0; const on = goOn(); if (on) on.go(); else start(mission); });
  box.append(el('p', "Hard to control? With easy controls the jet levels itself, you only point the way. [Boshqarish qiyin bo'lyaptimi? Oson boshqaruvda samolyot o'zi tekislanadi, siz faqat yo'nalishni ko'rsatasiz.]"), b);
  return [box];
}

function crashed(reason: CrashReason) {
  mode = 'over';
  // Against a cliff the pilot's eye would end up inside the rock.
  if (canyon(mission)) { outside = snap = true; aim(); }
  // On its belly, gently and on the concrete, a jet slides to a stop in one piece, as a Korean F-35 did in January 2022.
  const belly = reason === 'gear' && flight.onPavement() && flight.vel.y > -3, told = belly ? BELLY : CRASH[reason];
  if (!belly) { sound.crash(); radio.over('h_lost'); }
  thump('heavy');
  fell++;
  const words = () => dialog(told[0], [el('p', told[1]), ...offer()], false, goOn());
  if (canyon(mission)) { words(); return; }
  if (reason === 'terrain') {
    if (!wreck) { wreck = createBlast(); world.add(wreck.group); }
    wreck.group.visible = true; wreck.clear(); wreck.burst(v.copy(flight.pos).setY(drawnHeight(flight.pos.x, flight.pos.z) + 1), 'wreck');
  }
  watch(belly ? 11 : 2.6, words);
}

/** Whether the result of the landing has been shown before the jet rolled home */
let told_ = false;
/** From the runway back to the apron, for whoever wants to end the flight where a real one ends */
function taxiHome() {
  const path = chapter < 0 && !taught && flight.running && !flight.flameout && flight.fuel > 0 && !flight.crash ? homeward(flight.pos.x, flight.pos.z, flight.attitude().heading) : null;
  if (!path) return [];
  const b = el('button', 'Taxi to parking [To\'xtash joyiga haydash]', 'plain') as HTMLButtonElement; b.type = 'button';
  b.addEventListener('click', () => { way.back(path); told_ = true; watching = outside = false; verdict = null; snap = true; stopped = 0; resume(); aim(); });
  return [b];
}
/** The engine is off in the stand, or the player has had enough of the way there. */
function parked() {
  const there = way.left < 12;
  // Who left the runway without stopping hears in the stand how the landing was.
  if (!told_) { told_ = true; way.start(false); landed(); return; }
  mode = 'over';
  watch(there ? 2.6 : 0, () => dialog(there ? 'Back at the stand [Joyingizga qaytdingiz]' : 'Flight over [Parvoz tugadi]', [el('p', there ? "Engine off, the crew takes over the jet. That is how every real flight ends. [Dvigatel o'chdi, samolyotni endi texniklar oladi. Haqiqiy parvoz ham shu yerda tugaydi.]" : 'You landed safely. [Siz sog\'-omon qo\'ndingiz.]')], false, undefined, 'Fly again [Yana bir marta]'));
}

function landed() {
  const t = flight.touchdown!;
  const s = scoreLanding(t);
  mode = 'over';
  const record = !midway && !taught && s.total > store.best;
  if (record) store.best = s.total;
  const score = el('p', String(s.total), 'score');
  score.append(el('small', '/ 100 points [ball]'));
  const dl = document.createElement('dl');
  dl.append(meter('Touchdown [Yumshoqlik]', `${Math.abs(t.sinkRate).toFixed(1)} m/s sink rate [${Math.abs(t.sinkRate).toFixed(1)} m/s bilan tegdi]`, s.sink / 50, `${s.sink} / 50`),
    meter("Centerline [O'rta chiziq]", `${Math.abs(t.x).toFixed(1)} m off [${Math.abs(t.x).toFixed(1)} m yonda]`, s.centre / 25, `${s.centre} / 25`),
    meter("Touchdown zone [Mo'ljal]", `${Math.round(Math.abs(t.z - 1100))} m from the mark [${Math.round(Math.abs(t.z - 1100))} m narida]`, s.zone / 25, `${s.zone} / 25`));
  if (s.fast) dl.append(line('Too fast [Tezlik katta edi]', `${Math.round(t.speed * KNOTS)} kt, −${s.fast} points [${Math.round(t.speed * KNOTS)} kt, −${s.fast} ball]`));
  if (s.tail) dl.append(line('Tail strike [Dum yerga tegdi]', `nose too high, −${s.tail} points [burun juda baland, −${s.tail} ball]`));
  const drawn = !taught && !t.south && mission === 'landing'; if (drawn) { tries.push({ x: t.x, z: t.z }); target.mark(t.x, t.z); if (tries.length > 6) tries.shift(); }
  const title = taught ? "That's how the instructor lands [Ustoz shunday qo'ndi]" : trial === 'glide' ? "Landed with no engine! [Dvigatelsiz qo'ndingiz!]" : s.total >= 85 ? "Perfect landing! [A'lo qo'nish!]" : s.total >= 60 ? "Good landing [Yaxshi qo'nish]" : "You're down [Qo'ndingiz]";
  const honours = taught ? [] : medals.award({ mode: 'landing', sink: Math.abs(t.sinkRate), aside: Math.abs(t.x), off: Math.abs((t.south ? -t.z : t.z) - RUNWAY.aimZ), total: s.total, weather, trial });
  watch(1.6, () => dialog(title, [score, ...(taught ? [] : [graded('landing', s.total, 100, 'points [ball]')]), ...taxiHome(), ...honours, ...(record ? [el('p', 'New personal best [Yangi rekord]', 'record')] : []), ...(drawn ? [plan(tries, RUNWAY.aimZ, RUNWAY.halfWidth)] : []), dl, ...(taught || trial === 'glide' ? [] : advice(t, s))], false, taught ? OWN : mission === 'landing' && trial !== 'glide' && s.total < 60 ? { text: NEARER, go: () => start('landing', 1) } : undefined, taught ? "Show me again [Yana ko'rsatish]" : 'Fly again [Yana bir marta]'));
}

/** Where most of the points went, and what to do about it next time */
function advice(t: Touchdown, s: LandingScore) {
  if (s.total >= 95) return [];
  const far = (t.south ? -t.z : t.z) < RUNWAY.aimZ;
  const [lost, text] = ([
    [50 - s.sink, "At 40 ft gently raise the nose and bring the throttle back. The touchdown will be softer. [Yerga 40 ft qolganda burunni ohista ko'taring va tortqini tushiring. Shunda samolyot yumshoqroq tegadi.]"],
    [25 - s.centre, "Line up with the centerline early: turn a little, then level the wings right away. [Yo'lak o'rtasini erta to'g'rilang: ozgina buriling, keyin darhol tekislang.]"],
    [25 - s.zone, far ? "You landed long. Put the flight path marker just short of the thick white stripes. [Uzoqroqqa tushdingiz. Doirachani yo'lak boshidagi qalin oq chiziqlarning sal berirog'iga qo'ying.]" : "You landed short. Put the flight path marker closer to the thick white stripes. [Erta tegdingiz. Doirachani yo'lak boshidagi qalin oq chiziqlarga yaqinroq qo'ying.]"],
    [s.fast, "Too fast. Throttle back until the bracket says ON SPEED. [Tezlik katta edi. Tortqini kamaytiring: qavs yonida ON SPEED yozuvi tursin.]"],
    [s.tail, "You raised the nose too high. Flare a little less before touchdown. [Burunni juda baland ko'tardingiz. Yerga tegishdan oldin uni ozgina kam ko'taring.]"],
  ] as [number, string][]).reduce((a, b) => (b[0] > a[0] ? b : a));
  return lost > 2 ? [el('p', text, 'advice')] : [];
}

/** The enemy the head has turned to: a frame round it, because the symbols on the glass stay with the nose */
function quarry(turned_: boolean) {
  const at = turned_ && Math.abs(gaze.side) > 0.6 ? hunted() : null, box = $('prey');
  box.hidden = !at; if (!at) return;
  v.copy(at).applyMatrix4(eye.matrixWorldInverse); if (v.z > -1) { box.hidden = true; return; }
  v.applyMatrix4(eye.projectionMatrix); box.style.transform = `translate(${((v.x + 1) / 2 * width).toFixed(1)}px,${((1 - v.y) / 2 * canvasHeight).toFixed(1)}px)`;
  const far = apart(at.distanceTo(flight.pos)); if (box.dataset.far !== far) box.dataset.far = far;
}

/** The F-35's figures are in the helmet: when the head leaves the nose, and its symbols with it, the ones that matter stay before the eyes. */
const visor = $('visor'), figures = [...visor.querySelectorAll<HTMLElement>('i,b,span')];
function glance(turned_: boolean) {
  // The F-16's and F/A-18E's pilots have a small sight on the visor (JHMCS), of little use with goggles in front of it; the F-22 never got it
  // (globalsecurity.org, "JHMCS", DOT&E 2004; speed, height and load in it: Wikipedia). Where its figures stand, and 20 degrees, are by judgement.
  const small = !view.symbols.helmet; if (visor.classList.contains('sight') !== small) visor.classList.toggle('sight', small);
  const k = turned_ && (small ? view.symbols.sight && tubes.hidden : true) && mode === 'flying' ? smooth((Math.max(Math.abs(gaze.side), gaze.up) - 0.3) / 0.2) : 0;
  visor.hidden = k === 0; if (!k) return;
  visor.style.opacity = k.toFixed(2);
  if (small) visor.style.setProperty('--wide', `${Math.round(view.focal * 2 * Math.tan(Math.PI / 18))}px`);
  // Upright the radio's words stand at the height of the panel's edge, also while the head is turned: the figures stay above them.
  visor.style.left = small ? `${Math.round(view.boresight.x)}px` : '';
  visor.style.top = small ? `${Math.round(view.boresight.y)}px` : wide ? '' : `${Math.round(Math.min(canvasHeight * 0.4, hood() - 88))}px`;
  const place = beside(mission) && meet.phase === 'hold' && meet.missing.length() < 300 ? `${say(meet.sign())}  ${Math.floor(meet.held)}/20 s` : '', note = visor.querySelector('small')!;
  if (note.textContent !== place) note.textContent = place;
  const to = Math.round(((flight.attitude().heading + BEARING - gaze.side) * 180 / Math.PI + 720) % 360) || 360, climb = Math.round(flight.vel.y * FEET * 60 / 50) * 50;
  [`${String(to).padStart(3, '0')}°`, String(Math.round(flight.indicated * KNOTS)), String(Math.round(flight.altitude * FEET / 10) * 10), `G ${flight.load.toFixed(1)}`, `${climb > 0 ? '+' : ''}${climb}`]
    .forEach((s, i) => { if (figures[i].textContent !== s) figures[i].textContent = s; });
}

/**
 * Night vision: in the F-35 the helmet shows it over the whole visor. The other pilots wear goggles, a round picture of 40 degrees, and look at
 * their instruments below them with the naked eye (migflug.com, "Night Vision Goggles"). That the F-22's pilots wear them too is a guess.
 */
const tubes = $('tubes');
let tubed = '';
let amplified = false;
function nightSight() {
  const can = weather === 'night' && !outside && !taught && (mode === 'flying' || mode === 'paused') && !entry.on && flight.power > 0.9;
  const key = $('nvc'); if (key.hidden === can) key.hidden = !can;
  // Its words, until they are known, stand below a long hint.
  if (can) key.style.marginTop = `${wide || key.classList.contains('known') ? 0 : Math.max(0, hintHigh - 44)}px`;
  const on = can && amplified; renderer.toneMappingExposure = exposure(on, mode === 'paused');
  const goggles = on && craft.plane.id !== 'f35'; if (tubes.hidden === goggles) tubes.hidden = !goggles;
  if (goggles) {
    const place = `--x:${view.boresight.x.toFixed(0)}px;--y:${view.boresight.y.toFixed(0)}px;--r:${(view.focal * Math.tan(Math.PI / 9)).toFixed(0)}px`;
    if (place !== tubed) tubes.style.cssText = tubed = place;
  }
  return on;
}
function amplify() {
  if ($('nvc').hidden || mode !== 'flying') return;
  // Green signs on a green world: the dark shade that helps over snow helps here as well.
  amplified = !amplified; hud.snow(amplified); $('nvc').setAttribute('aria-pressed', String(amplified));
  // Once it has been used the sign alone is enough.
  save('nvc', '1'); $('nvc').classList.add('known');
}
if (saved('nvc')) $('nvc').classList.add('known');
$('nvc').addEventListener('click', amplify);
addEventListener('keydown', (e) => { if (e.code === 'KeyN' && !e.repeat && !e.ctrlKey && !e.metaKey) amplify(); });

/** The gun of the mode that is flown, if it has one */
const gunner = () => (mission === 'range' ? range : mission === 'duel' ? duel : null);

/** The gun is felt in the hand as well, on phones that can. */
let rattled = 0;
function rattle() { if (clock - rattled > 0.09) { rattled = clock; thump('light'); } }

function practised() {
  mode = 'over';
  const best = Number(saved('best-range')) || 0, record = range.burst > best;
  if (record) save('best-range', String(range.burst));
  const score = el('p', String(range.burst), 'score');
  score.append(el('small', 'balloons [ta shar]'));
  const dl = document.createElement('dl');
  dl.append(line('Personal best [Eng yaxshi natija]', `${Math.max(best, range.burst)}`));
  dialog("Time's up [Vaqt tugadi]", [score, graded('range', range.burst, 25, 'balloons [shar]'), ...medals.award({ mode: 'range', burst: range.burst, rockets: RANGE.rockets - range.rockets }), ...(record ? [el('p', 'New personal best [Yangi rekord]', 'record')] : []), ...offer(range.burst < 4), dl], false, undefined, 'Fly again [Yana bir marta]');
}

const LOST: Record<Lost, [string, string]> = {
  hit: ['Missile hit [Raketa tegdi]', 'Drop flares when the missile gets close: it will go after them. [Raketa yaqinlashganda tuzoq tashlang: raketa tuzoqning ortidan ketadi.]'],
  seen: ["Radar spotted you [Radar sizni ko'rib qoldi]", "Fly lower between the mountains. Through the green gates the radar can't see you. [Tog' orasida pastroq uching. Yashil ramkalardan o'tsangiz, radar ko'rmaydi.]"],
  late: ["Time's up [Vaqt tugadi]", 'Add throttle and fly faster. [Tortqini oshirib, tezroq uching.]'],
  missed: ['The bomb missed [Bomba nishonga tegmadi]', "Once over the ridge, lower the nose a little. Drop the bomb when the circle is on the target and DROP shows. [Do'nglikdan oshgach, burunni biroz tushiring. Doiracha nishon ustiga kelib, DROP yozuvi chiqqanda bombani tashlang.]"],
};

/** What has just been done in the fight, large, for two seconds; one after another */
let praised = 0;
function cheer() {
  const box = $('feat'), feats = mission === 'duel' ? duel.feats : mission === 'low' ? low.feats : range.feats;
  if (mode !== 'flying' || (mission !== 'duel' && mission !== 'low' && mission !== 'range')) { box.hidden = true; feats.length = praised = 0; return; }
  if (entry.on) { box.hidden = true; return; }
  if (clock < praised) return;
  // Two balloons at once: only the last thing is said.
  if (mission === 'range' && feats.length > 1) feats.splice(0, feats.length - 1);
  const next = feats.shift();
  box.hidden = !next;
  if (!next) return;
  // Upright in the cockpit it is a small band under the hint, sideways it stands on the hood: never over speed, height and heading.
  const over = !wide && !outside; box.classList.toggle('over', wide || over); box.classList.toggle('up', over);
  box.style.top = over ? `${$('top').offsetTop + (stage.classList.contains('strip') ? 44 : Math.max(44, hintHigh)) + 4}px` : '';
  praised = clock + 2; box.classList.toggle('plain', !next.points);
  put(box.firstElementChild!, next.text);
  put(box.lastElementChild!, [next.points ? `+${next.points}` : '', next.more].filter(Boolean).join(' · '));
  // The same box begins its movement anew.
  box.style.animation = 'none'; void box.offsetWidth; box.style.animation = '';
}

/** The ace's entrance: the fight stands still, and a camera flies along with him for a moment. A tap or a key goes on at once. */
const ENTRY = 3.4;
/** Until when the symbols on the glass slip after a hit on the player's jet */
let slipped = 0;
/** Bangs seen and not heard yet: their sound and their push come over the distance, and the jet may be running from them */
/** How far a place lies to the right of the view, -1 to 1 */
const seenRight = new Vector3(), rightOf = () => seenRight.set(1, 0, 0).applyQuaternion(eye.quaternion), aside = (at: Vector3) => { const r = rightOf(), d = Math.max(at.distanceTo(eye.position), 1); return (r.dot(at) - r.dot(eye.position)) / d; };
type Bang = 'big' | 'small' | 'rocket' | 'round';
const bangs: { when: number; far: number; near: number; sort: Bang; at: Vector3 }[] = [];
const bang = (at: Vector3, sort: Bang, near = 0) => { const late = reach(at, flight.pos, flight.vel); if (late < 9) bangs.push({ when: clock + late, far: late * 340, near, sort, at: at.clone() }); };
const arrive = () => {
  for (let i = bangs.length - 1; i >= 0; i--) {
    const b = bangs[i];
    if (clock < b.when) continue;
    bangs.splice(i, 1); const side = aside(b.at); shake = Math.max(shake, b.near); if (b.near > 0.4) thump('heavy'); else if (b.near > 0) thump('light');
    if (b.sort === 'rocket') sound.whoosh(b.far, side); else if (b.sort === 'round') sound.round(b.far); else sound.blast(b.sort === 'big', b.far, side);
  }
};
const entry = { on: false, t: 0, /** The same way of filming, slowed down, for his end */ last: false, over: false, seen: false, side: 1, at: new Vector3(), quat: new Quaternion(), roll: new Quaternion(), back: { outside: false, passing: false } };
function enterAce() {
  const e = duel.foes.find((x) => x.ace && x.life > 0);
  entry.seen = true;
  if (!e) return;
  Object.assign(entry, { on: true, t: 0, last: false, back: { outside, passing } }); titled("Quzg'un", "The best of them all [Raqiblarning eng zo'ri]");
  entry.at.copy(e.pos); entry.quat.copy(e.quat.setFromRotationMatrix(facing.lookAt(e.vel, STILL, UP).multiply(ABOUT)));
  // From the side on which the sun shines
  entry.side = v.set(1, 0, 0).applyQuaternion(e.quat).dot(SUN_DIR) > 0 ? 1 : -1;
  outside = snap = true; passing = false;
  $('flight').hidden = true; $('entry').hidden = false; hud.clear(); sight.blink(1, 0.3); aim(); sound.pass(); sound.seeker(null);
}
const titled = (name: string, more: string) => { const s = $('entry').firstElementChild!; s.firstElementChild!.textContent = name; put(s.lastElementChild!, more); };
/** The shot that ends the ace, looked at from beside him, four times slower than it is */
const SLOW = 0.26;
function enterLast(e: Foe) {
  entry.over = true;
  Object.assign(entry, { on: true, t: 0, last: true, back: { outside, passing } }); titled("Quzg'un", 'Shot down [Urib tushirildi]');
  entry.quat.setFromRotationMatrix(facing.lookAt(e.vel, STILL, UP).multiply(ABOUT));
  entry.side = v.set(1, 0, 0).applyQuaternion(entry.quat).dot(SUN_DIR) > 0 ? 1 : -1;
  outside = snap = true; passing = false;
  $('flight').hidden = true; $('entry').hidden = false; hud.clear(); sight.blink(1, 0.2); aim(); sound.seeker(null);
}
function filmLast(dt: number, e: Foe) {
  entry.t += dt;
  const slow = dt * SLOW, k = clamp(entry.t / ENTRY, 0, 1), s = entry.side;
  e.falling += slow; e.vel.y -= 9.81 * slow; e.pos.addScaledVector(e.vel, slow);
  e.quat.multiply(entry.roll.setFromAxisAngle(v.set(0, 0, 1), e.roll * slow * 3.2));
  // The camera falls behind while he drops out of the sky.
  const a = 1.9 + 0.5 * k, far = (wide ? 30 : 48) + 16 * k;
  eye.position.set(Math.sin(a) * far * s, 7 + 5 * k, -Math.cos(a) * far).applyQuaternion(entry.quat).add(e.pos);
  eye.up.copy(UP); eye.lookAt(e.pos);
  eye.clearViewOffset(); eye.fov = wide ? 42 : 52; eye.updateProjectionMatrix();
  if (entry.t >= ENTRY) entry.t = Infinity;
}
function leaveAce() {
  if (!entry.on) return;
  const e = entry.last ? undefined : duel.foes.find((x) => x.ace);
  if (e) { e.pos.copy(entry.at); e.quat.copy(entry.quat); }
  entry.on = false; ({ outside, passing } = entry.back); snap = true;
  $('entry').hidden = true;
  if (mode === 'flying') { $('flight').hidden = false; sight.blink(1, 0.3); aim(); }
}
/** He flies on, rolls towards the camera, and it slides from ahead of him to his side. */
function filmAce(dt: number) {
  const e = duel.foes.find((x) => x.ace)!;
  if (entry.last) { filmLast(dt, e); return; }
  entry.t += dt;
  const k = clamp(entry.t / ENTRY, 0, 1), ease = smooth(k), s = entry.side;
  e.pos.copy(entry.at).addScaledVector(e.vel, entry.t);
  e.quat.copy(entry.quat).multiply(entry.roll.setFromAxisAngle(v.set(0, 0, 1), s * (0.25 - 0.95 * smooth((k - 0.25) / 0.6))));
  const a = 0.42 + 0.75 * ease, far = (wide ? 25 : 45) - 3 * ease;
  eye.position.set(Math.sin(a) * far * s, 1.6 - 3.2 * ease, -Math.cos(a) * far).applyQuaternion(entry.quat).add(e.pos);
  eye.up.copy(UP); eye.lookAt(v.set(0, 0.4, -0.6).applyQuaternion(entry.quat).add(e.pos));
  eye.clearViewOffset(); eye.fov = wide ? 38 : 46; eye.updateProjectionMatrix();
  if (entry.t >= ENTRY) entry.on && (entry.t = Infinity);
}
const facing = new Matrix4(), ABOUT = new Matrix4().makeRotationY(Math.PI), UP = new Vector3(0, 1, 0);
/** The moments after a flight that are only looked at: the jet on the ground, the smoke, the hit once more */
const epilogue = () => mode === 'over' && (!!verdict || replay > 0);
/** Goes on at once. The button means it from the first moment; elsewhere on the picture a finger that was still flying just then does not. */
const skip = (sure: boolean) => {
  if (entry.on) { if (sure || entry.t > 0.5) { entry.t = Infinity; return true; } }
  else if (epilogue() && (sure || clock - ended > 0.5)) { due = 0; replay = Math.min(replay, 1e-3); return true; }
  return false;
};
// The touch itself counts, not a click: a browser makes no click of a finger that taps while another one still lies on the stick.
let skipper = -1, skipped = -1e9;
$('entry').addEventListener('pointerdown', (e) => { if (e.button === 0 && skip(!!(e.target as Element).closest('.skip'))) { skipper = e.pointerId; skipped = Infinity; } });
for (const n of ['pointerup', 'pointercancel'] as const) addEventListener(n, (e) => { if (e.pointerId === skipper) { skipper = -1; skipped = e.timeStamp; } }, true);
// Its click comes when the page behind is there already, and must press nothing on it.
addEventListener('click', (e) => { if (e.isTrusted && e.detail && e.timeStamp - skipped < 400) { skipped = -1e9; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
$('entry').addEventListener('click', (e) => { if (!e.detail) skip(true); });
addEventListener('keydown', (e) => { if ((entry.on || epilogue()) && !e.repeat && ['Space', 'Enter', 'Escape'].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); skip(false); } }, true);

/** The fight is over, one way or the other */
function fought() {
  contacts.length = 0;
  sound.seeker(null);
  const honours = medals.award({ mode: 'duel', won: duel.phase !== 'lost', health: duel.hits ? Math.min(duel.health, 0.99) : 1, mate: duel.mate.life > 0, gunned: duel.gunned, downed: duel.mine });
  if (duel.phase === 'lost') {
    mode = 'over';
    if (duel.why === 'plane') {
      thump('heavy');
      watch(5, () => dialog("Humo had to make an emergency landing [Humo majburiy qo'nishga ketdi]", [el('p', "Quzg'un damaged it badly. Go for the bandit next to HUMO first: when you get close, he leaves Humo and turns on you. [Quzg'un uni qattiq shikastladi. Avval HUMO yonidagi raqibga uching: siz yaqinlashsangiz, u Humoni qo'yib, sizga buriladi.]"), ...honours, ...offer(duel.downed < 4)], false, goOn()));
      return;
    }
    sound.crash(); thump('heavy'); duel.down(flight); rivals.wreck(craft.jet, duel.fate!);
    watch(4.5, () => dialog(duel.why === 'hit' ? 'Missile hit [Raketa tegdi]' : 'You were shot down [Samolyotingiz urib tushirildi]', [el('p', duel.why === 'hit' ? 'When the missile gets close, drop flares and break hard. [Raketa yaqinlashganda tuzoq tashlang va keskin buriling.]' : "The bandit got on your six. When you see him, break hard at once: he can't hold his aim. [Raqib orqangizga o'tib oldi. Uni ko'rsangiz, darhol keskin buriling: u nishonga ololmay qoladi.]"), ...honours, ...offer(duel.downed < 4)], false, goOn()));
    return;
  }
  mode = 'over';
  const time = Math.round(duel.time), words = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const dl = document.createElement('dl');
  const b = duel.bonus(!midway), total = duel.points + b.plane + b.own + b.mate + b.time, plus = (n: number) => `+${n}`, best = Number(saved('best-duel-points')) || 0, record = !midway && total > best;
  if (record) save('best-duel-points', String(total));
  dl.append(line('Combat score [Jangda olingan ball]', String(duel.points)), line(`Humo's condition ${Math.round(duel.plane.health * 100)}% [Humo holati ${Math.round(duel.plane.health * 100)}%]`, plus(b.plane)), line(`Your jet's condition ${Math.round(duel.health * 100)}% [Samolyotingiz holati ${Math.round(duel.health * 100)}%]`, plus(b.own)), line('Burgut survived [Burgut omon qoldi]', b.mate ? plus(b.mate) : "no [yo'q]"));
  dl.append(line(`Time ${words(time)} [Vaqt ${words(time)}]`, midway ? 'not counted [hisoblanmadi]' : plus(b.time)));
  const score = el('p', String(total), 'score'); score.append(el('small', 'points [ball]'));
  if (best && !record) dl.append(line('Personal best [Eng yaxshi natija]', `${best} points [${best} ball]`));
  dialog('Humo is safe! [Humo omon qoldi!]', [score, graded('duel', total, 1600, 'points [ball]'), ...honours, el('p', duel.mate.life > 0 ? "160 passengers and your wingman Burgut made it home. [160 yo'lovchi va sherigingiz Burgut uyga qaytdi.]" : "160 passengers made it home. Burgut ejected, and the rescue team picked him up. [160 yo'lovchi uyga qaytdi. Burgut parashyutda tushdi, uni qutqaruvchilar oldi.]"), ...(midway ? [el('p', 'A personal best only counts when you fly it from start to finish. [Rekord faqat boshidan oxirigacha uchilganda yoziladi.]')] : []), ...(record ? [el('p', 'New personal best [Yangi rekord]', 'record')] : []), dl], false, undefined, 'Fly again [Yana bir marta]');
}

/** When the mission ended, and how many seconds of the hit are still to be shown before the result */
let ended = 0, replay = 0;
/** Whether the flare button was down a frame ago, and when the missile warning sounds next */
let pressed = false, beep = 0;
function struck() {
  mode = 'over'; ended = clock;
  if (strike.phase === 'lost') { const late = strike.why === 'late' && strike.passed ? 'Line up with the target early: from the ridge there are ten seconds to it. [Nishonga oldindan to\'g\'rilaning: tizmadan unga o\'n soniya qoladi.]' : LOST[strike.why][1];
    const show = () => dialog(LOST[strike.why][0], [el('p', late), ...offer(true)], false, goOn());
    // Hit by a missile the jet does not stop in the air: it falls into the mountains, and the camera goes along.
    if (strike.why === 'hit') { sound.crash(); thump('heavy'); duel.fell(flight); rivals.group.visible = true; rivals.wreck(craft.jet, duel.fate!); watch(4.5, show); } else show();
    return; }
  // The hit is shown again, since the pilot had it behind the tail.
  outside = true; aim(); ground.clear(strike); ground.burst(strike.target, 'hit'); sound.blast(true);
  $('flight').hidden = true; hud.clear(); replay = 7.5;
}

/** Over the last ring */
function raced() {
  mode = 'over';
  const { time, missed, best } = race, record = !best || time < best.time, comma = (n: number) => n.toFixed(2);
  if (record) save('best-race', JSON.stringify(race.kept));
  const honours = medals.award({ mode: 'race', missed, time, best: best?.time ?? null });
  const dl = document.createElement('dl');
  dl.append(line("Gates flown [O'tilgan halqalar]", `${RACE.rings - missed}/${RACE.rings}`), ...(missed ? [line("Penalty for missed gates [O'tkazib yuborilgani uchun]", `+${missed * RACE.fine} s`)] : []), line('Top speed [Eng katta tezlik]', `${Math.round(race.fast * 3.6)} km/h`));
  if (best) dl.append(line(record ? 'Previous best time [Avvalgi eng yaxshi vaqt]' : 'Best time [Eng yaxshi vaqt]', `${comma(best.time)} s`));
  const score = el('p', comma(time), 'score'); score.append(el('small', 'seconds [soniya]'));
  watch(2.2, () => dialog('Finish! [Marra!]', [score, graded('race', Math.round(100 - time), 50, 'seconds [soniya]'), ...honours, ...(record ? [el('p', best ? 'New personal best [Yangi rekord]' : 'First time set [Birinchi natija yozildi]', 'record')] : []), dl, el('p', record ? "Next time this run will fly beside you as a ghost jet. [Keyingi safar shu parvozingiz yoningizda shaffof samolyot bo'lib uchadi.]" : "The ghost jet is your best run. Try to catch it again. [Shaffof samolyot sizning eng tez parvozingiz. Uni yana quvib ko'ring.]"), ...offer(race.missed > 5)], false, undefined, 'Race again [Yana poyga]'));
}

/** Beside the big aircraft: led home, filled up, or not */
function met() {
  mode = 'over';
  const m = meet, refuel = m.kind === 'refuel';
  if (m.phase === 'lost') {
    if (m.why === 'touch') { sound.crash(); thump('heavy'); radio.over('h_lost'); }
    const words: [string, string] = m.why === 'touch' ? [refuel ? 'You hit the tanker [Tankerga urildingiz]' : "You hit the airliner [Yo'lovchi samolyotiga urildingiz]", refuel ? "Come in slowly and from below. Once you're close, let go of the stick and the jet lines itself up. [Ohista va pastdan yaqinlashing. Yaqin qolganda dastakni qo'yib yuborsangiz, samolyot o'zi to'g'rilanadi.]" : "Come alongside gently and keep at least 40 meters between you. [Yoniga ohista keling: orada kamida 40 metr bo'lsin.]"]
      : [refuel ? "Out of fuel [Yoqilg'i tugadi]" : "Time's up [Vaqt tugadi]", refuel ? "Match the tanker's speed first, then ease up to the marker. [Avval tezlikni tankernikiga tenglang, keyin belgiga ohista yaqinlashing.]" : "Fly straight at the marker and slow down at 0.5 NM. [Belgi yo'nalishida to'g'ri uching va 0.5 NM (1 km) qolganda sekinlang.]"];
    watch(2.4, () => dialog(words[0], [el('p', words[1])], false));
    return;
  }
  const s = m.score(), key = `best-${m.kind}`, best = Number(saved(key)) || 0, record = s.total > best, secs = Math.round(m.time);
  if (record) save(key, String(s.total));
  const dl = document.createElement('dl');
  dl.append(line(refuel ? 'Steadiness on the boom [Ulanib turish aniqligi]' : 'Station keeping [Yonida turish aniqligi]', `${s.steady}/50`), line(`Time ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')} [Vaqt ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}]`, `${s.time}/30`), line(refuel ? `Disconnects: ${m.slips} [Uzilishlar: ${m.slips}]` : `Closest distance ${Math.round(m.nearest)} m [Eng yaqin masofa ${Math.round(m.nearest)} m]`, `${s.care}/20`));
  const honours = medals.award({ mode: m.kind, slips: m.slips });
  if (best && !record) dl.append(line('Personal best [Eng yaxshi natija]', `${best} points [${best} ball]`));
  const score = el('p', String(s.total), 'score'); score.append(el('small', 'points [ball]'));
  watch(3, () => dialog(refuel ? "Tanks full! [Bak to'ldi!]" : 'Airliner found! [Samolyot topildi!]', [score, graded(m.kind, s.total, 100, 'points [ball]'), ...honours, el('p', refuel ? `You took on ${pounds(flight.fuel - 900)} lb of fuel in the air, at ${Math.round(MEET.refuel.speed * KNOTS)} kt. [${Math.round(flight.fuel - 900)} kg yoqilg'ini havoda, soatiga ${Math.round(MEET.refuel.speed * 3.6)} km tezlikda oldingiz.]` : "Its radio was dead. Now it's following you back to the airfield. [Radiosi ishdan chiqqan ekan. Endi u sizning orqangizdan aerodromga qaytyapti.]"), ...(record ? [el('p', 'New personal best [Yangi rekord]', 'record')] : []), dl], false, undefined, 'Fly again [Yana bir marta]'));
  // The big one stands behind the jet in this picture.
  ending = Math.atan2(flight.pos.x - m.big.pos.x, flight.pos.z - m.big.pos.z) + (refuel ? 0.5 : -0.35);
}

/** The time for flying low is up */
function skimmed() {
  mode = 'over';
  const best = Number(saved('best-low')) || 0, record = low.points > best, dl = document.createElement('dl');
  if (record) save('best-low', String(low.points));
  dl.append(line('Lowest point [Eng past joyi]', low.lowest < 999 ? `${Math.max(1, Math.round(low.lowest * FEET))} ft` : 'you never got below 400 ft [400 ft (120 metr)dan past tushmadingiz]'), ...(low.mean ? [line("Average height [O'rtacha balandlik]", `${Math.round(low.mean * FEET)} ft`)] : []), line('Longest time down low [Uzluksiz pastda]', `${Math.round(low.longest)} s`));
  if (best && !record) dl.append(line('Personal best [Eng yaxshi natija]', `${best} points [${best} ball]`));
  const score = el('p', String(low.points), 'score'); score.append(el('small', 'points [ball]'));
  const honours = medals.award({ mode: 'low', lowest: low.lowest, longest: low.longest });
  watch(1.8, () => dialog("Time's up [Vaqt tugadi]", [score, graded('low', low.points, 2500, 'points [ball]'), ...honours, ...(record ? [el('p', 'New personal best [Yangi rekord]', 'record')] : []), dl], false, undefined, 'Fly again [Yana bir marta]'));
}

/** The first chapter is over once the jet climbs away with its wheels in; outside the story once the first turn is flown. */
function departed() {
  mode = 'over'; gain = EARNED.B;
  watch(2.4, () => dialog("You're airborne! [Havodasiz!]", [el('p', chapter < 0 ? 'Take-off, climb and the first turn: done. [Uchish, balandlik va birinchi burilish: bajarildi.]' : chapter ? 'The jet is climbing, everything looks good. [Samolyot balandlik olyapti, hammasi joyida.]' : "Your first solo flight went well. [Birinchi yolg'iz uchishingiz muvaffaqiyatli bo'ldi.]")], false));
}

function praise() {
  const best = Number(saved('best-strike')) || 0, left = Math.round(strike.left), record = !midway && left > best;
  if (record) save('best-strike', String(left));
  const dl = document.createElement('dl');
  dl.append(line('Peak load [Eng katta yuklama]', `${strike.pull.toFixed(1)} G`), line('Personal best [Eng yaxshi natija]', `${Math.max(best, left)} s`));
  const score = el('p', String(left), 'score');
  score.append(el('small', 'seconds to spare [soniya ortib qoldi]'));
  dialog('Mission complete! [Missiya bajarildi!]', [score, graded('strike', left, 65, 'seconds [soniya]'), ...medals.award({ mode: 'strike', seen: strike.most, pull: strike.pull }), ...(midway ? [el('p', 'A personal best only counts when you fly it from start to finish. [Rekord faqat boshidan oxirigacha uchilganda yoziladi.]')] : []), ...(record ? [el('p', 'New personal best [Yangi rekord]', 'record')] : []), dl], false, undefined, 'Fly again [Yana bir marta]');
}

/** Where a sign on the glass, a screen or a button is now, in pixels */
function findSpot(spot: NonNullable<Step['spot']>): [number, number, number, number] | null {
  if ('hud' in spot) return hud.places[spot.hud] ?? null;
  if ('panel' in spot) { const [x, y, w, h] = view.parts[spot.panel], k = view.scale; return [view.left + x * k, view.top + y * k, w * k, h * k]; }
  let e: HTMLElement | null = $(spot.button), x = 0, y = 0;
  const { offsetWidth: w, offsetHeight: h } = e;
  if (!w) return null;
  for (; e && e !== stage; e = e.offsetParent as HTMLElement | null) { x += e.offsetLeft; y += e.offsetTop; }
  return [x, y, w, h];
}

/** A frame of light round the sign that the instructor speaks of */
function point(inside: boolean) {
  const name = radio.line && SHOWN[radio.line], box = inside && name ? findSpot({ hud: name }) : null, ring = $('spot');
  ring.hidden = !box;
  if (box) { ring.className = ''; ring.style.cssText = `left:${box[0] - 6}px;top:${box[1] - 6}px;width:${box[2] + 12}px;height:${box[3] + 12}px`; }
}

/** The lesson about signs and buttons. What it says is in ui/lesson.ts. */
const lesson = createLesson({
  desk: () => desk, hands,
  place(at) {
    if (at) {
      // A light wind down the runway: every sign stands where the words say it does.
      flight.setWind(2, 0); airport.wind(flight.breeze);
      if (at === 'final') flight.startOnFinal(5200); else flight.startInAir(1400, at === 'slow' ? 125 : 200, at === 'slow' ? 0.5 : 0.65);
      // A climb to be stopped: nose and path both up
      if (at === 'climb') { flight.vel.set(0, flight.speed * 0.17, -flight.speed * 0.985); flight.quat.setFromAxisAngle(v.set(1, 0, 0), 0.2); }
      flight.update(1 / 30); wasOnGround = false; vapour.clear();
    }
    if (outside || at) { outside = passing = false; snap = true; aim(); }
  },
  find: findSpot,
  size: () => ({ w: width, h: height, wide, controls: controlsTop() }),
  praise() { sound.click(); thump('light'); },
  pushing: () => controls.pushing(),
  finish(part) {
    mode = 'over';
    const next = PARTS[part + 1], off = () => { save('seen-takeoff-runway', '1'); start('takeoff', 1); };
    save('lesson-part', String(next ? part + 1 : 0)); save(`seen-learn-${part}`, '1');
    if (part === 0) {
      lessonAgain = 1;
      dialog("Well done, you're flying! [Barakalla, siz uchyapsiz!]", [el('p', "You've learned to turn and add power. Now take off from the runway yourself. [Burish va tezlatishni o'rgandingiz. Endi yo'lakdan havoga o'zingiz ko'tariling.]")], false, { text: "Take off from the runway [Yo'lakdan uchish]", go: off }, "Learn the symbols [Belgilarni o'rganish]");
      return;
    }
    if (next) {
      dialog(`Part ${part + 1} done [${part + 1}-qism tugadi]`, [el('p', `Next: ${en(next.name).toLowerCase()}. You can fly first and come back later. [Keyingisi: ${uz(next.name).toLowerCase()}. Xohlasangiz, avval uchib, keyin davom etasiz.]`)], false, { text: 'Next part [Keyingi qism]', go: () => learn(part + 1) }, 'Repeat this part [Shu qismni takrorlash]');
      return;
    }
    save('learnt', '1'); lessonAgain = 0;
    dialog("You're ready to fly [Endi uchishga tayyorsiz]", [el('p', "You've seen the symbols and the buttons. Now take off from the runway yourself. [Belgilar va tugmalarni ko'rib chiqdingiz. Yo'lakdan o'zingiz uchib ko'ring.]")], false, { text: 'Start flying [Uchishni boshlash]', go: off }, "Learn from the start [Boshidan o'rganish]");
  },
});

const medals = createMedals(saved, save), daily = createDaily(saved, save, (m, jet) => steps.take(m, jet));

/** The story, over the modes: a chapter brings its own jet. */
const story = createStory({
  saved, save, desk: () => desk,
  honour(season) { const { rank, medals: n, all } = medals.pilot; return { disc: medals.disc(SEASONS[season].medal), facts: [['Chapters [Boblar]', `${SEASONS[season].last + 1}/${CHAPTERS.length}`], ['Rank [Unvon]', rank], ['Medals [Medallar]', `${n}/${all}`]] }; },
  async share(chapters) {
    const words = boast(chapters);
    if (tg.send(LINKS.telegram, words)) return 'asked';
    if (navigator.share) try { await navigator.share({ text: words, url: LINKS.web }); return 'asked'; } catch (e) { if ((e as Error).name === 'AbortError') return 'asked'; }
    try { await navigator.clipboard.writeText(`${words} ${LINKS.web}`); return 'copied'; } catch { return 'no'; }
  },
  voice: {
    on: () => !sound.muted, turn: () => $('sound').click(), hush: () => sound.hush(), say: (from, length, clear) => sound.tell(from, length, clear),
    ready: () => { sound.start(); sound.update(flight, craft.plane.sound, false, true); return sound.recite(); },
  },
  async fly(n) {
    const { mission: m, plane } = CHAPTERS[n];
    if (!await choose(plane) || !await prepare(m) || mode !== 'menu') return false;
    chapter = n; stumbled = 0; start(m);
    return true;
  },
});
/** Whatever a flight needs that is not here yet. The mountains wear winter pictures that nothing else needs.
    Nobody flies without a panel. For the sharp ground a slow line gets a few seconds; then it comes during the flight. */
async function prepare(m: Mission) {
  // A line that brings nothing for twenty seconds is said in words: the button offers another try, and the panel is still being fetched behind it.
  const given = new Promise<never>((_, no) => setTimeout(() => no(new Error('panel: too slow')), 20_000)); given.catch(() => { /* it came in time */ });
  await Promise.all([Promise.race([craft.files.panel, given]), soon(6000)]);
  if (canyon(m)) await loadWinter(); if (m === 'duel' && !rivals.ready) rivals.prepare(...await Promise.all([fetchJet('f16'), fetchJet('f35')]), reflections); return true; }
// A link like t.me/bot?startapp=duel opens the menu on that mode.
if (MISSIONS.some((c) => c.id === tg.asked)) save('mission', tg.asked);

/** The menu. What it says and how it is drawn is in ui/menu.ts. */
const steps = createMenu({
  saved, save, choose, renewed, start: (m) => { const show = m === 'landing' && saved('landing-by') === 'teacher'; if (show) save('landing-by', ''); start(m, m === 'learn' ? PARTS[Number(saved('lesson-part')) || 0]?.from ?? 0 : 0, show); },
  // Not before the ground is sharp: on a slow line the two would hold each other up.
  fetchJets() { void sharp.then(() => { for (const id of Object.keys(PLANES) as PlaneId[]) if (!hangar.has(id)) void fetchJet(id).catch(() => { /* asked for again when it is chosen */ }); }); },
  weather: picked, prepare, tale: (n) => story.open(n),
  desk: () => desk,
  moved() { if (mode === 'menu') { change(picked((saved('mission') ?? 'learn') as Mission)); aim(); } },
});
// ---------------------------------------------------------------- the film of the flight

/** Flights that can be seen again: what else moves in the other modes is not written down */
const FILMED: Mission[] = ['takeoff', 'landing', 'free', 'low'];
interface Film { shots: Shot[]; long: number; at: number; t: number; take: number; clock: number; cameras: ReturnType<typeof createCameras>; back: () => void }
let film: Film | null = null;
const pose: Pose = { pos: new Vector3(), look: new Vector3(), up: new Vector3(), fov: 50 }, ghostEye = new Vector3();

function openFilm() {
  if (record.count < 60) return;
  const shots = cut(record), give = hold(flight), shown = craft.jet.group.visible, torn = duel.fate?.shorn ?? 0, burning = !!wreck?.group.visible;
  craft.jet.shear(0);
  film = { shots, long: lengthOf(shots), at: 0, t: -1, take: -1, clock: 0, cameras: createCameras(record), back() { give(); craft.jet.shear(torn); craft.jet.group.visible = shown; if (wreck) wreck.group.visible = burning; vapour.clear(); } };
  $('radio').hidden = true; heardLast = ''; put($('radio').lastElementChild!, '');
  $('dialog').hidden = true; craft.cockpit.show(false); hud.clear(); faceFront(); sight.open();
  $('flight').hidden = true;
  if (wreck) wreck.group.visible = false;
  // A camera at night opens wide: the jet is seen by the moon, not as a black shape.
  if (weather === 'night') { sun.intensity = 1.5; dome.intensity = 1; }
  radio.hold(); sound.start(); screenFilm(); bar.open(craft.plane.name);
}
/** The film fills the screen. */
function screenFilm() {
  stage.classList.remove('making');
  eye.clearViewOffset(); renderer.setPixelRatio(ratio); renderer.setSize(width, height, false); renderer.domElement.style.height = `${height}px`;
}
function closeFilm() {
  if (weather === 'night') lightUp(weather, weather, 0);
  film?.back(); film = null; bar.close(); stage.classList.remove('making'); sound.hush(); snap = true;
  $('dialog').hidden = false; aim();
  if (mode === 'over') radio.resume();
  if (desk) $('watch').focus({ preventScroll: true });
}
const bar = createFilmBar({
  seconds: () => film?.long ?? 1,
  seek(at) { if (film) { film.at = clamp(at, 0, film.long - 0.05); film.t = -1; } },
  close: closeFilm,
  name: () => `${craft.plane.name.replace(/\W+/g, '-')}-${mission === 'landing' ? 'landing' : 'flight'}.mp4`,
  make: writeFilm,
}, () => turned);

/** Draws one moment of the film. `high`: the picture's height in points of an ordinary screen, for lamps and streaks. */
function paintFilm(f: Film, at: number, dt: number, aspect: number, points: number) {
  const { shot, t } = find(f.shots, at), { jet } = craft, step = dt * shot.rate, jump = f.t < 0 || t < f.t - 0.01 || t > f.t + step * 2 + 0.05, cutHere = shot.take !== f.take;
  if (jump) {
    // The threads and the smoke behind the jet began before this shot did.
    vapour.clear();
    for (let s = Math.max(record.from, t - 4), old = s; s < t; old = s, s += 0.05) {
      record.put(s, flight); ghostEye.copy(flight.pos).setY(flight.pos.y + 20);
      for (const n of record.notes) if (n.kind === 'touch' && n.t > old && n.t <= s) vapour.touch(flight, n.hard);
      vapour.update(0.05, flight, ghostEye, s);
    }
  }
  record.put(t, flight);
  if (!jump) for (const n of record.notes) if (n.kind === 'touch' && n.t > f.t && n.t <= t) vapour.touch(flight, n.hard);
  f.t = t; f.take = shot.take; f.clock += step;
  f.cameras(f.shots, shot, t, aspect, flight, pose);
  eye.position.copy(pose.pos); eye.up.copy(pose.up); eye.fov = pose.fov; eye.aspect = aspect; eye.lookAt(pose.look); eye.updateProjectionMatrix(); eye.updateMatrixWorld();
  jet.group.position.copy(flight.pos); jet.group.quaternion.copy(flight.quat); jet.group.visible = true;
  jet.update(flight, 1e4 + f.clock); jet.bombs(flight.stores); jet.gun(0, false);
  jet.shadow.render(renderer, jet.group, world, Math.max(0, flight.heightAboveGround), drawnHeight);
  vapour.update(step, flight, eye.position, 1e4 + f.clock, craft.jet.flex());
  land.update(eye.position, renderer.domElement.height / points, 1e4 + f.clock); shine(); rush.group.visible = true; rush.update(eye.position, STILL, points * aspect, points);
  sun.position.copy(SUN_DIR).multiplyScalar(40).add(flight.pos); sun.target.position.copy(flight.pos);
  clouds.sort(eye.position, 0, jump || cutHere);
  airport.update(eye.position, renderer.domElement.height / points, 1e4 + f.clock, flight, craft.plane.id, way);
  renderer.toneMappingExposure = DAYLIGHT; renderer.clear(); renderer.render(world, eye);
}
/** Darkness at the beginning and the end, and how clearly the jet's name stands in the picture */
const veil = (at: number, long: number) => clamp(1 - at / 0.6, 0, 1) + clamp(1 - (long - at) / 0.9, 0, 1), named = (at: number) => clamp((at - 0.7) / 0.6, 0, 1) * clamp((4.2 - at) / 0.7, 0, 1);

/** The sounds that belong to this moment of the film, in the game's own voice or for the file */
function hearFilm(s: Sound, f: Film, f_: Flight, state: { t: number; take: number }, at: number, picture: Pose, aspect: number) {
  const { shot, t } = find(f.shots, at), jump = t < state.t - 0.01 || t > state.t + 0.6;
  record.put(t, f_); f.cameras(f.shots, shot, t, aspect, f_, picture);
  if (jump) s.hush();
  else for (const n of record.notes) if (n.t > state.t && n.t <= t) {
    if (n.kind === 'touch') s.touchdown(n.hard);
    // A voice is heard only if it can finish before the film leaves this stretch of the flight.
    else if (f.shots.every((x) => x.rate === 1 || x.to < n.t || x.from > n.t + n.length) && whole(f.shots, n.t, n.t + n.length)) s.speak(n.from, n.length, n.clear);
  }
  state.t = t;
  const far = picture.pos.distanceTo(f_.pos);
  s.update(f_, craft.plane.sound, true, true, 0, { far, coming: shot.eye === 'gate' || shot.eye === 'touch' || shot.eye === 'front' || shot.eye === 'pass' ? v.copy(picture.pos).sub(f_.pos).dot(f_.vel) / Math.max(far, 1) : 0 });
}
/** Whether the film shows the flight from a to b without a gap */
function whole(shots: Shot[], a: number, b: number) { let t = a; for (const s of shots) if (s.from <= t + 0.01 && s.to > t) t = s.to; return t >= b; }

const heard = { t: -1, take: -1 }, seenPose: Pose = { pos: new Vector3(), look: new Vector3(), up: new Vector3(), fov: 50 };
function showFilm(dt: number) {
  const f = film!;
  if (!bar.playing) dt = 0;
  // A film that has ended begins again.
  else if (f.at >= f.long - 0.03) { f.at = 0; f.t = -1; }
  else if ((f.at += dt) >= f.long - 0.02) { f.at = f.long - 0.02; bar.end(); }
  if (bar.playing) hearFilm(sound, f, flight, heard, f.at, seenPose, width / height); else { sound.update(flight, craft.plane.sound, false, true); sound.hush(); }
  paintFilm(f, f.at, dt, width / height, height);
  bar.show(f.at, bar.playing ? veil(f.at, f.long) : 0, named(f.at));
}

/** The whole film's sound, reckoned ahead */
async function filmSound(f: Film, aspect: number) {
  const ghost = new Flight(), state = { t: -1, take: -1 }, there: Pose = { pos: new Vector3(), look: new Vector3(), up: new Vector3(), fov: 50 };
  ghost.spec = flight.spec;
  await sound.tune();
  const track = await Sound.film(sound, f.long, (s, at) => hearFilm(s, f, ghost, state, Math.min(at, f.long - 0.01), there, aspect)).catch((e) => { console.error(e); return null; });
  if (track) for (let c = 0; c < track.numberOfChannels; c++) { const d = track.getChannelData(c), n = track.sampleRate; for (let i = 0; i < n * 0.4; i++) d[i] *= i / (n * 0.4); for (let i = 0; i < n; i++) d[d.length - 1 - i] *= i / n; }
  return track;
}

async function writeFilm(shape: 'wide' | 'tall', progress: (k: number) => void, stopped: () => boolean) {
  const f = film!, back = f.at, [w, h] = shape === 'wide' ? [1920, 1080] : [1080, 1920], aspect = w / h, page = document.createElement('canvas');
  page.width = w; page.height = h;
  const g = page.getContext('2d', { alpha: false })!, quick = desk, sharp = quick ? 1.5 : 1;
  sound.update(flight, craft.plane.sound, false, true); sound.hush();
  try {
    const track = await filmSound(f, aspect);
    if (stopped()) return null;
    stage.classList.add('making');
    renderer.setPixelRatio(1); renderer.setSize(w * sharp, h * sharp, false); g.imageSmoothingQuality = 'high';
    f.t = f.take = -1; f.clock = 0;
    const unit = Math.min(w, h) / 1080;
    return await makeMovie({ width: w, height: h, rate: quick ? 60 : 30 }, f.long, track, (at, step) => {
      paintFilm(f, at, step, aspect, 900 * (aspect < 1 ? 1.4 : 1));
      g.drawImage(renderer.domElement, 0, 0, w, h);
      const name = named(at);
      if (name) {
        g.globalAlpha = name; g.fillStyle = '#fff'; g.shadowColor = '#000a'; g.shadowBlur = 16 * unit; g.textBaseline = 'alphabetic';
        const x = 70 * unit, y = h - (aspect < 1 ? 330 : 120) * unit, face = '"Barlow Semi Condensed", Arial, sans-serif';
        g.font = `700 ${84 * unit}px ${face}`; g.fillText(craft.plane.name, x, y);
        g.font = `500 ${38 * unit}px ${face}`; g.fillText(say("Shahrisabz valley, Uzbekistan [Shahrisabz vodiysi, O'zbekiston]"), x, y + 54 * unit);
        g.font = `500 ${20 * unit}px ${face}`; g.fillText('Copernicus Sentinel-2, 2025 (modified)', x, y + 86 * unit);
        g.shadowBlur = 0; g.globalAlpha = 1;
      }
      const dark = Math.min(1, veil(at, f.long));
      if (dark) { g.globalAlpha = dark; g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.globalAlpha = 1; }
      return page;
    }, progress, stopped);
  } finally { f.at = back; f.t = -1; screenFilm(); last = performance.now(); }
}
$('watch').addEventListener('click', openFilm);
const picture = createTrackPage(hand);
$('path').addEventListener('click', () => {
  const w = wayOf(record), secs = Math.round(record.to - record.from), title = outcome.title || MISSIONS.find((c) => c.id === mission)!.name;
  void picture.open(w, { title, jet: craft.plane.name, score: outcome.score, facts: [['Time [Vaqt]', `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`], ["Distance [Yo'l]", `${(w[w.length - 1].far / 1000).toFixed(1)} km`], ['Top speed [Eng katta tezlik]', `${Math.round(Math.max(...w.map((p) => p.speed)) * 3.6)} km/h`], ['Highest point [Eng baland joyi]', `${Math.round(Math.max(...w.map((p) => p.y)))} m`]] }, `lochin-${mission}.png`);
});
// The keys are the instructor's while the instructor flies, all but the one that looks from outside.
addEventListener('keydown', (e) => { if (e.code === 'KeyC' && !e.repeat && !e.ctrlKey && !e.metaKey && taught && mode === 'flying' && !film) nextView(); });

$('resume').addEventListener('click', resume);
$('again').addEventListener('click', () => { if (mission === 'learn') learn(lessonAgain); else start(mission, 0, taught); });
$('mentor').addEventListener('click', () => start('landing', 0, true));
// Seen enough: the same landing, with the player's own hands.
$('seen').addEventListener('click', () => start('landing'));
$('quit').addEventListener('click', () => {
  menu();
  // Asked once, by Telegram's own window, when the player has flown enough to want to come back.
  if (flown > 1 && tg.canPin && !saved('pin-asked')) { save('pin-asked', '1'); tg.pin(); }
});
function ignite() { if (mode === 'flying' && flight.cold && !way.home) { flight.ignite(); $('engine').hidden = true; sound.click(); thump('medium'); } }
$('engine').addEventListener('click', ignite);
addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.repeat && mode === 'flying' && flight.cold) { e.preventDefault(); ignite(); } });
const screenButtons = [$('full'), $('screen')];
for (const b of screenButtons) {
  b.addEventListener('click', () => {
    if (inTelegram && tg.canFill) { tg.fill(!tg.full); return; }
    void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => { for (const s of screenButtons) s.hidden = true; });
  });
}
const filled = () => {
  const own = inTelegram && tg.canFill;
  $('screen').hidden = !own && !document.fullscreenEnabled;
  // A phone in Telegram is full already: the switch in the settings is enough there.
  $('full').hidden = $('screen').hidden || (own && tgPhone);
  $('screen').setAttribute('aria-checked', String(own ? tg.full : !!document.fullscreenElement));
  $('pin').hidden = !tg.canPin;
};
tg.onChange(filled);
$('pin').addEventListener('click', () => tg.pin());
document.addEventListener('fullscreenchange', filled); filled();
const hear = (on: boolean) => { sound.muted = !on; $('sound').setAttribute('aria-checked', String(on)); };
hear(saved('muted') !== '1');
const tongues = [...$('tongue').querySelectorAll('button')], chosenTongue = () => { for (const b of tongues) b.setAttribute('aria-checked', String(b.lang === spokenIn())); };
for (const b of tongues) b.addEventListener('click', () => {
  if (b.lang === spokenIn()) return;
  sound.hush(); speakIn(b.lang as Lang); save('lang', b.lang); chosenTongue();
  hintHigh = $('hint').offsetHeight; void sound.tune();
});
chosenTongue();
$('sound').addEventListener('click', () => { hear(sound.muted); save('muted', sound.muted ? '1' : '0'); });
/** Two more switches: the easy controls, and lightning for those whose eyes mind it */
function told() { $('easy').setAttribute('aria-checked', String(easy())); $('flash').setAttribute('aria-checked', String(saved('flash') !== '0')); }
$('easy').addEventListener('click', () => { save('easy', easy() ? '0' : '1'); assist.reset(); told(); });
$('flash').addEventListener('click', () => { save('flash', saved('flash') === '0' ? '1' : '0'); told(); });
told();
/**
 * A phone short of memory takes the picture away, often while the player reads a message in another app, and mostly gives it back.
 * The flight waits, paused. If nothing has come back after three seconds of looking at the page, only a new start helps.
 */
let lost = false, patience = 0;
const hope = () => {
  clearTimeout(patience);
  if (lost && !document.hidden) patience = window.setTimeout(() => {
    if (!lost) return;
    save('short', String(Date.now()));
    opening.broken("Your phone stopped the game [Telefon o'yinni to'xtatdi]", 'It ran out of memory. Close other apps and open the game again. Your progress is saved. [Xotira yetmay qoldi. Boshqa ilovalarni yopib, qayta oching. Natijalaringiz saqlangan.]', false);
  }, 3000);
};
renderer.domElement.addEventListener('webglcontextlost', () => { lost = true; if (mode === 'flying') pause(); hope(); });
document.addEventListener('visibilitychange', hope);
renderer.domElement.addEventListener('webglcontextrestored', () => {
  lost = false; clearTimeout(patience); redraw(); $('broken').hidden = true;
});
/** What is drawn only once, at the start or when the weather changes: three.js sends everything else again by itself. */
function redraw() {
  mirror = new PMREMGenerator(renderer);
  const shown = [...mirrored].find(([, sky]) => sky === reflections)![0];
  for (const w of [...[...mirrored.keys()].filter((w) => w !== weather), weather]) { setWeather(w); floor.material.color.set(LIGHT[w][4]); mirrored.set(w, mirror.fromScene(skyOnly, 0, 0.1, 5000).texture); }
  reflect(shown);
  airport.sun(); hall.renew();
}
function rest() {
  void keeper?.flush();
  if (mode === 'flying') pause();
  if (film && !bar.busy) bar.end();
  sound.update(flight, craft.plane.sound, false, true); if (film) sound.hush(); story.hush();
  sound.sleep();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) rest(); });
tg.onAway(rest);
if (inTelegram) {
  /** What leads one step back, the uppermost page first. A new page belongs in this list. */
  const BACK = ['shot-close', 'story-back', 'medals-close', 'settings-close', 'film-back', 'film-close', 'brief-close', 'sky-close', 'pick-close', 'yard-close', 'quit', 'entry', 'pause'].map($);
  const inSight = (e: HTMLElement) => !e.closest('[hidden]');
  onBack(() => BACK.find(inSight)?.click());
  setInterval(() => guide(!inSight($('menu')) || BACK.some(inSight), mode === 'flying'), 200);
}
// Any later tap wakes the sound again if the phone has stopped it.
document.addEventListener('pointerup', () => { if (mode !== 'menu') sound.start(); });
// The screens answer to a tap. A finger that moves looks around instead.
let tap: { id: number; x: number; y: number; at: number } | null = null;
stage.addEventListener('pointerdown', (e) => { tap = !e.button && !(e.target as Element).closest('button,#throttle,#stick,#pedals,#lesson,#dialog') ? { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp } : tap; });
stage.addEventListener('pointerup', (e) => {
  if (tap?.id !== e.pointerId) return;
  const quick = e.timeStamp - tap.at < 350 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 12; tap = null;
  // In a fight the thumb comes down in a hurry: beside a weapon's button it meant the button.
  const missed = ['fire', 'rocket', 'decoy', 'track'].some((b) => { const r = $(b).getBoundingClientRect(); return r.width > 0 && Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) < r.width / 2 + 18; });
  if (!quick || missed || mode !== 'flying' || outside || taught || flight.power <= 0.9) return;
  // The F-16's and F/A-18E's left screen turns its page.
  const swapped = craft.plane.id === 'f16' && touch.swapped, chart = swapped ? craft.cockpit.state : craft.cockpit.map;
  const [px, py] = craft.cockpit.under(e.clientX, e.clientY), [sl, st, sw, sh] = swapped ? craft.cockpit.map : craft.cockpit.state;
  const id = craft.plane.id;
  if ((id === 'f16' || id === 'f18') && px > sl && px < sl + sw && py > st && py < st + sh) {
    if (id === 'f16') touch.radar = !(touch.radar ?? (!flight.controls.gearDown && !flight.onGround)); else touch.controls = !(touch.controls ?? clean(flight));
    touch.x = px; touch.y = py; touch.at = performance.now(); nextPanel = nextDials = 0; return;
  }
  if (touch.press(px, py, performance.now(), craft.plane.id === 'f35' ? undefined : chart)) nextPanel = nextDials = 0;
});

// Slow phones get fewer pixels instead of fewer frames, and with them fine ground only from closer by: more than half of the drawing time goes there.
const pace = createPace();
function adapt(dt: number) {
  if (dt > 1) return;
  const max = sharpest(), next = pace.step(dt, ratio, max);
  if (next !== ratio) {
    ratio = next; THRIFT.value = ratio > max * 0.8 ? 1 : ratio > max * 0.6 ? 2 : 3.5;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, canvasHeight, false);
  }
}

/** How hard it rains where the jet is: from the grey lid down, not above it */
const falling = () => weather === 'rain' ? clamp((LID + 100 - flight.pos.y) / 500, 0, 1) : 0;
/** The landing light hangs on the nose leg: it shines as soon as the wheels are out, a little below the way the nose points. */
function shine() {
  const { uBeam, uBeamDir } = WEATHER, on = flight.gear > 0.6 && flight.power > 0.5 ? 1 : 0;
  uBeam.value.set(flight.pos.x, flight.pos.y - 1, flight.pos.z, on * 0.85);
  const { look } = craft.plane, lit = flight.afterburner; WEATHER.uFire.value.w = lit > 0.02 && flight.heightAboveGround < 80 ? (0.3 + 0.9 * lit) * (1 + 0.1 * Math.sin(clock * 53) * Math.sin(clock * 37)) : 0;
  v.set(0, look.nozzle.y, look.nozzle.flame - look.cg + 2.2).applyQuaternion(flight.quat).add(flight.pos); WEATHER.uFire.value.x = v.x; WEATHER.uFire.value.y = v.y; WEATHER.uFire.value.z = v.z;
  uBeamDir.value.set(0, flight.onGround ? -0.06 : -0.13, -1).normalize().applyQuaternion(flight.quat);
}
const STILL = new Vector3(), MIDDLE = { x: 0, y: 0 };
let last = performance.now(), nextPanel = 0, nextDials = 0, stopped = 0;

/** What the hands and the seat notice: levers, locks, wheels, the burner. */
const was = { gearDown: true, flaps: 0, brake: false, gear: 1, lit: false, at: new Vector3(), shaken: 0 };
function sense(dt: number) {
  const c = flight.controls, fresh = elapsed <= dt || was.at.distanceTo(flight.pos) > flight.speed * dt * 2 + 60;
  if (fresh) { pilot.reset(flight); readings.reset(flight); sight.blink(1, 0.5); }
  else {
    if (c.gearDown !== was.gearDown || c.flaps !== was.flaps || c.brake !== was.brake) { sound.click(); thump('light'); }
    // The legs are hung out or drawn in one after another, then the locks fall shut.
    if (flight.gear !== was.gear && (flight.gear === 0 || flight.gear === 1)) { sound.lockGear(outside); thump('medium'); pilot.knock(0.15); }
    const lit = flight.afterburner > 0.02;
    if (lit && !was.lit) { shake = Math.max(shake, 0.7); thump('medium'); }
    was.lit = lit;
    // The wing says that it has had enough.
    // Air breaking away from the wing is felt in the hand before it is seen, faster and harder the deeper the pull.
    const [from, hard] = flight.spec.ride?.buffet ?? [0.27, 1], deep = clamp((flight.alpha - from) / 0.2, 0, 1) * clamp(flight.indicated / 130, 0, 1);
    if (!flight.onGround && !taught && deep > 0.08 && clock - was.shaken > 0.3 - 0.19 * deep) { was.shaken = clock; thump(deep * hard > 0.9 ? 'medium' : 'light'); }
  }
  // A bump that lifts out of the seat, while the hand is still
  if (!fresh && !flight.onGround && !taught && Math.abs(pilot.bump) > 0.23 && Math.abs(c.pitch) < 0.25 && clock - was.shaken > 0.45) { was.shaken = clock; thump('light'); }
  Object.assign(was, { gearDown: c.gearDown, flaps: c.flaps, brake: c.brake, gear: flight.gear }); was.at.copy(flight.pos);
  readings.update(dt, flight);
  flight.cloud = Math.max(inCloud(flight.pos), 0.5 * inDeck(flight.pos.y));
  pilot.update(dt, flight, (force, nose) => { sound.joint(force, outside); if (nose) thump('medium'); });
}

/** Whether the world outside has something that the screen has not drawn yet */
let unseen = true;
/** The hangar stands open at once. Behind it the world is made ready piece by piece, one a frame, so that nothing stands still meanwhile; a flight that begins sooner simply makes the rest itself. */
let pieces: Object3D[] | null = null, making: Promise<unknown>[] = [], made = false, painted = 0;
function behind() {
  if (++painted < 3) return false;
  if (made) return true;
  // The sparks too: a tail that scrapes must not wait for them.
  pieces ??= [...world.children.filter((o) => (o.visible || o === decoys.group) && !(o as Light).isLight), craft.jet.group];
  const next = pieces.shift();
  // The jet stands in the hangar now, and is lit there by other lamps.
  if (next) making.push(renderer.compileAsync(next, eye, world).catch(() => { /* the first picture makes it */ }));
  else if (making.length) { const all = making; making = []; void Promise.all(all).then(() => { made = true; }); }
  return false;
}
/** Out of the hangar, into the world */
function roll() { hall.give(reflections); world.add(craft.jet.group); eye.near = 3; }
function indoors(dt: number) {
  const { jet } = craft;
  jet.group.position.copy(flight.pos); jet.group.quaternion.copy(flight.quat); jet.group.visible = true;
  jet.update(flight, clock); jet.bombs(2); jet.gun(0, false);
  hall.take(jet.group, flight.pos);
  parade(dt); eye.updateMatrixWorld();
  renderer.toneMappingExposure = DAYLIGHT; renderer.clear(); hall.draw(eye);
  canopy.draw(0, 0, 0, 0, width / 2, canvasHeight / 2, width, canvasHeight, false); glass.draw(eye, flight.quat, 0, width, canvasHeight);
  sight.draw(dt, 0, 0, width / 2, height / 2, false);
  if (!$('radio').hidden) { $('radio').hidden = true; put($('radio').lastElementChild!, ''); }
  heardAt.forget();
  sound.update(flight, craft.plane.sound, false, outside, pilot.strain, undefined);
}

function frame(now: number) {
  requestAnimationFrame(frame);
  // Even at a few frames a second the jet must cover its true distance; only a frozen page is skipped.
  const dt = Math.min((now - last) / 1000, 0.5);
  if (!film) adapt((now - last) / 1000);
  last = now;
  if (film) { if (!bar.busy) showFilm(dt); return; }
  clock += dt;

  if (entry.on && entry.t > ENTRY) leaveAce();
  if (mode === 'flying' && !entry.on && !(mission === 'learn' && lesson.still)) {
    elapsed += dt;
    if (!taught) controls.update(dt);
    if (!taught && easy() && !flight.onGround && pilot.out <= 0) { const { x, y } = controls.hand(); assist.fly(flight, x, y, dt, mission === 'strike' ? strike.passed || strike.phase === 'home' : mission !== 'race' && mission !== 'low', mission === 'race' || (mission === 'strike' && strike.led(flight)) ? GORGE : null, mission === 'race' || strike.phase === 'attack'); } else assist.reset();
    const wide = taught || pilot.out > 0 ? null : mission === 'duel' ? duel.miss(flight, apart_) : mission === 'range' ? range.miss(flight, apart_) : null; if (wide) steady.aim(flight, wide.right, wide.up, dt); else steady.reset();
    if (pilot.out > 0) Object.assign(flight.controls, { pitch: 0, roll: 0, yaw: 0 });
    // Between rock walls it is switched off, as its pilots may: it only knows the way straight on, and would pull out of every bend.
    if (taught || mission === 'race' || mission === 'strike') guard.reset(); else if (guard.fly(flight, dt)) assist.reset(); // else the easy controls gather up what they could not do meanwhile, and push the nose down again after it
    stir(dt); flight.recoil = gunner()?.firing ? craft.plane.gun.recoil : 0;
    if (taught) for (let left = dt; left > 1e-4; left -= 1 / 30) { const step = Math.min(left, 1 / 30); teacher.fly(step, flight); flight.update(step); } else flight.update(dt);
    way.update(flight.pos, flight.onGround, flight.attitude().heading, flight.speed);
    if (FILMED.includes(mission) && !flight.crash && !way.home) record.push(elapsed, flight);
    if (controls.rocket()) {
      if (mission === 'strike') { if (strike.drop(flight)) { sound.eject(); thump('heavy'); shake = Math.max(shake, 0.6); } }
      else if (mission === 'duel') { duel.launch(flight); }
      else if (range.launch(flight)) { sound.whoosh(); thump('light'); }
    }
    if (mission === 'strike') {
      const press = controls.fire();
      if (press && !pressed && strike.flare(flight)) { sound.flare(); thump('light'); }
      pressed = press;
      strike.update(dt, flight, (at, what) => {
        ground.burst(at, what);
        const far = at.distanceTo(flight.pos);
        bang(at, what === 'hit' ? 'big' : 'small', what === 'hit' ? clamp(1.9 - far / 1500, 0.3, 1.6) : clamp(1.4 - far / 700, 0, 1)); arrive();
      }, (at) => bang(at, 'rocket'));
      for (let i = 0; i < strike.thrown; i++) sound.flare();
      const threat = strike.threat(flight);
      if (threat && clock > beep) { sound.lock(); beep = clock + clamp(threat.far / 4000, 0.12, 0.6); }
    }
    if (mission === 'race') race.update(dt, flight, (what) => { if (what === 'through') { sound.chime(true); thump('light'); } else { sound.chime(false); thump('medium'); } });
    if (mission === 'low') low.update(dt, flight, (what) => { sound.chime(what === 'more'); thump('light'); });
    if (beside(mission)) meet.update(dt, flight, (what) => { if (what === 'hold' && mission === 'refuel') { sound.clunk(); thump('medium'); } else if (what === 'slip') { if (mission === 'refuel') sound.clunk(); } else { sound.chime(true); thump('light'); } });
    if (mission === 'range') range.update(dt, flight, controls.fire(), rattle, (at, colour) => { balloons.burst(at, colour); sound.pop(); thump('light'); });
    if (mission === 'duel') {
      if (controls.decoy() && duel.flare(flight)) { sound.flare(); thump('light'); }
      const held = duel.lock >= 1;
      duel.update(dt, flight, controls.fire(), rattle, (what, at) => {
        rivals.show(what, at);
        const far = at.distanceTo(flight.pos), near = clamp(1.4 - far / 700, 0, 1);
        if (what === 'kill') { bang(at, 'big', near); arrive(); }
        else if (what === 'doors') { sound.clunk(); thump('light'); }
        else if (what === 'drop') { sound.eject(); thump('medium'); shake = Math.max(shake, 0.35); }
        else if (what === 'lit') { sound.ignite(outside); thump('heavy'); shake = Math.max(shake, 0.9); }
        else if (what === 'pass') { thump('medium'); shake = Math.max(shake, 0.7); }
        else if (what === 'launch') bang(at, 'rocket');
        else if (what === 'hit') { bang(at, 'round'); thump('light'); }
        else if (what === 'struck') { slipped = clock + 0.42; sound.clunk(); thump('medium'); shake = Math.max(shake, 0.8); }
        else if (what === 'air') { bang(at, 'small', near); arrive(); }
      });
      if (duel.mark === 2 && !entry.seen && duel.phase === 'fight') enterAce();
      const fallen = entry.over || duel.phase !== 'fight' ? undefined : duel.foes.find((e) => e.ace && e.life <= 0 && !e.gone);
      if (fallen) enterLast(fallen);
      if (!held && duel.lock >= 1 && duel.chosen === 'radar') sound.held();
      for (let i = 0; i < duel.thrown; i++) sound.flare();
      sound.seeker(duel.phase === 'fight' && duel.target && duel.chosen === 'heat' && duel.left.heat ? duel.lock : null);
      const threat = duel.threat(flight);
      if (threat && clock > beep) { sound.lock(); beep = clock + clamp(threat.far / 4000, 0.12, 0.6); }
      else if (!threat && duel.spiked && clock > beep) { sound.spike(); beep = clock + 0.42; }
      contacts.length = 0;
      if (duel.mate.life > 0) contacts.push({ at: duel.mate.pos, vel: duel.mate.vel, kind: 'friend' });
      contacts.push({ at: duel.plane.pos, vel: duel.plane.vel, kind: 'friend' });
      // Enemies last: they are drawn over friends, and the chosen one over them all.
      for (const e of duel.alive) if (e !== duel.target) contacts.push({ at: e.pos, vel: e.vel, kind: 'jet' });
      if (duel.target && duel.alive.includes(duel.target)) contacts.push({ at: duel.target.pos, vel: duel.target.vel, kind: 'chosen' });
      for (const m of duel.missiles) if (!m.foe) contacts.push({ at: m.at, vel: m.way, kind: 'missile' });
    }
    arrive();
    shake = Math.max(0, shake - dt * 2);
    watching = false; verdict = null;
    if (!outside) passing = false;
    sense(dt);
    if (flight.onGround && !wasOnGround) {
      const hit = flight.touchdown?.sinkRate ?? 1;
      shake = Math.min(3, 0.6 + hit * 0.45); pilot.knock(hit);
      sound.touchdown(hit, outside, outside && passing ? eye.position.distanceTo(flight.pos) : 0); record.notes.push({ t: elapsed, kind: 'touch', hard: hit });
      vapour.touch(flight, hit);
      thump(hit > 3 ? 'heavy' : 'medium');
    }
    if (flight.scraping && (grind -= dt) <= 0) { grind = 0.13; sound.scrape(outside); shake = Math.max(shake, 0.9); thump('medium'); }
    // Seen from outside the tail pipe throws sparks.
    if (flight.scraping && outside) { lit = clock; const [far, deep] = flight.spec.feet.tail; v.set(0, -deep, far).applyQuaternion(flight.quat).add(flight.pos); v.y = drawnHeight(v.x, v.z) + 0.1; decoys.sparks(v, flight.vel, Math.min(24, Math.ceil(flight.speed * dt * 8))); }
    wasOnGround = flight.onGround;
    stopped = flight.touchdown && flight.onGround && flight.speed < 3 ? stopped + dt : 0;
  }

  if (replay > 0 && (replay -= dt) <= 0 && mode === 'over') praise();
  if (mode === 'menu') { watching = false; verdict = null; }
  if (verdict && clock > due) { verdict(); verdict = null; }
  const after = epilogue(); $('entry').classList.toggle('after', after); $('entry').hidden = !entry.on && !after;
  if (mode === 'over' && watching && (duel.fate || (mission === 'duel' && duel.phase === 'lost'))) duel.drift(dt, flight, (what, at) => { rivals.show(what, at); if (what === 'wreck') { snap = true; sound.blast(true); } });
  // A jet that came down wrong ploughs on for a moment before it stands.
  sliding = mode === 'over' && watching && flight.crash ? flight.skate(dt) : 0;
  if (sliding > 4 && (dusty += dt) > 0.05) { dusty = 0; const r = flight.onPavement() ? 0.35 : 1; smoke.puff(v.copy(flight.pos).setY(drawnHeight(flight.pos.x, flight.pos.z) + 0.3), push.copy(flight.vel).multiplyScalar(0.25).setY(1.5), 1.6 + r, 2.2, 4 * r + 1.5, 0.42 * r); }
  // Metal on concrete: it grinds and throws sparks for as long as it slides.
  const metal = sliding > 3 && SHARP.includes(flight.crash!) && flight.onPavement();
  if (metal) {
    lit = clock; v.copy(flight.pos).addScaledVector(push.copy(flight.vel).normalize(), -4).setY(drawnHeight(flight.pos.x, flight.pos.z) + 0.12);
    decoys.sparks(v, flight.vel, Math.min(30, Math.ceil(sliding * dt * 11)));
    if ((grind -= dt) <= 0) { grind = 0.13; sound.scrape(true); }
  }
  // In the hangar nothing else is drawn; the airfield is drawn once behind it whenever something of it is new, so that the flight begins without a stop.
  if (mode === 'menu' && !(unseen && behind())) { indoors(dt); return; }
  if (craft.jet.group.parent !== world) roll();
  unseen = false;
  const { jet, cockpit, screens } = craft;
  jet.group.position.copy(flight.pos);
  jet.group.quaternion.copy(flight.quat);
  jet.update(flight, clock); jet.bombs(mode === 'menu' ? 2 : flight.stores); jet.gun(dt, mode === 'flying' && !!gunner()?.firing);

  const inside = mode !== 'menu' && !outside;
  jet.group.visible = !inside && !(watching && (flight.crash === 'terrain' || duel.fate?.gone || (mission === 'duel' && duel.phase === 'lost' && !duel.fate)));
  if (wreck?.group.visible) {
    wreck.group.visible = watching;
    // It burns on: soot keeps rising from the spot.
    for (smoulder += dt; smoulder > 0.13; smoulder -= 0.13) wreck.burst(v.copy(flight.pos).setY(drawnHeight(flight.pos.x, flight.pos.z) + 1), 'soot');
    wreck.update(dt, renderer.domElement.height / 2);
  }
  // From the cockpit the shadow is only in sight close to the ground.
  if (!inside || flight.heightAboveGround < 300) jet.shadow.render(renderer, jet.group, world, Math.max(0, flight.heightAboveGround), drawnHeight);
  else jet.shadow.quad.visible = false;
  widen(dt);
  placeCamera(dt);
  eye.updateMatrixWorld();
  if (mode === 'flying') vapour.update(dt, flight, eye.position, clock, craft.jet.flex());
  land.update(eye.position, ratio, clock, eye.getWorldDirection(toward));
  const flow = entry.on && entry.last ? dt * SLOW : dt;
  if (balloons.group.visible && mode !== 'paused') { balloons.update(dt, range, clock); if (mode !== 'flying') range.firing = false; }
  if (rivals.group.visible && mode !== 'paused') { if (mode !== 'flying') { duel.firing = false; duel.shells.length = 0; } rivals.update(flow, duel, clock, renderer.domElement.height / 2, eye, flight); }
  const gun = mode === 'menu' ? null : gunner();
  gunfire.group.visible = !!gun;
  if (gun && mode !== 'paused') gunfire.update(dt, gun, flight, eye.position, gun === duel ? duel.shells : undefined);
  if (ground.group.visible && mode !== 'paused') {
    ground.update(dt, strike, renderer.domElement.height / 2);
    if (leader) {
      if (replay > 0) leader.group.visible = false;
      leader.group.position.copy(strike.lead.pos); leader.group.scale.setScalar(larger(strike.lead.pos.distanceTo(eye.position), eye.projectionMatrix.elements[5] * renderer.domElement.height / 2)); leader.group.quaternion.copy(strike.lead.quat);
      leading.pos.copy(strike.lead.pos); leading.mime(strike.lead.quat, null, 0, strike.lead.speed, dt); leading.labour(strike.lead.speed, dt); leader.update(leading, clock);
      mist.group.visible = leader.group.visible; mist.update(dt, leading, eye.position, clock, leader.flex(), leader.group.scale.x); leader.bombs(strike.lead.dropped ? 1 : 2);
    }
  }
  if (course3.group.visible && mode !== 'paused') course3.update(dt, race, eye.position, clock);
  if (big.group.visible && mode !== 'paused') big.update(dt, meet, flight, renderer.domElement.height / 2, eye);
  decoys.group.visible = ground.group.visible || rivals.group.visible || clock - lit < 1;
  if (decoys.group.visible && mode !== 'paused') decoys.update(flow, mission === 'duel' ? duel.flares : [strike.flares], renderer.domElement.height / 2);
  smoke.points.visible = (watching && !!flight.crash) || balloons.group.visible || ground.group.visible || rivals.group.visible;
  if (smoke.points.visible && mode !== 'paused') smoke.update(dt, renderer.domElement.height / 2);
  rush.group.visible = mode !== 'menu';
  rush.update(eye.position, watching || (outside && passing) ? STILL : flight.vel, width, canvasHeight, falling());
  rise();
  // Under the lamps of the apron and the shelters the jet is lit as what stands round it is.
  if (weather === 'night') { const lamp = flight.heightAboveGround < 12 ? lampBy(flight.pos.x, flight.pos.z)[3] : 0; lightUp(weather, weather, 0); dome.intensity += 0.55 * lamp; dome.color.lerp(tint.set(0xffe6b8), Math.min(1, lamp * 2)); dome.groundColor.lerp(tint.set(0x8a7a60), Math.min(1, lamp * 2)); }
  sun.position.copy(SUN_DIR).multiplyScalar(40).add(flight.pos);
  sun.target.position.copy(flight.pos);
  clouds.sort(eye.position, now);
  shine();
  if (mode !== 'paused') storm.update(dt, eye.position, weather === 'rain' && mode === 'flying' && calm === 1 && saved('flash') !== '0');
  airport.update(eye.position, ratio, clock, flight, craft.plane.id, way);

  const sighted = nightSight();
  renderer.clear();
  renderer.render(world, eye);
  if (mode === 'menu') { indoors(dt); return; }
  quarry(inside && tall); glance(inside && tall);
  const own = { side: gaze.side, wide: 2 * Math.atan(Math.tan(eye.fov * Math.PI / 360) * eye.aspect), beam: WEATHER.uBeam.value.w / 0.85, flame: flight.afterburner };
  if (inside && tall) {
    haze.draw(renderer, eye, flight.quat, canopy.white, flight.speed, mode === 'paused' ? 0 : dt, amplified && !$('nvc').hidden, own);
    // The cameras sit outside on the jet: through them the pilot looks down through the floor.
    // Goggles sit on the head: the own jet stays in their way.
    if (!sighted) drawOwn(); else if (craft.plane.id !== 'f35') { renderer.toneMappingExposure = DAYLIGHT; drawOwn(); }
    turnedEye.copy(eye.quaternion); eye.quaternion.copy(straight); eye.updateMatrixWorld();
  }
  if (inside) readings.check(flight);
  if (inside && now > nextDials) {
    nextDials = now + 32;
    if (mission === 'duel') touch.stores = [{ name: 'RADAR', left: duel.left.radar, of: DUEL.radar }, { name: 'HEAT', left: duel.left.heat, of: DUEL.heat }, { name: 'GUN', left: duel.rounds, of: craft.plane.gun.rounds }, { name: 'FLARE', left: duel.decoys.left, of: DUEL.flares }];
    else if (mission === 'range') touch.stores = [{ name: 'GUN', left: range.rounds, of: craft.plane.gun.rounds }];
    if (now > nextPanel) { nextPanel = now + 100; touch.swapped = mission === 'range' && !wide; screens.draw(flight, cockpit.small, taught ? undefined : found()); }
    cockpit.draw(flight);
    cockpit.light(flight.quat, canopy.white);
  }

  // Rain falls from the grey lid down, not above it. A cloud is white from the inside, and darker on the panel.
  const flown = mode === 'flying' || mode === 'paused', look_ = inside ? view.boresight : MIDDLE;
  if (!inside) { MIDDLE.x = width / 2; MIDDLE.y = canvasHeight / 2; }
  canopy.draw(mode === 'paused' ? 0 : dt, flown && !entry.on ? inCloud(eye.position) * (1 - inDeck(eye.position.y)) : 0, inside && flown ? falling() : 0, flight.speed, look_.x, look_.y, width, canvasHeight, inside, amplified && !$('nvc').hidden,
    inside ? own : null, inside && tall);
  glass.draw(eye, flight.quat, inside && flown && !entry.on ? 1 - canopy.white : 0, width, canvasHeight);
  cheer();
  if (entry.on) { if (mode === 'flying') radio.update(dt, { flight, plane: craft.plane, mission: helped(), elapsed, range, strike, duel, race, meet, way, low, trial, weather, taught, chapter }); }
  else if (mode === 'flying') {
    controls.show(taught);
    hud.alarm((mission === 'duel' && !!duel.threat(flight)) || (mission === 'strike' && !!strike.threat(flight)));
    hud.wake(inside ? flight.power : 1);
    if (inside) {
      hud.draw(flight, eye, view, mission === 'duel' ? duel : mission === 'range' && craft.plane.id === 'f35' ? range : undefined);
      // The F-35's figures stand in the helmet and turn with it, see glance: those ahead go out before the others come.
      if (view.symbols.helmet && tall) hud.fade(1 - smooth((Math.max(Math.abs(gaze.side), gaze.up) - 0.18) / 0.14));
    }
    else hud.drawOutside(flight, skyTop() + (wide && !(desk && width < 1000) ? 0 : wide ? 54 : 26));
    if (mission === 'range') {
      hud.drawRange(range, flight, eye, canvasHeight, skyTop(), craft.plane.id === 'f35', inside ? view : null);
      const rounds = range.loading ? `${Math.ceil(range.loading)} s` : String(range.rounds);
      if ($('fire-count').textContent !== rounds) $('fire-count').textContent = rounds;
      const left = String(range.rockets), count = $('rocket-count');
      if (count.textContent !== left) { count.textContent = left; ($('rocket') as HTMLButtonElement).disabled = !range.rockets; }
    }
    if (mission === 'strike') {
      hud.drawStrike(strike, flight, eye, canvasHeight, skyTop(), inside ? view : null);
      const flares = String(strike.flaresLeft);
      if ($('fire-count').textContent !== flares) $('fire-count').textContent = flares;
      const left = String(strike.carried), count = $('rocket-count');
      if (count.textContent !== left) count.textContent = left;
      ($('rocket') as HTMLButtonElement).disabled = !strike.carried;
    }
    if (mission === 'low') hud.drawLow(low, flight, skyTop(), inside ? view : null);
    if (inside && weather === 'fog' && craft.plane.id === 'f35') hud.drawRunway(flight, eye, canvasHeight, view);
    if (mission === 'race') hud.drawRace(race, flight, eye, canvasHeight, skyTop(), inside ? view : null);
    if (beside(mission)) hud.drawMeet(meet, flight, eye, canvasHeight, skyTop(), inside ? view : null, !visor.hidden && !!view.symbols.helmet);
    if (mission === 'duel') {
      hud.drawDuel(duel, flight, eye, canvasHeight, skyTop(), inside ? view : null);
      const set = (id: string, text: string) => { if ($(id).textContent !== text) $(id).textContent = text; };
      set('fire-count', duel.loading ? `${Math.ceil(duel.loading)} s` : String(duel.rounds)); set('rocket-count', String(duel.missilesLeft)); set('decoy-count', String(duel.decoys.left));
      ($('rocket') as HTMLButtonElement).disabled = !duel.missilesLeft; ($('decoy') as HTMLButtonElement).disabled = !duel.decoys.left;
    }
    if (clock < slipped) hud.glitch((slipped - clock) / 0.42);
    const text = worded(taught ? 'The instructor has the controls. Just watch [Ustoz uchyapti, siz qarab turing]' : guard.on ? "Auto recovery: the jet pulls up by itself [Avtomat qutqarish: samolyot o'zi ko'tarilyapti]" : guard.since < 2.5 && !flight.pullUp && !flight.stalling ? 'Recovered: you have control [Qutqarildi: boshqaruv sizda]' : pilot.out > 0 ? "You're blacking out: let go, it will pass [Ko'z oldingiz qorong'ilashdi: qo'yib yuboring, o'tib ketadi]" : pilot.tired > 0.6 && flight.load > 6 ? "You're graying out: ease off the turn [Ko'zingiz qorong'ilashyapti: burilishni bo'shating]" : flight.drained > FEED - 3.5 && flight.load < (flight.up.y > 0 ? -0.5 : 0.1) && !flight.pullUp ? (flight.up.y > 0 ? 'Stop pushing! No fuel reaches the engine [Burunni pastga bosmang! Dvigatelga yoqilg\'i yetmayapti]' : 'Roll upright! No fuel reaches the engine [Samolyotni to\'g\'rilang! Dvigatelga yoqilg\'i yetmayapti]') : (mission === 'strike' && !flight.stalling && !(flight.pullUp && strike.phase === 'run') && strike.hint(flight, desk, elapsed)) || (mission === 'race' && !flight.stalling && race.hint(desk)) || (trial === 'glide' && !flight.onGround && !flight.pullUp && (flight.stalling ? 'Low speed! Lower the nose [Tezlik kam! Burunni pastga tushiring]' : gliding(flight, (touch, keys) => (desk ? keys : touch), elapsed))) || (mission === 'low' && !flight.stalling && !flight.pullUp && low.hint(flight, desk)) || (beside(mission) && !flight.stalling && !flight.pullUp && meet.hint(desk)) || (mission === 'duel' && !flight.stalling && !flight.pullUp && duel.hint(flight, desk)) || hint(flight, craft.plane, helped(), elapsed, desk, way, easy()), hands());
    if (said !== text) { said = text; put($('hint'), text); hintHigh = $('hint').offsetHeight; }
    placeRadio(inside);
    if (mission === 'learn') lesson.update(dt, flight, controls.look(), true);
    else radio.update(dt, { flight, plane: craft.plane, mission: helped(), elapsed, range, strike, duel, race, meet, way, low, trial, weather, taught, chapter });
    if (taught) point(inside);
    $('engine').hidden = !flight.cold || way.home;
    if (flight.crash) crashed(flight.crash);
    else if (mission === 'range' && range.left === 0) practised();
    else if (mission === 'duel' && duel.phase !== 'fight') fought();
    else if (mission === 'low' && low.phase === 'done') skimmed();
    else if (mission === 'race' && race.phase === 'done') raced();
    else if (beside(mission) && (meet.phase === 'done' || meet.phase === 'lost')) met();
    else if (mission === 'strike' && (strike.phase === 'done' || strike.phase === 'lost')) struck();
    else if (way.home) {
      // In the stand, or as near to it as makes no difference: the engine runs out, then the flight is over.
      if (way.left < 12 && flight.speed < 0.3 && flight.running) { flight.cut(); flight.controls.brake = true; flight.controls.throttle = 0; sound.click(); thump('medium'); }
      if (flight.cold) parked();
    }
    else if (!way.active && flight.touchdown && flight.onGround && flight.speed < 22 && flight.pos.x > RUNWAY.halfWidth && chapter < 0 && !taught && mission !== 'learn' && flight.running && vacated(flight.pos.x, flight.pos.z, flight.attitude().heading)) {
      way.back(vacated(flight.pos.x, flight.pos.z, flight.attitude().heading)!); told_ = false;
    }
    else if (stopped > 0.6 && mission !== 'learn') landed();
    else if (chapter >= 0 && mission === 'takeoff' && (risen_ = flight.heightAboveGround > 450 && flight.gear < 0.02 ? risen_ + dt : 0) > 3 && !radio.text) departed();
    // Outside the story the lesson goes on to the first turn. Whoever does not turn has seen enough after a while, too.
    else if (leaving && (flight.touchdown || (flight.heightAboveGround > 450 && !flight.controls.gearDown))) leaving = false;
    else if (chapter < 0 && mission === 'takeoff' && (risen_ = !flight.onGround && (hasTurned(flight) || elapsed > 150) && flight.heightAboveGround > 150 && Math.abs(flight.attitude().bank) < 0.3 ? risen_ + dt : 0) > 4 && !radio.text) departed();
  }
  else if (mission === 'learn') lesson.update(dt, flight, controls.look(), false);
  else if (taught) $('spot').hidden = true;
  if (inside && tall) eye.quaternion.copy(turnedEye);
  if (mode === 'over') radio.update(dt, null);
  sight.draw(mode === 'paused' ? 0 : dt, inside ? pilot.grey : 0, inside ? pilot.red : 0, inside ? view.boresight.x : width / 2, inside ? view.boresight.y : height / 2, mode === 'flying' && pilot.out > 0);
  const words = mode === 'flying' || replay > 0 ? radio.text : '', talk = $('radio');
  if (heardLast !== words) { heardLast = words; put(talk.firstElementChild!, radio.who); put(talk.lastElementChild!, words); talk.hidden = !words; talk.dataset.who = en(radio.who); }
  // Someone who stands still hears the jet come and go.
  if (mode === 'flying') heardAt.put(elapsed, flight.pos, flight.vel); else if (mode !== 'paused') heardAt.forget();
  sound.rain = falling();
  sound.update(flight, craft.plane.sound, mode === 'flying', outside, pilot.strain, outside && passing ? heardAt.listen(eye.position) : undefined);
  if (mode === 'flying') others.listen(elapsed, outside ? eye.position : flight.pos, outside && passing ? still : flight.vel, company(), rightOf()); else if (mode !== 'paused') others.clear();
  sound.neighbour(others.loud * (outside ? 1 : others.rush), others.pitch, outside, others.side);
  sound.gun(mode === 'flying' && !!gunner()?.firing, craft.plane.gun.rate, outside);
}

// With good internet the real pictures are here at once, and nobody sees the small ones.
if (!slowNet) await soon(1200);
opening.ready();
// The link that is sent from the last page of the story
if (tg.asked === 'story') story.open();
{ const l = $('loading'); l.classList.add('gone'); setTimeout(() => l.remove(), 400); }
board(craft);
resize();
changeWind();
menu();
requestAnimationFrame(frame);
// The voices come last. If a flight has begun meanwhile, the line on the air is heard from where it is.
void sharp.then(() => { unseen = true; void muxing().catch(() => { /* asked for again when a film is saved */ }); return sound.tune(); }).then(() => { if (mode === 'flying') radio.resume(); });

if (import.meta.env.DEV) Object.assign(window, { sim: { hall, earth: land, get jet() { return craft.jet; }, flight, way, start, prepare, clamp, radio, sound, renderer, world, eye, range, strike, duel, race, meet, low, pilot, entry, medals, story, clouds: CLOUDS[0], craft: () => craft, dialog, fought, nextView, record, openFilm, writeFilm, filmSound, teacher, land: () => { stopped = 1; }, get film() { return film; } } });
