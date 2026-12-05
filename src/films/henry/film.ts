// Henry Molaison, in the reference's grammar (teardown: SUMMARY_ar.md): one shot per spoken phrase (4-6 words),
// a cut on the picturable noun, number or verb, a macro insert on every number and on the prop that holds the
// secret, the camera moving in every shot, ~90% hard cuts (dissolves only for the time jump to 2008 and the
// return to the brain stage), the first frame the strange act itself, the last shot held ~3 s on a visual
// callback to the opening. No joins: this channel's pace IS the cuts (28 cuts in 49.7 s ≈ 34 a minute).
// Every time comes from W (the word times in words.json), never from raw seconds, so a new take moves the film.
import * as THREE from 'three';
import { Core, DEFAULT_GRADE, Grade } from '../../engine/core';
import { Actor, Pose } from '../../engine/cast';
import { Sky } from '../../engine/sky';
import { easeInOutCubic, easeInOutSine, easeOutCubic, easeSnap, lerp, noise1, remap, smoothstep } from '../../engine/util';
import { Word } from '../../types';
import { BRAIN, BULB_POS, CAL_STACK, FORM_POS, GAUGE_POS, HOSP_PATH_A, HOSP_PATH_B, HOME_BED, HOME_DOOR, HOME_MARK, MOON_SKY, OR_DOOR, OR_MODEL, OR_SCOV, OR_TABLE, SCALE_POS, STAGE_MARK, buildWorld, World } from './world';
import { CLINIC, DAY_HOSP, DAY_STAGE, EnvKind, HOME, Look, skyLight, TRIM } from './looks';
import words from './words.json';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const D = 9 / 30; // a dissolve's length: 9 frames (the reference's are 5 to 9; only two in this film)
/** fov is vertical, in degrees. A 9x16 frame is 0.56 as wide as it is tall: line things up in depth, not side by side. */
export interface Cam { pos: THREE.Vector3; tgt: THREE.Vector3; fov?: number; roll?: number }

// ---------------------------------------------------------------- shots
export interface Shot {
  id: string;
  a: number; // start and end, seconds: always from W
  b: number;
  dissolve?: boolean; // comes in on a dissolve of D (else a hard cut: this channel's default)
  look: Look;
  cam: (t: number) => Cam;
  act?: (t: number, f: Film) => void;
  blur?: number;
  shutter?: number;
  shutterMax?: number;
  grade?: (t: number) => Partial<Grade>;
  aperture?: number; // depth of field (0, the default, is off); the focus is where the camera aims
  hand?: number; // the handheld wobble's strength (1 = default, 0 = locked off)
  focus?: (t: number) => number;
  part?: (t: number) => Shot;
  mix?: (t: number) => { A: Shot; B: Shot; k: number } | null;
}

// ---------------------------------------------------------------- camera helpers (the starter's / mill's)
/** A straight move from p0 to p1 between times a and b. */
function move(t: number, a: number, b: number, p0: THREE.Vector3, p1: THREE.Vector3, ease = easeInOutCubic) {
  return p0.clone().lerp(p1, ease(remap(t, a, b)));
}
/** A slow gimbal drift: a little life in a camera that would otherwise sit still. */
function drift(p: THREE.Vector3, t: number, k = 1) {
  return p.clone().add(V(noise1(t * 0.6, 11) * 0.03 * k, noise1(t * 0.5, 12) * 0.02 * k, noise1(t * 0.55, 13) * 0.03 * k));
}
/** Handheld: a small aim and roll wobble at 2 to 6 Hz, the same angle near or far. */
function handheld(c: Cam, t: number, k = 1) {
  const d = c.pos.distanceTo(c.tgt);
  const a = 0.006 * k;
  const yaw = (noise1(t * 2.4, 21) + 0.6 * noise1(t * 5.5, 22)) * a;
  const pitch = (noise1(t * 2.2, 23) + 0.6 * noise1(t * 4.7, 24)) * a * 0.8;
  const fw = c.tgt.clone().sub(c.pos).normalize();
  const r = fw.clone().cross(V(0, 1, 0)).normalize();
  const u = r.clone().cross(fw).normalize();
  c.tgt = c.tgt.clone().addScaledVector(r, yaw * d).addScaledVector(u, pitch * d);
  c.roll = (c.roll ?? 0) + noise1(t * 1.2, 25) * 0.005 * k;
  return c;
}

