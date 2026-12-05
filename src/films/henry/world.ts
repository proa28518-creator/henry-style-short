// Henry's sets: four places along one street, built once. The brain stage (a plaza with a giant brain, a balance
// scale, a battery gauge and a bare bulb), Hartford hospital outside, the operating room, and Henry's room.
// Units are metres, y is up; the camera mostly looks towards -z. Places sit at x = 0, 34, 68, 102 so a look's
// shadow box can sit over one place at a time.
import * as THREE from 'three';
import { boxUVs, canvasTexture, paint, planeUVs } from '../../engine/paint';
import { rng } from '../../engine/util';

const R = rng(97); // every random choice comes from a seed: each Remotion worker builds the same set
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- the spots the shots aim at
export const BRAIN = V(0, 2.05, -0.6); // the giant brain's centre, on its pedestal
export const STAGE_MARK = V(0, 0.25, 2.9); // on the plaza, in front of the pedestal: where Henry stands under it
export const SCALE_POS = V(2.7, 1.2, 1.7); // the balance scale's beam
export const GAUGE_POS = V(-2.7, 1.5, 1.9); // the battery gauge's face
export const BULB_POS = V(2.5, 1.6, -2.4); // the bare bulb's glass
export const HOSP_DOOR = V(34, 0, -0.9);
export const HOSP_PATH_A = V(34, 0, 5.4); // the path's near end: Henry walks from here to the door
export const HOSP_PATH_B = V(34, 0, 0.5);
export const FORM_POS = V(35.6, 1.2, -0.2); // the admission form on its board by the door
export const OR_TABLE = V(68, 1.07, -0.8); // the operating table's top
export const OR_SCOV = V(67.0, 0, 0.3); // where Scoville stands, by the table
export const OR_MODEL = V(66.2, 1.08, -1.6); // the little brain model on the side table
export const OR_DOOR = V(65.2, 0, -3.3); // the dark doorway in the OR's back wall
export const HOME_MARK = V(102, 0, 1.2); // the middle of Henry's room
export const HOME_BED = V(100.2, 0.67, -2.1); // sitting on the bed, at the pillow end
export const HOME_CHAIR = V(103.4, 0, 0.7); // the chair that stays empty at the end
export const HOME_DOOR = V(104.6, 0, -2.7); // visitors come in here, as strangers
export const CAL_STACK = V(100.6, 0.45, 1.9); // the pile of torn-off calendar pages: 55 years of them
/** Towards the sun (the day's key light): high, front right, so faces and fronts are lit and shadows fall back left. */
export const SUN_DIR = V(0.5, 0.78, 0.42).normalize();
/** The night key direction (the room looks borrow it as window light). */
export const MOON_DIR = V(0.35, 0.55, -0.76).normalize();
/** Where the moon's disc would hang: unused by day (the day sky draws no moon), set once by the film anyway. */
export const MOON_SKY = V(-0.285, 0.31, -0.905).normalize();

/** A mesh that casts and takes shadows, added to a parent at (x, y, z). */
function mesh(g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], parent: THREE.Object3D, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = shadow;
  o.receiveShadow = true;
  parent.add(o);
  return o;
}
/** A box with UVs in metres, so a painted surface keeps its real size on any box (paint.ts's boxUVs). */
function box(w: number, h: number, d: number, m: THREE.Material | THREE.Material[], parent: THREE.Object3D, x: number, y: number, z: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  boxUVs(g, w, h, d, R);
  return mesh(g, m, parent, x, y, z);
}
/** A standing sign: a canvas with one big word or number on it (in-world text names the story's key nouns).
 *  depthWrite stays on (the default), so depth of field treats it as the solid board it is. */
