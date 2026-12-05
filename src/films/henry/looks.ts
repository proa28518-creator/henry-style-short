// Henry's light: one Look per place, all in one day (the reference is bright and saturated throughout; the rooms are
// lit interiors in the same day, not a night film). DAY_STAGE / DAY_HOSP are the starter's solved daylight with the
// shadow box moved over each place; CLINIC is a cool, bright operating room; HOME a warm lamp-lit room by day.
import * as THREE from 'three';
import { Grade } from '../../engine/core';
import { MOON_DIR, SUN_DIR } from './world';

/** The image-based light: one per kind of light (skyLight below). 'warm' is for lamp-lit rooms. */
export type EnvKind = 'day' | 'night' | 'warm';

export interface SkyLook { top: string; horizon: string; bottom: string; clouds: number; cloudCol: string; stars: number; moon: number; bands: number }
export interface Look {
  hemiSky: string; hemiGround: string; hemi: number;
  envKind: EnvKind; env: number;
  key: number; keyColor: string; keyDir: THREE.Vector3;
  fog: string; fogDensity: number; clear: string;
  tint: [number, number, number];
  ink: number; bloom: number; bloomThreshold: number;
  grade: Partial<Grade>;
  shadow: [number, number, number]; // centre x, z and half size in metres (keep it tight: sharper)
  sky: SkyLook;
  lamp: number; // the place's practical lights (the OR lamp, the room lamp): 0 off, 1 on
}

/** Daylight (the starter's, solved by a daylight test film): a high warm sun, a pale blue fill and haze. */
export const DAY: Look = {
  hemiSky: '#cfe8f4', hemiGround: '#7a6a52', hemi: 1.1, envKind: 'day', env: 0.9,
  key: 2.6, keyColor: '#fff1dc', keyDir: SUN_DIR,
  fog: '#b4d8ea', fogDensity: 0.006, clear: '#9fcde6', tint: [1, 1, 1],
  ink: 0.5, bloom: 0.15, bloomThreshold: 1.2,
  grade: { exposure: 1.0, lift: 0.07, gain: 1.0, sat: 1.0, contrast: 1.0 },
  shadow: [0, 2, 12],
  sky: { top: '#2f86d0', horizon: '#9ccfe6', bottom: '#b4d8ea', clouds: 0.45, cloudCol: '#ffffff', stars: 0, moon: 0, bands: 0 },
  lamp: 0,
};
/** The brain stage: daylight, the shadow box over the plaza. */
export const DAY_STAGE: Look = { ...DAY, shadow: [0, 1, 13] };
/** Hartford hospital, outside: the same daylight, the box over the hospital. */
export const DAY_HOSP: Look = { ...DAY, shadow: [34, 1, 13] };

/** A lamp-lit room (the worked example's INT_LIT fields): warm lamps, plum shadows, the cast warmed. */
const ROOM_BASE: Look = {
  hemiSky: '#6a4a3a', hemiGround: '#1e1418', hemi: 0.3, envKind: 'warm', env: 0.35,
  key: 1.0, keyColor: '#a9b8ff', keyDir: MOON_DIR,
  fog: '#3a2228', fogDensity: 0.015, clear: '#3a2228', tint: [1.04, 0.95, 0.86],
  ink: 0.9, bloom: 0.35, bloomThreshold: 1.1,
  grade: { exposure: 0.95, lift: 0.115, gain: 0.9, sat: 1.06, contrast: 0.97, warm: -0.015, liftTint: [1.02, 0.84, 1.04] },
  shadow: [0, 0, 8],
  sky: DAY.sky,
  lamp: 1,
};
/** The operating room: the room's machinery in a cooler, brighter, clinical light (pale green walls, the big lamp). */
export const CLINIC: Look = {
  ...ROOM_BASE,
  hemiSky: '#b8c8d4', hemiGround: '#454e54', hemi: 0.55, env: 0.5,
  fog: '#66757c', fogDensity: 0.01, clear: '#66757c', tint: [0.98, 1.0, 1.04],
  grade: { exposure: 1.06, lift: 0.09, gain: 0.96, sat: 0.92, contrast: 1.0 },
  shadow: [68, -1, 11],
};
/** Henry's room: a warm home interior in the day, the standing lamp on. */
export const HOME: Look = {
  ...ROOM_BASE,
  hemiSky: '#ffe0bc', hemi: 0.6, env: 0.45,
  fog: '#8a6a4e', fogDensity: 0.008, clear: '#8a6a4e', tint: [1.03, 0.98, 0.9],
  grade: { exposure: 1.0, lift: 0.1, gain: 0.95, sat: 1.05, contrast: 0.99, warm: 0.01 },
  shadow: [102, 0, 10],
};

/** The film-wide trim, multiplied onto every shot's grade in frame(): neutral in v1; the loop moves it against
 *  full-size renders of the reference later (gamma is the brightness lever, lift the black floor). */
export const TRIM: Partial<Grade> = { exposure: 1, gamma: 1, lift: 1, contrast: 1, sat: 1 };

/** The image-based light (soft fill and gloss on every surface): a gradient sky with a glow where the sun or the moon
 *  is, blurred into an environment map, one per kind of light. 'warm': an orange dome with lantern glows. */
export function skyLight(renderer: THREE.WebGLRenderer) {
  const env = (top: string, horizon: string, ground: string, glows: [THREE.Vector3, string, number, number][]) => {
    const s = new THREE.Scene();
    const dome = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uTop: { value: new THREE.Color(top) }, uHor: { value: new THREE.Color(horizon) }, uGround: { value: new THREE.Color(ground) } },
      vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `uniform vec3 uTop, uHor, uGround; varying vec3 vDir;
        void main(){ float y = normalize(vDir).y;
          vec3 c = y > 0.0 ? mix(uHor, uTop, pow(y, 0.55)) : mix(uHor, uGround, smoothstep(0.0, 0.12, -y));
          gl_FragColor = vec4(c, 1.0); }`,
    });
    s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), dome));
    for (const [dir, color, size, i] of glows) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(size, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i) }));
      m.position.copy(dir).setLength(40);
      s.add(m);
    }
    const pm = new THREE.PMREMGenerator(renderer);
    const tex = pm.fromScene(s, 0.02).texture;
    pm.dispose();
    return tex;
  };
  return {
    day: env('#4a9ad8', '#e2f0f8', '#6a7458', [[SUN_DIR, '#fff2d8', 4, 3.0]]),
    night: env('#16204a', '#3a4880', '#1a1a2a', [[MOON_DIR, '#dfe6ff', 2.5, 3.0], [new THREE.Vector3(1, 0.1, 0.4), '#ffc27a', 2.0, 1.4]]),
    warm: env('#3a2418', '#7a4a28', '#20140e', [[new THREE.Vector3(0, 0.6, 0), '#ffb066', 6, 3.0], [new THREE.Vector3(1, 0.3, 0.3), '#ffc27a', 4, 2.0], [new THREE.Vector3(-1, 0.3, -0.4), '#ffb066', 4, 2.0]]),
  };
}