// ---------------------------------------------------------------- the word times we cut on
const WORDS = words as Word[];
/** When the nth saying of a word starts, in words.json. It throws if the word isn't there. */
function at(w: string, n = 0) {
  const hit = WORDS.filter((x) => x.w === w)[n];
  if (!hit) throw new Error(`henry: "${w}" (#${n}) is not in words.json: update W in film.ts`);
  return hit.s;
}
const W = {
  open: 0,
  pct2: at('2%'), // "مخك بيمثل | 2% بس من وزن جسمك"
  carries: at('بس', 1), // "بس هو اللي شايل كل ذكريات حياتك"
  uses: at('وبيستهلك'), // "وبيستهلك | 20% من طاقة جسمك"
  pct20: at('20%'),
  watts: at('كل', 1), // "كل ده بـ20 وات بس"
  bulb: at('يعني'), // "يعني أقل من أي لمبة عندك في البيت"
  y1953: at('سنة', 0), // "سنة 53 شاب أمريكي…"
  youngMan: at('شاب'),
  age: at('عنده'), // "عنده 27 سنة"
  epilepsy: at('كان', 0), // "كان بيعاني من صرع شديد ملوش علاج"
  doctor: at('الدكتور'), // "الدكتور ويليام سكوفيل"
  surgeon: at('جراح'), // "جراح مخ في مستشفى هارتفورد"
  decided: at('قرر'), // "قرر يشيل الجزء المسبب للصرع"
  hippoPiece: at('حتة'), // "حتة صغيرة اسمها الحصين"
  hippoWord: at('الحصين'),
  surgeryOk: at('العملية'), // "العملية نجحت والصرع راح"
  disaster: at('بس', 3), // "بس حصلت الكارثة"
  lost: at('هنري', 1), // "هنري فقد قدرته على تكوين أي ذكرى جديدة"
  talks: at('يتكلم'), // "يتكلم معاك عادي"
  forgets: at('وبعد'), // "وبعد دقايق ينسى إنك كنت واقف قدامه"
  wakes: at('بيصحى'), // "بيصحى كل يوم كأنه أول يوم في حياته"
  nobody: at('ساعتها'), // "ساعتها محدش كان يعرف إن الحصين ده هو مخزن الذاكرة"
  storehouse: at('مخزن'),
  entered: at('الدكاترة'), // "الدكاترة دخلوا في منطقة مكنوش فاهمين وظيفتها أصلاً"
  lived: at('هنري', 2), // "هنري فضل عايش 55 سنة"
  n55: at('55'),
  strangers: at('بيشوف'), // "بيشوف أهله وأصحابه كأنهم غربا لأول مرة"
  died: at('لحد'), // "لحد ما مات سنة 2008"
  y2008: at('2008'),
  finale: at('ومن'), // "ومن حالته دي العالم كله فهم الذاكرة بتشتغل إزاي"
  end: WORDS[WORDS.length - 1].e + 0.45, // the worked example ends 0.45 s after the last word: the tail of the held final shot
};
export const DURATION = W.end;

/** Lip sync on the words (the starter's viseme): a new mouth shape every 2 frames inside a word, a closed smile
 *  between. Only Henry's talking shot uses it; the narration itself is a voice over. */
function mouth(t: number) {
  for (const x of WORDS) {
    if (t < x.s - 0.03 || t >= x.e) continue;
    const k = Math.floor((t - x.s + 0.03) * 15);
    const h = Math.abs(Math.sin(k * 12.9898 + x.s * 78.233) * 43758.5453) % 1;
    return k === 0 ? 2 : h < 0.4 ? 3 : h < 0.65 ? 2 : h < 0.85 ? 4 : 1;
  }
  return 1;
}

// head centres (an actor's head is at 0.82 of his height above his feet)
const HEAD_STAGE = STAGE_MARK.clone().add(V(0, 1.63, 0)); // Henry (1.68 m) standing on the plaza (y 0.25)
const HEAD_HOME = HOME_MARK.clone().add(V(0, 1.38, 0));
const HEAD_SCOV = OR_SCOV.clone().add(V(0, 1.43, 0)); // Scoville (1.74 m)
const TABLE_HENRY = OR_TABLE.clone().add(V(0.55, 0, 0)); // Henry sits on the table's edge