function sign(text: string, w: number, h: number, bg: string, fg: string, sub = '') {
  const tex = canvasTexture(256, Math.round(256 * (h / w)), (c) => {
    const cw = c.canvas.width;
    const ch = c.canvas.height;
    c.fillStyle = bg;
    c.fillRect(0, 0, cw, ch);
    c.fillStyle = fg;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `900 ${sub ? ch * 0.52 : ch * 0.68}px Inter, sans-serif`;
    c.fillText(text, cw / 2, sub ? ch * 0.38 : ch * 0.52);
    if (sub) {
      c.font = `700 ${ch * 0.16}px Inter, sans-serif`;
      c.fillText(sub, cw / 2, ch * 0.78);
    }
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A cartoon brain: two pink hemispheres with wrinkle rings and a stem, and the little seahorse of hippocampus
 *  riding on its front, in its own glowing material so a shot can light it up. */
function buildBrain(parent: THREE.Object3D, cx: number, cy: number, cz: number, r: number, hippoMat: THREE.MeshStandardMaterial) {
  const g = new THREE.Group();
  g.position.set(cx, cy, cz);
  parent.add(g);
  const flesh = new THREE.MeshStandardMaterial({ color: '#e58aa5', roughness: 0.55 });
  const dark = new THREE.MeshStandardMaterial({ color: '#d6728f', roughness: 0.6 });
  for (const sx of [-1, 1]) {
    const h = mesh(new THREE.SphereGeometry(r, 24, 18), flesh, g, sx * r * 0.34, 0, 0);
    h.scale.set(0.82, 0.76, 1.02);
    for (let i = 0; i < 3; i++) {
      const t = mesh(new THREE.TorusGeometry(r * (0.55 + i * 0.16), r * 0.085, 8, 24), dark, g, sx * r * 0.34, r * 0.18 - i * r * 0.2, r * 0.18);
      t.rotation.set(1.2 + i * 0.35, 0.4 * sx, 0.3 * sx);
    }
  }
  box(r * 0.36, r * 0.5, r * 0.42, dark, g, 0, -r * 0.82, -r * 0.1); // the stem, down to the pedestal
  const hip = mesh(new THREE.TorusGeometry(r * 0.17, r * 0.06, 10, 20, Math.PI * 1.4), hippoMat, g, r * 0.52, -r * 0.12, r * 0.82, false);
  hip.rotation.set(0.4, 0.5, 1.9);
  return g;
}

export interface World {
  brainG: THREE.Group; // the giant brain (it bobs, gently, in the stage shots)
  hippoMat: THREE.MeshStandardMaterial; // the giant brain's hippocampus: its glow is set per shot
  brainLight: THREE.PointLight; // a soft pink light the stage shots raise when the brain "burns" its 20 watts
  needle: THREE.Mesh; // the gauge's needle: the stage shots swing it
  bulbGlass: THREE.MeshStandardMaterial;
  bulbLight: THREE.PointLight;
  orLight: THREE.PointLight; // the operating lamp (Look.lamp drives it)
  orLampGlass: THREE.MeshStandardMaterial;
  orHippoMat: THREE.MeshStandardMaterial; // the OR model's hippocampus
  roomLampLight: THREE.PointLight; // Henry's standing lamp (Look.lamp drives it)
  roomLampGlass: THREE.MeshStandardMaterial;
}

export function buildWorld(scene: THREE.Scene): World {
  const root = new THREE.Group();
  scene.add(root);
  const grass = paint('grass', { seed: 3, grime: 0 });
  const groundG = new THREE.PlaneGeometry(420, 300);
  planeUVs(groundG, 420, 300);
  groundG.rotateX(-Math.PI / 2);
  mesh(groundG, grass, root, 50, 0, 0, false);
  const stone = paint('stone', { base: '#b9b2a6', seed: 11, grime: 0.3 });
  const wood = paint('wood', { base: '#5a3a26', seed: 10, grime: 0 });
  const iron = new THREE.MeshStandardMaterial({ color: '#23222a', roughness: 0.45, metalness: 0.5 });

  // ================================================================ the brain stage (x = 0)
  const plazaG = new THREE.CylinderGeometry(5, 5.3, 0.25, 40);
  mesh(plazaG, paint('slabs', { seed: 14, grime: 0.15 }), root, 0, 0.125, 0, false);
  box(1.5, 1.1, 1.5, stone, root, 0, 0.8, -0.6); // the pedestal
  const hippoMat = new THREE.MeshStandardMaterial({ color: '#c97b2d', emissive: '#ffb340', emissiveIntensity: 0.25, roughness: 0.5 });
  const brainG = buildBrain(root, 0, 2.05, -0.6, 1.05, hippoMat);
  const brainLight = new THREE.PointLight('#ffc4d0', 0, 0, 2);
  brainLight.position.set(0, 2.1, 0.9);
  scene.add(brainLight);

  // the balance scale: a little brain against an iron weight, and the 2% sign in front of it
  const scale = new THREE.Group();
  scale.position.set(2.7, 0.25, 1.7);
  root.add(scale);
  mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.15, 10), iron, scale, 0, 0.58, 0);
  const beam = box(1.8, 0.06, 0.06, iron, scale, 0, 1.18, 0);
  beam.rotation.z = 0.07; // the brain's side rides a touch high: it weighs almost nothing
  for (const sx of [-1, 1]) {
    mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.05, 18), iron, scale, sx * 0.82, sx < 0 ? 1.06 : 0.94, 0);
    mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6), iron, scale, sx * 0.82, sx < 0 ? 1.18 : 1.06, 0, false);
  }
  const miniBrain = mesh(new THREE.SphereGeometry(0.24, 18, 12), new THREE.MeshStandardMaterial({ color: '#e58aa5', roughness: 0.55 }), scale, -0.82, 1.3, 0);
  miniBrain.scale.set(0.9, 0.78, 1.0);
  mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.3, 14), iron, scale, 0.82, 1.12, 0);
  const s2 = sign('2%', 1.0, 1.0, '#f6f2e8', '#22303c');
  s2.position.set(2.7, 0.85, 2.8);
  root.add(s2);
  mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8), iron, root, 2.7, 0.25, 2.82);

  // the battery gauge: a board with a dial; the needle is the shot's to swing
  const gauge = new THREE.Group();
  gauge.position.set(-2.7, 0.25, 1.9);
  root.add(gauge);
  box(0.09, 0.5, 0.09, wood, gauge, -0.55, 0.25, 0);
  box(0.09, 0.5, 0.09, wood, gauge, 0.55, 0.25, 0);
  box(1.35, 1.75, 0.1, paint('wood', { base: '#7a5230', seed: 15, grime: 0.1 }), gauge, 0, 1.28, 0);
  const dial = mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.05, 28), new THREE.MeshStandardMaterial({ color: '#f6f2e8', roughness: 0.4 }), gauge, 0, 1.5, 0.07, false);
  dial.rotation.x = Math.PI / 2;
  for (let i = 0; i <= 4; i++) {
    const a = Math.PI * 0.75 - i * (Math.PI * 0.375);
    box(0.045, 0.13, 0.02, iron, gauge, Math.cos(a) * 0.4, 1.5 + Math.sin(a) * 0.4, 0.11);
  }
  const needleGeo = new THREE.BoxGeometry(0.05, 0.44, 0.03);
  needleGeo.translate(0, 0.17, 0); // the pivot is the dial's centre
  const needle = mesh(needleGeo, new THREE.MeshStandardMaterial({ color: '#c03a30', roughness: 0.4 }), gauge, 0, 1.5, 0.13, false);
  needle.rotation.z = 2.35; // at rest, on empty
  const s20 = sign('20%', 0.85, 0.42, '#f6f2e8', '#22303c');
  s20.position.set(0, 0.68, 0.07);
  gauge.add(s20);

  // the bare bulb on its stand: dimmer than the brain, and the last prop on the plaza
  mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.14, 14), iron, root, 2.5, 0.32, -2.4);
  mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.3, 10), iron, root, 2.5, 1.0, -2.4);
  mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 10), iron, root, 2.5, 1.7, -2.4);
  const bulbGlass = new THREE.MeshStandardMaterial({ color: '#f2e6cc', emissive: '#ffd9a0', emissiveIntensity: 0.3, roughness: 0.25 });
  mesh(new THREE.SphereGeometry(0.17, 18, 12), bulbGlass, root, 2.5, 1.52, -2.4, false);
  const bulbLight = new THREE.PointLight('#ffd9a0', 0, 0, 2);
  bulbLight.position.copy(BULB_POS).setY(1.52);
  scene.add(bulbLight);

  // ================================================================ Hartford hospital (x = 34)
  const hosp = new THREE.Group();
  root.add(hosp);
  const plasterW = paint('plaster', { base: '#edf0e8', seed: 17, grime: 0.2 });
  box(10, 5.2, 4, plasterW, hosp, 34, 2.6, -3);
  box(10.8, 0.25, 5, paint('tiles', { base: '#8a4a3a', seed: 9, grime: 0, rotate: true }), hosp, 34, 5.35, -3);
  const red = new THREE.MeshStandardMaterial({ color: '#c03a30', roughness: 0.5 });
  box(0.28, 1.1, 0.1, red, hosp, 34, 4.55, -0.94);
  box(0.85, 0.28, 0.1, red, hosp, 34, 4.55, -0.94);
  const sHosp = sign('HARTFORD', 3.4, 0.62, '#2f5f7a', '#ffffff');
  sHosp.position.set(34, 3.6, -0.93);
  hosp.add(sHosp);
  box(1.3, 2.5, 0.1, wood, hosp, 34, 1.25, -0.94); // the door
  box(1.7, 0.14, 0.6, stone, hosp, 34, 0.07, -0.6); // the step
  const glassD = new THREE.MeshStandardMaterial({ color: '#33424e', roughness: 0.2 });
  for (const [wx, wy] of [[31.2, 2.2], [36.8, 2.2], [31.2, 4.3], [36.8, 4.3]] as [number, number][])
    mesh(new THREE.PlaneGeometry(0.95, 1.25), glassD, hosp, wx, wy, -0.96, false);
  const pathG = new THREE.PlaneGeometry(2.2, 8.5);
  planeUVs(pathG, 2.2, 8.5);
  pathG.rotateX(-Math.PI / 2);
  mesh(pathG, paint('slabs', { seed: 18, grime: 0.2 }), hosp, 34, 0.012, 2.6, false);
  const s1953 = sign('1953', 1.1, 0.8, '#f6f2e8', '#22303c');
  s1953.position.set(32.2, 0.85, 2.6);
  s1953.rotation.y = 0.3;
  hosp.add(s1953);
  mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 8), iron, hosp, 32.2, 0.28, 2.62);
  // the admission form on its board by the door: the 27 macro lives here
  const formTex = canvasTexture(256, 340, (c) => {
    const cw = c.canvas.width;
    const ch = c.canvas.height;
    c.fillStyle = '#f8f5ec';
    c.fillRect(0, 0, cw, ch);
    c.fillStyle = '#c03a30';
    c.fillRect(cw / 2 - 8, 18, 16, 44);
    c.fillRect(cw / 2 - 22, 32, 44, 16);
    c.fillStyle = '#8a94a0';
    for (let i = 0; i < 4; i++) c.fillRect(28, 92 + i * 26, cw - 56, 5);
    c.fillStyle = '#22303c';
    c.textAlign = 'center';
    c.font = '900 120px Inter, sans-serif';
    c.fillText('27', cw / 2, ch - 118);
    c.font = '700 30px Inter, sans-serif';
    c.fillText('YEARS OLD', cw / 2, ch - 62);
  });
  const form = new THREE.Group();
  form.position.set(35.6, 0, -0.2);
  form.rotation.y = -0.35;
  hosp.add(form);
  box(0.09, 1.1, 0.09, wood, form, 0, 0.55, -0.06);
  const formBoard = box(0.9, 1.2, 0.05, wood, form, 0, 1.25, 0);
  const formPaper = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 1.04), new THREE.MeshStandardMaterial({ map: formTex, roughness: 0.8 }));
  formPaper.position.set(0, 0, 0.04);
  formBoard.add(formPaper);

  // ================================================================ the operating room (x = 68)
  const oroom = new THREE.Group();
  root.add(oroom);
  const orFloorG = new THREE.PlaneGeometry(10, 8.5);
  planeUVs(orFloorG, 10, 8.5);
  orFloorG.rotateX(-Math.PI / 2);
  mesh(orFloorG, paint('tiles', { base: '#b9cdc2', seed: 19, grime: 0.1 }), oroom, 68, 0.01, 0, false);
  const orWall = paint('plaster', { base: '#cfe0d8', seed: 20, grime: 0.15 });
  box(10, 3.6, 0.2, orWall, oroom, 68, 1.8, -3.6);
  box(0.2, 3.6, 7.4, orWall, oroom, 63.4, 1.8, 0);
  // the dark doorway: a black opening in the back wall, the unknown the doctors walk into
  mesh(new THREE.PlaneGeometry(1.15, 2.35), new THREE.MeshBasicMaterial({ color: '#06080c' }), oroom, 65.2, 1.18, -3.48, false);
  box(1.35, 0.12, 0.1, wood, oroom, 65.2, 2.42, -3.46);
  box(0.12, 2.4, 0.1, wood, oroom, 64.6, 1.2, -3.46);
  box(0.12, 2.4, 0.1, wood, oroom, 65.8, 1.2, -3.46);
  // the operating table and its sheet
  box(0.6, 0.8, 0.6, iron, oroom, 68, 0.4, -0.8);
  box(2.1, 0.16, 0.85, new THREE.MeshStandardMaterial({ color: '#9fb4ac', roughness: 0.4 }), oroom, 68, 0.94, -0.8);
  box(2.14, 0.05, 0.89, new THREE.MeshStandardMaterial({ color: '#f2f4f0', roughness: 0.8 }), oroom, 68, 1.05, -0.8);
  // the big lamp over the table
  mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 10), iron, oroom, 68, 3.25, -0.8);
  const orDish = mesh(new THREE.CylinderGeometry(0.58, 0.42, 0.16, 24), iron, oroom, 68, 2.85, -0.8);
  orDish.rotation.x = 0.25;
  const orLampGlass = new THREE.MeshStandardMaterial({ color: '#fdf6da', emissive: '#fff2c0', emissiveIntensity: 0, roughness: 0.3 });
  const orGlassMesh = mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 24), orLampGlass, oroom, 68, 2.76, -0.72, false);
  orGlassMesh.rotation.x = 0.25;
  const orLight = new THREE.PointLight('#fff2c0', 0, 0, 2);
  orLight.position.set(68, 2.4, -0.7);
  scene.add(orLight);
  // the side table with the brain model (the macro_insert prop) and an instrument tray
  box(1.3, 0.06, 0.7, iron, oroom, 66.2, 0.78, -1.6);
  for (const [lx, lz] of [[65.65, -1.85], [66.75, -1.85], [65.65, -1.35], [66.75, -1.35]] as [number, number][])
    box(0.05, 0.78, 0.05, iron, oroom, lx, 0.39, lz);
  const orHippoMat = new THREE.MeshStandardMaterial({ color: '#c97b2d', emissive: '#ffb340', emissiveIntensity: 0.4, roughness: 0.5 });
  buildBrain(oroom, 66.2, 1.12, -1.6, 0.3, orHippoMat);
  box(0.9, 0.05, 0.55, iron, oroom, 70.1, 0.82, -1.5);
  box(0.05, 0.82, 0.05, iron, oroom, 69.7, 0.41, -1.5);
  box(0.05, 0.82, 0.05, iron, oroom, 70.5, 0.41, -1.5);
  box(0.34, 0.05, 0.1, new THREE.MeshStandardMaterial({ color: '#c8ccd0', roughness: 0.3, metalness: 0.7 }), oroom, 70.0, 0.88, -1.5);
  box(0.26, 0.04, 0.08, new THREE.MeshStandardMaterial({ color: '#c8ccd0', roughness: 0.3, metalness: 0.7 }), oroom, 70.35, 0.87, -1.42);
  box(1.8, 2.0, 0.5, paint('wood', { base: '#6a4a30', seed: 22, grime: 0.1 }), oroom, 70.6, 1.0, -3.25); // a cabinet

  // ================================================================ Henry's room (x = 102)
  const home = new THREE.Group();
  root.add(home);
  const homeFloorG = new THREE.PlaneGeometry(10, 8.5);
  planeUVs(homeFloorG, 10, 8.5);
  homeFloorG.rotateX(-Math.PI / 2);
  mesh(homeFloorG, paint('wood', { base: '#8a6040', seed: 23, grime: 0.15 }), home, 102, 0.01, 0.3, false);
  const homeWall = paint('plaster', { base: '#e8d8bc', seed: 24, grime: 0.25 });
  box(10, 3.4, 0.2, homeWall, home, 102, 1.7, -3.1);
  box(0.2, 3.4, 7.2, homeWall, home, 97.4, 1.7, 0.2);
  const rugG = new THREE.PlaneGeometry(3.6, 2.8);
  planeUVs(rugG, 3.6, 2.8);
  rugG.rotateX(-Math.PI / 2);
  mesh(rugG, paint('burlap', { base: '#a04a3a', seed: 25, grime: 0.1 }), home, 102.5, 0.025, 0.6, false);
  // the door the visitors come through
  box(1.05, 2.2, 0.09, wood, home, 104.6, 1.1, -2.98);
  box(1.25, 0.1, 0.12, wood, home, 104.6, 2.26, -2.98);
  mesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshStandardMaterial({ color: '#c8a050', metalness: 0.6, roughness: 0.35 }), home, 104.25, 1.05, -2.9);
  // the bed
  box(1.3, 0.3, 2.4, wood, home, 100.2, 0.3, -1.8);
  box(1.34, 0.55, 0.12, wood, home, 100.2, 0.55, -2.95);
  box(1.24, 0.22, 2.3, new THREE.MeshStandardMaterial({ color: '#f2ede2', roughness: 0.85 }), home, 100.2, 0.56, -1.8);
  box(1.26, 0.1, 1.35, new THREE.MeshStandardMaterial({ color: '#7a9ab0', roughness: 0.85 }), home, 100.2, 0.68, -1.25);
  box(0.8, 0.14, 0.5, new THREE.MeshStandardMaterial({ color: '#faf6ea', roughness: 0.9 }), home, 100.2, 0.72, -2.6);
  // the chair (his, and at the end nobody's) and the little table with the 2008 card
  box(0.55, 0.07, 0.55, wood, home, 103.4, 0.48, 0.7);
  box(0.55, 0.75, 0.07, wood, home, 103.4, 0.9, 0.42);
  for (const [lx, lz] of [[103.18, 0.48], [103.62, 0.48], [103.18, 0.92], [103.62, 0.92]] as [number, number][])
    box(0.06, 0.48, 0.06, wood, home, lx, 0.24, lz);
  box(1.1, 0.06, 0.7, wood, home, 103.4, 0.78, -1.3);
  box(0.07, 0.78, 0.07, wood, home, 102.95, 0.39, -1.55);
  box(0.07, 0.78, 0.07, wood, home, 103.85, 0.39, -1.05);
  const s2008 = sign('2008', 0.62, 0.4, '#f6f2e8', '#22303c');
  s2008.position.set(103.4, 1.02, -1.3);
  s2008.rotation.x = -0.28;
  home.add(s2008);
  // the calendar stack: a page torn off for every day he cannot remember, and the 55 sign
  for (let i = 0; i < 10; i++) {
    const p = box(0.62, 0.035, 0.45, new THREE.MeshStandardMaterial({ color: '#f4f1e6', roughness: 0.9 }), home, 100.6 + (R() - 0.5) * 0.05, 0.05 + i * 0.037, 1.9 + (R() - 0.5) * 0.05);
    p.rotation.y = (R() - 0.5) * 0.35;
  }
  const s55 = sign('55', 0.66, 0.66, '#f6f2e8', '#22303c', 'YEARS');
  s55.position.set(101.45, 0.55, 1.95);
  s55.rotation.y = -0.35;
  home.add(s55);
  mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.35, 8), iron, home, 101.45, 0.18, 1.98);
  // the wall calendar: a month of little squares, one day circled in red
  const calTex = canvasTexture(256, 312, (c) => {
    const cw = c.canvas.width;
    const ch = c.canvas.height;
    c.fillStyle = '#f8f5ec';
    c.fillRect(0, 0, cw, ch);
    c.fillStyle = '#c03a30';
    c.fillRect(0, 0, cw, 52);
    c.fillStyle = '#5a646e';
    for (let rI = 0; rI < 5; rI++)
      for (let cI = 0; cI < 7; cI++) c.fillRect(18 + cI * 32, 76 + rI * 42, 24, 30);
    c.strokeStyle = '#c03a30';
    c.lineWidth = 6;
    c.beginPath();
    c.arc(18 + 3 * 32 + 12, 76 + 2 * 42 + 15, 20, 0, Math.PI * 2);
    c.stroke();
  });
  const cal = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.1), new THREE.MeshStandardMaterial({ map: calTex, roughness: 0.85 }));
  cal.position.set(101.2, 2.05, -2.98);
  home.add(cal);
  // the standing lamp
  mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.06, 14), iron, home, 105.3, 0.03, -2.3);
  mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 8), iron, home, 105.3, 0.78, -2.3);
  const roomLampGlass = new THREE.MeshStandardMaterial({ color: '#f2e2c4', emissive: '#ffb860', emissiveIntensity: 0, roughness: 0.6, side: THREE.DoubleSide });
  mesh(new THREE.ConeGeometry(0.34, 0.32, 20, 1, true), roomLampGlass, home, 105.3, 1.62, -2.3, false);
  const roomLampLight = new THREE.PointLight('#ffb366', 0, 0, 2);
  roomLampLight.position.set(105.3, 1.45, -2.3);
  scene.add(roomLampLight);

  // ---------------- far hills, low and soft, so the horizon isn't a bare line (the fog does the rest)
  const hillM = paint('grass', { seed: 21, grime: 0, tint: '#b8c8a8' });
  for (const [x, z, sx, sy] of [[-60, -110, 70, 14], [30, -130, 90, 20], [110, -80, 60, 12], [-130, -40, 60, 10], [170, -60, 70, 12]] as [number, number, number, number][]) {
    const hill = mesh(new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), hillM, root, x, -0.5, z, false);
    hill.scale.set(sx, sy, sx * 0.6);
  }
  return { brainG, hippoMat, brainLight, needle, bulbGlass, bulbLight, orLight, orLampGlass, orHippoMat, roomLampLight, roomLampGlass };
}