/** The shot list: 29 shots, one per phrase, hard cuts except the two marked dissolves. */
function shots(): Shot[] {
  const S: Shot[] = [
    {
      // frame 1 is the strange act itself: a giant brain, already pushing in (the reference's hook rule)
      id: 'hook: the brain fills the frame',
      a: W.open, b: W.pct2, look: DAY_STAGE, hand: 0.4,
      cam: (t) => ({ pos: move(t, W.open, W.pct2 + 0.3, V(0, 2.15, 4.8), V(0, 2.05, 3.0)), tgt: BRAIN, fov: lerp(48, 40, remap(t, W.open, W.pct2)) }),
      act: (t, f) => {
        f.world.brainG.position.y = 2.05 + 0.04 * Math.sin(t * 1.4);
        f.world.brainG.rotation.y = 0.1 * Math.sin(t * 0.5);
        f.world.hippoMat.emissiveIntensity = 0.3;
        f.world.brainLight.intensity = 1.5;
        f.world.bulbGlass.emissiveIntensity = 0.25;
        f.world.bulbLight.intensity = 0;
      },
    },
    {
      // macro_insert on the number: the little brain on a balance against an iron weight
      id: 'macro: 2% on the scale',
      a: W.pct2, b: W.carries, look: DAY_STAGE, hand: 0.5,
      cam: (t) => ({ pos: move(t, W.pct2, W.carries, V(2.7, 1.55, 4.9), V(2.7, 1.4, 4.1)), tgt: SCALE_POS, fov: 38 }),
    },
    {
      // wide_establish of the stage: Henry small under the brain that carries his whole life
      id: 'wide: the brain carries every memory',
      a: W.carries, b: W.uses, look: DAY_STAGE, hand: 0.6,
      cam: (t) => ({ pos: move(t, W.carries, W.uses, V(3.9, 2.7, 7.8), V(3.1, 2.3, 6.5)), tgt: V(0, 1.7, -0.2), fov: 52 }),
      act: (t, f) => {
        f.world.brainG.position.y = 2.05 + 0.04 * Math.sin(t * 1.4);
        f.world.brainLight.intensity = 2;
        f.put('henry', STAGE_MARK, { face: 'neutral', arms: 'down', turn: 0.25, look: 0.3 });
      },
    },
    {
      // a 0.5 s beat on the verb: the gauge's needle climbs (a single vivid word gets its own short shot)
      id: 'the gauge climbs',
      a: W.uses, b: W.pct20, look: DAY_STAGE, hand: 0.3,
      cam: (t) => ({ pos: drift(V(-2.7, 1.55, 4.6), t), tgt: GAUGE_POS, fov: 40 }),
      act: (t, f) => {
        f.world.needle.rotation.z = lerp(2.35, -0.5, easeInOutCubic(remap(t, W.uses, W.pct20 + 0.5)));
      },
    },
    {
      // macro_insert on the number: the needle settles on 20%
      id: 'macro: 20%',
      a: W.pct20, b: W.watts, look: DAY_STAGE, hand: 0.3,
      cam: (t) => ({ pos: move(t, W.pct20, W.watts, V(-2.7, 1.5, 3.9), V(-2.7, 1.45, 3.3)), tgt: GAUGE_POS.clone().add(V(0, 0.05, 0)), fov: 34 }),
      act: (t, f) => {
        f.world.needle.rotation.z = -0.5 + 0.05 * Math.sin(t * 26) * Math.exp(-(t - W.pct20) * 2);
      },
    },
    {
      // the brain burns bright on its 20 watts; the bulb beside it barely glows
      id: 'twenty watts: the brain outshines the bulb',
      a: W.watts, b: W.bulb, look: DAY_STAGE, hand: 0.5,
      cam: (t) => ({ pos: move(t, W.watts, W.bulb, V(-4.6, 2.3, 6.0), V(-3.9, 2.05, 5.1)), tgt: V(0.7, 1.6, -1.0), fov: 50 }),
      act: (t, f) => {
        f.world.brainG.position.y = 2.05 + 0.04 * Math.sin(t * 1.4);
        f.world.brainLight.intensity = 6;
        f.world.hippoMat.emissiveIntensity = 0.5;
        f.world.bulbGlass.emissiveIntensity = 0.5;
        f.world.bulbLight.intensity = 0.7;
      },
    },
    {
      // macro_insert on the prop: the household bulb, flickering, dimmer than the brain behind it
      id: 'macro: the household bulb',
      a: W.bulb, b: W.y1953, look: DAY_STAGE, hand: 0.4,
      cam: (t) => ({ pos: move(t, W.bulb, W.y1953, V(2.5, 1.75, 0.4), V(2.5, 1.68, -0.3)), tgt: BULB_POS.clone().setY(1.55), fov: 36 }),
      act: (t, f) => {
        f.world.bulbGlass.emissiveIntensity = 0.85 + 0.18 * Math.sin(t * 7.3) + 0.06 * Math.sin(t * 31);
        f.world.bulbLight.intensity = 1.3;
      },
    },
    {
      // wide_establish: a new place gets its first line wide (1953, the sign, the cross)
      id: '1953: Hartford hospital',
      a: W.y1953, b: W.youngMan, look: DAY_HOSP, hand: 0.5,
      cam: (t) => ({ pos: move(t, W.y1953, W.youngMan + 0.3, V(34, 3.6, 11.0), V(34, 3.1, 9.4)), tgt: V(34, 2.3, -2), fov: 52 }),
    },
    {
      // ground_track: the camera travels with him up the path (vehicles and arrivals track in this channel)
      id: 'a young man walks in',
      a: W.youngMan, b: W.age, look: DAY_HOSP, hand: 0.8,
      cam: (t) => {
        const p = HOSP_PATH_A.clone().lerp(HOSP_PATH_B, easeInOutSine(remap(t, W.youngMan + 0.1, W.age + 0.4)));
        return { pos: move(t, W.youngMan, W.age, V(31.9, 1.25, 6.4), V(32.3, 1.2, 3.0)), tgt: p.clone().add(V(0, 1.25, 0)), fov: 46 };
      },
      act: (t, f) => {
        const p = HOSP_PATH_A.clone().lerp(HOSP_PATH_B, easeInOutSine(remap(t, W.youngMan + 0.1, W.age + 0.4)));
        const walking = t > W.youngMan + 0.1 && t < W.age + 0.35;
        f.put('henry', p, { face: 'worried', arms: 'down', walk: walking ? t * 1.7 : undefined, turn: 0.15 });
      },
    },
    {
      // macro_insert on the number: his age, on the admission form
      id: 'macro: 27 years old',
      a: W.age, b: W.epilepsy, look: DAY_HOSP, hand: 0.3,
      cam: (t) => ({ pos: move(t, W.age, W.epilepsy, V(35.0, 1.3, 1.6), V(35.25, 1.25, 1.15)), tgt: FORM_POS, fov: 36 }),
    },
    {
      // ecu_face on the illness: he shakes in his chair, in the room that will hold the rest of his life
      id: 'the seizures',
      a: W.epilepsy, b: W.doctor, look: HOME, hand: 1.2, aperture: 3, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.epilepsy, W.doctor, V(102, 1.55, 3.6), V(102, 1.48, 3.0)), tgt: HEAD_HOME, fov: 38 }),
      act: (t, f) => {
        const env = smoothstep(W.epilepsy + 0.6, W.epilepsy + 1.1, t) * (1 - smoothstep(W.doctor - 0.5, W.doctor, t));
        f.put('henry', HOME_MARK, { face: 'worried', arms: 'flail', shake: 7 * env, emanata: 0.7 * env });
      },
    },
    {
      // low_tilt_up: the doctor arrives like a hero (the channel's heroic beat)
      id: 'Dr Scoville',
      a: W.doctor, b: W.surgeon, look: CLINIC, hand: 0.6,
      cam: (t) => {
        const p = OR_DOOR.clone().lerp(V(66.2, 0, -0.9), easeInOutSine(remap(t, W.doctor, W.surgeon)));
        return { pos: move(t, W.doctor, W.surgeon, V(67.6, 0.55, 1.6), V(67.3, 0.7, 1.3)), tgt: p.clone().add(V(0, 1.43, 0)), fov: 48 };
      },
      act: (t, f) => {
        const p = OR_DOOR.clone().lerp(V(66.2, 0, -0.9), easeInOutSine(remap(t, W.doctor, W.surgeon)));
        const walking = t > W.doctor + 0.05 && t < W.surgeon - 0.05;
        f.put('scoville', p, { face: 'determined', arms: 'cross', walk: walking ? t * 1.6 : undefined, turn: 0.1 });
      },
    },
    {
      // wide_establish: the operating room, first line in the place
      id: 'the operating room',
      a: W.surgeon, b: W.decided, look: CLINIC, hand: 0.6,
      cam: (t) => ({ pos: move(t, W.surgeon, W.decided, V(71.8, 2.7, 3.6), V(71.3, 2.45, 2.9)), tgt: V(68, 1.15, -0.9), fov: 54 }),
      act: (t, f) => {
        f.put('henry', TABLE_HENRY, { face: 'worried', arms: 'down' });
        f.put('scoville', OR_SCOV, { face: 'neutral', arms: 'hips', turn: -0.2 });
      },
    },
    {
      // dolly_push_in: a decision is a threat beat in this channel; the camera closes in as he points
      id: 'the decision: push in',
      a: W.decided, b: W.hippoPiece, look: CLINIC, hand: 0.5,
      cam: (t) => ({ pos: move(t, W.decided, W.hippoPiece, V(67.0, 1.6, 2.3), V(67.0, 1.52, 1.2)), tgt: HEAD_SCOV, fov: lerp(42, 37, remap(t, W.decided, W.hippoPiece)) }),
      act: (t, f) => {
        f.put('scoville', OR_SCOV, { face: 'determined', arms: 'point', armsFrom: 'cross', armsK: smoothstep(W.decided + 0.5, W.decided + 1.0, t), turn: 0.1 });
        f.put('henry', TABLE_HENRY, { face: 'worried', arms: 'down' });
      },
    },
    {
      // macro_insert on the prop that holds the secret: the little seahorse lights up as it is named
      id: 'macro: the hippocampus',
      a: W.hippoPiece, b: W.surgeryOk, look: CLINIC, hand: 0.3, aperture: 3,
      cam: (t) => ({ pos: move(t, W.hippoPiece, W.surgeryOk, V(66.2, 1.3, -0.1), V(66.2, 1.18, -0.5)), tgt: OR_MODEL, fov: 34 }),
      act: (t, f) => {
        f.world.orHippoMat.emissiveIntensity = 0.5 + 1.3 * smoothstep(W.hippoWord - 0.1, W.hippoWord + 0.4, t);
      },
    },
    {
      // crane_up, a small one: relief (the channel cranes up on victory and relief)
      id: 'the operation worked',
      a: W.surgeryOk, b: W.disaster, look: CLINIC, hand: 0.6,
      cam: (t) => ({ pos: move(t, W.surgeryOk, W.disaster, V(70.9, 2.1, 2.7), V(70.4, 2.6, 2.2), easeOutCubic), tgt: V(68, 1.25, -0.6), fov: 50 }),
      act: (t, f) => {
        f.put('scoville', OR_SCOV, { face: 'laugh', arms: 'up', armsFrom: 'point', armsK: smoothstep(W.surgeryOk, W.surgeryOk + 0.4, t) });
        f.put('henry', TABLE_HENRY, { face: 'smug', arms: 'down' });
      },
    },
    {
      // ecu_face with a snap zoom: "but" lands as a punch-in on his shocked face
      id: 'but then: the disaster',
      a: W.disaster, b: W.lost, look: HOME, hand: 0.7, shutterMax: 0.25,
      cam: (t) => ({
        pos: move(t, W.disaster, W.lost, V(102, 1.5, 3.7), V(102, 1.47, 3.3)),
        tgt: HEAD_HOME,
        fov: t < W.disaster + 0.28 ? lerp(46, 30, easeSnap(remap(t, W.disaster, W.disaster + 0.28))) : 30,
      }),
      act: (t, f) => f.put('henry', HOME_MARK, { face: 'shock', emanata: 0.8, arms: 'flail', armsFrom: 'down', armsK: smoothstep(W.disaster, W.disaster + 0.3, t) }),
    },
    {
      // dolly_push_in, slow: the loss closes in on him
      id: 'he cannot make a new memory',
      a: W.lost, b: W.talks, look: HOME, hand: 0.5,
      cam: (t) => ({ pos: move(t, W.lost, W.talks, V(102, 1.52, 4.5), V(102, 1.46, 3.3)), tgt: HEAD_HOME, fov: 40 }),
      act: (t, f) => f.put('henry', HOME_MARK, { face: 'worried', arms: 'grope', look: 0.5 * Math.sin(t * 0.7) }),
    },
    {
      // the normal beat, framed wide enough to repeat: he chats away, nothing wrong on the surface
      id: 'he talks to you normally',
      a: W.talks, b: W.forgets, look: HOME, hand: 0.6,
      cam: (t) => ({ pos: drift(V(102.1, 1.5, 3.9), t), tgt: V(102.1, 1.25, 1.0), fov: 46 }),
      act: (t, f) => {
        f.put('henry', V(101.2, 0, 0.9), { face: 'neutral', talk: mouth(t), arms: 'down', turn: 0.3 });
        f.put('friend', V(103.0, 0, 1.15), { face: 'laugh', arms: 'down', turn: -0.3 });
      },
    },
    {
      // the same framing as the shot before (a visual rhyme): minutes later, you are a stranger
      id: 'minutes later, you are a stranger',
      a: W.forgets, b: W.wakes, look: HOME, hand: 0.6,
      cam: (t) => ({ pos: move(t, W.forgets, W.wakes, V(102.1, 1.5, 3.9), V(102.1, 1.48, 3.55)), tgt: V(102.1, 1.25, 1.0), fov: 46 }),
      act: (t, f) => {
        f.put('henry', V(101.2, 0, 0.9), { face: t < W.forgets + 0.9 ? 'shock' : 'neutral', arms: 'shrug', armsFrom: 'down', armsK: smoothstep(W.forgets + 0.2, W.forgets + 0.6, t), turn: 0.3 });
        f.put('friend', V(103.0, 0, 1.15), { face: 'worried', arms: 'down', turn: -0.3 });
      },
    },
    {
      // crane_down into the room as he wakes: the channel cranes down to fall into a day
      id: 'every morning is the first morning',
      a: W.wakes, b: W.nobody, look: HOME, hand: 0.6,
      cam: (t) => ({ pos: move(t, W.wakes, W.nobody, V(100.2, 3.1, 1.8), V(100.2, 2.0, 0.8)), tgt: V(100.2, 1.15, -2.0), fov: 48 }),
      act: (t, f) => f.put('henry', HOME_BED, { face: 'shock', arms: 'up', armsFrom: 'down', armsK: smoothstep(W.wakes + 0.3, W.wakes + 0.8, t) }),
    },
    {
      // two doctors, one little brain, no idea: the shrug is the picture
      id: 'nobody knew what it was for',
      a: W.nobody, b: W.storehouse, look: CLINIC, hand: 0.6,
      cam: (t) => ({ pos: move(t, W.nobody, W.storehouse, V(64.6, 1.75, 0.7), V(65.0, 1.62, 0.2)), tgt: OR_MODEL, fov: 46 }),
      act: (t, f) => {
        f.put('scoville', V(65.6, 0, -0.5), { face: 'worried', arms: 'shrug', turn: 0.4 });
        f.put('doctor', V(66.9, 0, -0.7), { face: 'neutral', arms: 'cross', turn: -0.3, tilt: 0.06 });
      },
    },
    {
      // macro_insert: the storehouse itself, glowing: the answer was inside the little seahorse
      id: 'macro: the memory storehouse',
      a: W.storehouse, b: W.entered, look: CLINIC, hand: 0.3, aperture: 3,
      cam: (t) => ({ pos: move(t, W.storehouse, W.entered, V(66.2, 1.05, -0.7), V(66.25, 1.0, -0.92)), tgt: V(66.38, 1.14, -1.36), fov: 30 }),
      act: (t, f) => {
        f.world.orHippoMat.emissiveIntensity = 2.0 + 0.5 * Math.sin(t * 5);
      },
    },
    {
      // they walk into the dark doorway: a place they do not understand, graded down to say so
      id: 'into a place they did not understand',
      a: W.entered, b: W.lived, look: CLINIC, hand: 0.7,
      grade: () => ({ exposure: 0.82 }),
      cam: (t) => ({ pos: move(t, W.entered, W.lived, V(68.0, 0.95, 1.9), V(67.3, 1.05, 1.2)), tgt: OR_DOOR.clone().add(V(0, 1.3, 0)), fov: 50 }),
      act: (t, f) => {
        const k = easeInOutSine(remap(t, W.entered + 0.2, W.lived - 0.3));
        const walking = k > 0 && k < 1;
        f.put('scoville', V(66.6, 0, -0.7).lerp(V(65.5, 0, -2.5), k), { face: 'worried', arms: 'down', walk: walking ? t * 1.6 : undefined });
        f.put('doctor', V(67.3, 0, -0.2).lerp(V(66.2, 0, -2.0), k), { face: 'worried', arms: 'down', walk: walking ? t * 1.6 + 0.5 : undefined });
      },
    },
    {
      // an old man now, in the same room: the years are in the hair, not in a montage
      id: 'he lived on',
      a: W.lived, b: W.n55, look: HOME, hand: 0.5,
      cam: (t) => ({ pos: drift(V(103.4, 1.5, 3.1), t), tgt: V(103.4, 1.36, 1.25), fov: 42 }),
      act: (t, f) => f.put('henryOld', V(103.4, 0, 1.25), { face: 'neutral', arms: 'down' }),
    },
    {
      // macro_insert on the number: a stack of torn-off days and the 55 sign
      id: 'macro: 55 years of pages',
      a: W.n55, b: W.strangers, look: HOME, hand: 0.3,
      cam: (t) => ({ pos: move(t, W.n55, W.strangers, V(100.6, 0.95, 3.4), V(100.6, 0.85, 3.0)), tgt: CAL_STACK, fov: 36 }),
    },
    {
      // the strangers beat: they come in smiling; he has never seen them before
      id: 'his family, strangers',
      a: W.strangers, b: W.died, look: HOME, hand: 0.6,
      cam: (t) => ({ pos: move(t, W.strangers, W.died, V(103.7, 1.55, 1.6), V(103.8, 1.5, 1.2)), tgt: V(104.0, 1.25, -1.4), fov: 48 }),
      act: (t, f) => {
        const k = easeInOutSine(remap(t, W.strangers, W.strangers + 1.2));
        const walking = k > 0 && k < 1;
        f.put('mother', HOME_DOOR.clone().lerp(V(104.2, 0, -1.9), k), { face: 'laugh', arms: 'up', armsFrom: 'down', armsK: smoothstep(W.strangers + 0.8, W.strangers + 1.3, t), walk: walking ? t * 1.6 : undefined });
        f.put('friend', V(105.05, 0, -1.7), { face: 'laugh', arms: 'down', turn: -0.2 });
        f.put('henryOld', V(103.2, 0, 0.5), { face: 'shock', arms: 'shrug', turn: 0.35 });
      },
    },
    {
      // the time jump takes a dissolve (the reference's one use for it): the empty chair, the 2008 card
      id: '2008: the empty chair',
      a: W.died, b: W.finale, look: HOME, dissolve: true, hand: 0.4,
      grade: () => ({ exposure: 0.94 }),
      cam: (t) => ({ pos: move(t, W.died, W.finale, V(103.4, 1.42, 2.5), V(103.4, 1.36, 2.0)), tgt: V(103.4, 0.9, -0.3), fov: 44 }),
    },
    {
      // the callback, on a dissolve back to the first place: crane_up off the brain as the world understands,
      // and the shot is held to the end of the voice (the reference's ~3 s held last shot)
      id: 'the world understood: the brain again',
      a: W.finale, b: W.end, look: DAY_STAGE, dissolve: true, hand: 0.5,
      cam: (t) => ({
        pos: move(t, W.finale, W.end, V(0, 1.7, 5.4), V(0, 4.8, 8.8), easeOutCubic),
        tgt: move(t, W.finale, W.end, BRAIN, V(0, 1.7, -0.6), easeOutCubic),
        fov: 50,
      }),
      act: (t, f) => {
        f.world.brainG.position.y = 2.05 + 0.04 * Math.sin(t * 1.4);
        f.world.hippoMat.emissiveIntensity = 1.8;
        f.world.brainLight.intensity = 4;
        f.world.bulbGlass.emissiveIntensity = 1.0;
        f.world.bulbLight.intensity = 1.0;
        f.put('henry', STAGE_MARK, { face: 'smug', arms: 'down', turn: 0.2 });
      },
    },
  ];
  return S;
}

/** Blend two looks (or grades) k of the way from a to b (the starter's: numbers, colours, Vector3s and plain
 *  objects blend field by field; the rest switches at halfway). Only a join uses it; this film has none, and
 *  frame() still asks, so it stays. */
function blendObj(a: object, b: object, k: number): object {
  const A = a as Record<string, unknown>;
  const B = b as Record<string, unknown>;
  const o: Record<string, unknown> = { ...(k < 0.5 ? A : B) };
  for (const key of Object.keys(B)) {
    const x = A[key];
    const y = B[key];
    if (typeof x === 'number' && typeof y === 'number') o[key] = lerp(x, y, k);
    else if (Array.isArray(x) && Array.isArray(y) && key !== 'shadow') o[key] = y.map((v: number, i: number) => lerp(x[i] as number, v, k));
    else if (typeof x === 'string' && typeof y === 'string' && /^#[0-9a-f]{6}$/i.test(x) && /^#[0-9a-f]{6}$/i.test(y)) o[key] = '#' + new THREE.Color(x).lerp(new THREE.Color(y), k).getHexString();
    else if (x instanceof THREE.Vector3 && y instanceof THREE.Vector3) o[key] = x.clone().lerp(y, k).normalize();
    else if (x && y && typeof x === 'object' && typeof y === 'object' && !Array.isArray(x) && !(x instanceof THREE.Vector3)) o[key] = blendObj(x, y, k);
  }
  return o;
}

// ---------------------------------------------------------------- the film
type Who = 'henry' | 'henryOld' | 'scoville' | 'doctor' | 'mother' | 'friend';

export class Film {
  core: Core;
  scene = new THREE.Scene();
  world: World;
  sky = new Sky();
  cast: Record<Who, Actor>;
  hemi = new THREE.HemisphereLight();
  key = new THREE.DirectionalLight('#ffffff', 1);
  fog = new THREE.FogExp2('#000000', 0.01);
  env: Record<EnvKind, THREE.Texture>;
  readonly shots: Shot[];
  private trim: Partial<Grade>;
  private placed = new Set<Who>();
  private redraw = true;
  private curT = 0;
  private probeCams = [new THREE.PerspectiveCamera(), new THREE.PerspectiveCamera()];

  static create(canvas: HTMLCanvasElement, o: { width: number; height: number; scale: number }) {
    return new Film(canvas, o);
  }

  private constructor(canvas: HTMLCanvasElement, o: { width: number; height: number; scale: number }) {
    this.core = new Core(canvas, o);
    this.shots = shots();
    this.trim = TRIM;
    this.env = skyLight(this.core.renderer);
    const s = this.scene;
    s.fog = this.fog;
    s.add(this.hemi, this.key, this.key.target, this.sky.mesh);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(4096, 4096);
    this.key.shadow.bias = -0.0003;
    this.key.shadow.normalBias = 0.025;
    this.key.shadow.camera.near = 1;
    this.key.shadow.camera.far = 140;
    this.sky.mat.uniforms.uMoonDir.value.copy(MOON_SKY);
    this.world = buildWorld(s);
    // the cast: our own people, drawn in the kit's rig (big white head, ink lines, a bean body in costume colour).
    // Henry young and old are two actors: the story spans 55 years and the rig has no ageing.
    this.cast = {
      henry: new Actor({ body: '#7fa8c9', shirt: '#eef2f5', hat: 'none', hatColor: '#4a3226', hair: '#4a3226', height: 1.68, seed: 7 }),
      henryOld: new Actor({ body: '#8a7a5e', shirt: '#e6ddca', hat: 'none', hatColor: '#cfd4d8', hair: '#cfd4d8', height: 1.66, mustache: true, seed: 8 }),
      scoville: new Actor({ body: '#e9ebe6', shirt: '#7a9ab0', hat: 'none', hatColor: '#2e2a26', hair: '#2e2a26', height: 1.74, mustache: true, seed: 12 }),
      doctor: new Actor({ body: '#5a7a8a', shirt: '#eef2f5', hat: 'none', hatColor: '#574433', hair: '#574433', height: 1.7, seed: 13 }),
      mother: new Actor({ body: '#a04a6a', shirt: '#f3e3d8', hat: 'none', hatColor: '#6a4a3a', hair: '#6a4a3a', height: 1.58, blush: true, seed: 21 }),
      friend: new Actor({ body: '#4a7a4a', shirt: '#f0ead8', hat: 'flatcap', hatColor: '#5a4632', hair: '#3a2e22', height: 1.7, seed: 22 }),
    };
    for (const a of Object.values(this.cast)) {
      s.add(a.mesh, a.blob);
      a.hide();
    }
    this.core.collect(s); // last: every mesh built so far gets its normal material for the ink pass
  }

  /** Place a character with its feet at p, facing the camera, in a Pose (engine/cast.ts). */
  put(who: Who, p: THREE.Vector3, pose: Pose, flip = false) {
    const a = this.cast[who];
    a.place(p.x, p.y, p.z, this.core.camera, flip);
    if (this.redraw) a.draw(this.alive(who, pose)); // drawn once a frame, not per motion-blur subframe
    this.placed.add(who);
  }

  /** Nobody is ever still: a slow sway, breathing and a blink every 3.2 s, each actor on his own phase. */
  private alive(who: Who, pose: Pose): Pose {
    const T = this.curT;
    const ph = 1.7 * (Object.keys(this.cast).indexOf(who) + 1);
    const closed = pose.face === 'laugh' || pose.face === 'sleepy' || pose.face === 'blow';
    return {
      ...pose,
      tilt: (pose.tilt ?? 0) + 0.05 * Math.sin(T * 1.6 + ph) + 0.02 * Math.sin(T * 3.3 + 2 * ph),
      lean: (pose.lean ?? 0) + 0.02 * Math.sin(T * 1.05 + 3 * ph),
      bob: (pose.bob ?? 0) + 2.5 * Math.sin(T * 2.3 + ph),
      blink: pose.blink || (!closed && (T + ph * 0.61) % 3.2 < 0.09),
    };
  }

  /** The shots on screen at t and their weights (two during a dissolve). */
  private shotsAt(t: number): [Shot, number][] {
    const out: [Shot, number][] = [];
    const S = this.shots;
    for (let i = 0; i < S.length; i++) {
      const s = S[i];
      const inD = s.dissolve ? D / 2 : 0;
      const outD = S[i + 1]?.dissolve ? D / 2 : 0;
      if (t < s.a - inD || t >= s.b + outD) continue;
      let w = 1;
      if (inD > 0 && t < s.a + inD) w = remap(t, s.a - inD, s.a + inD);
      if (outD > 0 && t > s.b - outD) w = Math.min(w, 1 - remap(t, s.b - outD, s.b + outD));
      if (w > 0.001) out.push([s, w]);
    }
    if (!out.length) out.push([S[S.length - 1], 1]);
    return out;
  }

  private setLook(look: Look, cam: Cam) {
    const s = this.scene;
    this.hemi.color.set(look.hemiSky);
    this.hemi.groundColor.set(look.hemiGround);
    this.hemi.intensity = look.hemi;
    s.environment = this.env[look.envKind];
    s.environmentIntensity = look.env;
    this.key.color.set(look.keyColor);
    this.key.intensity = look.key;
    const [cx, cz, half] = look.shadow;
    this.key.target.position.set(cx, 0, cz);
    this.key.position.set(cx, 0, cz).addScaledVector(look.keyDir, 60);
    const sc = this.key.shadow.camera;
    if (sc.right !== half) {
      sc.left = sc.bottom = -half;
      sc.right = sc.top = half;
      sc.updateProjectionMatrix();
    }
    this.fog.color.set(look.fog);
    this.fog.density = look.fogDensity;
    const u = this.sky.mat.uniforms;
    const k = look.sky;
    u.uTop.value.set(k.top);
    u.uHorizon.value.set(k.horizon);
    u.uBottom.value.set(k.bottom);
    u.uCloudCol.value.set(k.cloudCol);
    [u.uClouds.value, u.uStars.value, u.uMoon.value, u.uBands.value, u.uRanges.value] = [k.clouds, k.stars, k.moon, k.bands, 0];
    this.sky.mesh.position.copy(cam.pos); // the dome follows the camera: it's at infinity
    // the places' practicals: the operating lamp and Henry's standing lamp follow the look's lamp level.
    // (The stage's bulb, the gauge and the brains are animated by the shots' acts, not by the look.)
    const w = this.world;
    w.orLight.intensity = 16 * look.lamp;
    w.orLampGlass.emissiveIntensity = 3.0 * look.lamp;
    w.roomLampLight.intensity = 9 * look.lamp;
    w.roomLampGlass.emissiveIntensity = 2.6 * look.lamp;
    for (const a of Object.values(this.cast)) {
      (a.colorMat.uniforms.uTint.value as THREE.Color).setRGB(...look.tint);
      (a.colorMat.uniforms.uRim.value as THREE.Color).setRGB(0, 0, 0); // a warm rim from a fire (mill's blast): off
    }
  }

  /** Point a camera along a Cam (the film's camera, or a probe for the shutter). */
  private aim(q: THREE.PerspectiveCamera, c: Cam) {
    q.fov = c.fov ?? 50;
    q.updateProjectionMatrix();
    q.position.copy(c.pos);
    q.up.set(0, 1, 0);
    q.lookAt(c.tgt);
    if (c.roll) q.rotateZ(c.roll);
    q.updateMatrixWorld();
  }

  /** How far the picture moves over the shutter, in output pixels (the starter's/mill's probe). Drives the
   *  adaptive shutter and the number of subframes. */
  private shutterPx(shot: Shot, t0: number, t1: number) {
    const { W: w, H } = this.core;
    const [a, b] = this.probeCams;
    for (const [q, tt] of [[a, t0], [b, t1]] as [THREE.PerspectiveCamera, number][]) {
      q.aspect = w / H;
      this.aim(q, handheld(shot.cam(tt), tt, shot.hand ?? 1));
    }
    let px = 0;
    for (const nx of [-0.8, 0, 0.8])
      for (const ny of [-0.8, 0, 0.8])
        for (const d of [2.5, 5, 15]) {
          const v = V(nx, ny, 0.5).unproject(a).sub(a.position).normalize().multiplyScalar(d).add(a.position);
          const p0 = v.clone().project(a);
          const p1 = v.clone().project(b);
          if (Math.abs(p1.z) <= 1) px = Math.max(px, Math.hypot(((p1.x - p0.x) * w) / 2, ((p1.y - p0.y) * H) / 2));
        }
    return px;
  }

  private renderShot(shot: Shot, t: number, weight: number) {
    const tc = (globalThis as { __thumbCam?: { pos: number[]; tgt: number[]; fov: number } | null }).__thumbCam;
    const bl = this.blendAt(shot, t);
    const p: Shot = { ...(shot.part ? shot.part(t) : shot), look: bl.look, aperture: bl.aperture };
    const cam = tc ? { pos: V(tc.pos[0], tc.pos[1], tc.pos[2]), tgt: V(tc.tgt[0], tc.tgt[1], tc.tgt[2]), fov: tc.fov } : handheld(shot.cam(t), t, p.hand ?? 1);
    this.aim(this.core.camera, cam); // before act: put() turns the cast to face this camera
    this.placed.clear();
    this.curT = t;
    p.act?.(t, this);
    for (const k of Object.keys(this.cast) as Who[]) if (!this.placed.has(k)) this.cast[k].hide();
    this.sky.mat.uniforms.uTime.value = t; // the clouds drift
    this.setLook(p.look, cam);
    this.scene.updateMatrixWorld();
    this.core.view(this.scene, weight, {
      clear: new THREE.Color(p.look.clear),
      ink: p.look.ink,
      inkFar: 60,
      bloom: p.look.bloom,
      bloomThreshold: p.look.bloomThreshold,
      focus: p.focus ? p.focus(t) : cam.pos.distanceTo(cam.tgt),
      aperture: p.aperture ?? 0,
    });
  }

  /** The look at t: a plain shot's own (this film has no joins, so no blending ever happens). */
  private blendAt(s0: Shot, t: number): { look: Look; aperture: number } {
    const m = s0.mix ? s0.mix(t) : null;
    if (!m) {
      const x = s0.part ? s0.part(t) : s0;
      return { look: x.look, aperture: x.aperture ?? 0 };
    }
    const a = this.blendAt(m.A, t);
    const b = this.blendAt(m.B, t);
    return { look: blendObj(a.look, b.look, m.k) as Look, aperture: lerp(a.aperture, b.aperture, m.k) };
  }

  /** Draw the frame at t seconds. quality 0: one subframe (stills, previews); 1: each shot's motion blur. */
  frame(t: number, fps: number, quality: number) {
    const shots = this.shotsAt(t);
    const two = shots.length === 2;
    this.core.begin();
    shots.forEach(([shot, w], li) => {
      this.core.setLayer(two ? li : 0);
      let n = quality > 0 ? shot.blur ?? 2 : 1;
      const fast = shot.shutter === undefined && quality > 0 ? smoothstep(25, 70, this.shutterPx(shot, t - 0.5 / fps, t + 0.5 / fps)) : 0;
      const shutter = Math.min(shot.shutterMax ?? 1, shot.shutter ?? lerp(0.15, 0.3, fast)) / fps;
      if (n > 1) n = Math.max(n, Math.min(24, Math.ceil(this.shutterPx(shot, t - shutter / 2, t + shutter / 2) / 5)));
      for (let s = 0; s < n; s++) {
        this.redraw = s === 0;
        this.renderShot(shot, n > 1 ? t + ((s + 0.5) / n - 0.5) * shutter : t, (two ? 1 : w) / n);
      }
    });
    this.core.setLayer(0);
    const gradeOf = (s0: Shot): Grade => {
      const m = s0.mix ? s0.mix(t) : null;
      if (m) return blendObj(gradeOf(m.A), gradeOf(m.B), m.k) as Grade;
      const s = s0.part ? s0.part(t) : s0;
      const g: Grade = { ...DEFAULT_GRADE, ...s.look.grade, ...(s.grade ? s.grade(t) : {}) };
      for (const k of ['exposure', 'gamma', 'lift', 'contrast', 'sat'] as const) g[k] = (g[k] ?? 1) * (this.trim[k] ?? 1);
      return g;
    };
    if (two) {
      const [[s0, w0], [s1, w1]] = shots;
      this.core.finish(gradeOf(s0), gradeOf(s1), w1 / Math.max(1e-6, w0 + w1));
    } else this.core.finish(gradeOf(shots[0][0]));
  }

  dispose() {
    this.core.dispose();
  }
}
