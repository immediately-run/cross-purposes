// Puts the figures of every team, van and crew where they stand, for the scene to draw. Figures are
// larger than life, and larger still from further away, so that a phone shows who they are.
import type { TeamView, View } from '../sim/view.ts';
import { RISE, screenX, screenY, type Camera } from './camera.ts';
import type { Hills } from './hills.ts';
import type { ModelName } from './models.ts';
import type { Motion } from './motion.ts';
import { colorOf, rgb } from './palette.ts';

/** Below this zoom there are only badges. */
export const FIGURES_FROM = 0.34;

/** Numbers for each figure: x, y, z, direction x and y, size, red, green, blue, step. */
export const PER_FIGURE = 10;
export type Crowd = Map<ModelName, number[]>;

/** Height of a person in metres of the map. */
export const tall = (cam: Camera): number => 9 + 27 / cam.zoom;

/** Figures are drawn this much higher than wide, because houses are drawn lower than they are. */
export const STRETCH = 1.25;
/** Pixels from the feet of a person to the top of the head. */
export const headroom = (cam: Camera): number => tall(cam) * STRETCH * RISE * cam.zoom;

export interface Placed {
  t: TeamView;
  /** Middle of the team on the map, and how high the ground or roof is there. */
  x: number;
  y: number;
  z: number;
  /** Where its feet are on the screen. */
  sx: number;
  sy: number;
  /** Direction it faces. */
  fx: number;
  fy: number;
  moving: boolean;
}

/** Where each team stands. Teams at the same place stand side by side. */
export function placeTeams(cam: Camera, hills: Hills, view: View, motion: Motion, now: number): Placed[] {
  const out: Placed[] = [];
  const near = cam.zoom >= FIGURES_FROM;
  for (const t of [...view.teams].sort((a, b) => a.id - b.id)) {
    const at = motion.at(t.id, now) ?? { x: t.x, y: t.y, fx: 0, fy: 1, moving: false };
    const inside = t.inside >= 0;
    let { x, y } = at;
    if (inside) [x, y] = motion.site(t.inside);
    const z = inside && near ? hills.roofs[t.inside] : hills.at(x, y);
    const sy = screenY(cam, y, z);
    let sx = screenX(cam, x);
    if (sx < -80 || sy < -80 || sx > cam.width + 80 || sy > cam.height + 80) continue;
    // Their figures and tags must not cover each other.
    const wide = near ? 40 : 32;
    if (t.ride !== 3) {
      for (let i = 0; i < 8 && out.some((p) => Math.abs(p.sx - sx) < wide - 2 && Math.abs(p.sy - sy) < wide - 2); i++) {
        sx += wide;
        x += wide / cam.zoom;
      }
    }
    out.push({ t, x, y, z, sx, sy, fx: at.fx, fy: at.fy, moving: at.moving });
  }
  return out;
}

const NEAR_WHITE: [number, number, number] = [235, 232, 245];

/** Everybody who is drawn as a figure at this zoom. */
export function crowdOf(cam: Camera, hills: Hills, view: View, motion: Motion, placed: Placed[], now: number): Crowd {
  const crowd: Crowd = new Map();
  if (cam.zoom < FIGURES_FROM) return crowd;
  const size = tall(cam);
  const add = (model: ModelName, x: number, y: number, z: number, fx: number, fy: number, scale: number, color: number[], step: number) => {
    const list = crowd.get(model) ?? [];
    crowd.set(model, list);
    list.push(x, y, z, fx, fy, scale, color[0] / 255, color[1] / 255, color[2] / 255, step);
  };

  for (const p of placed) {
    const { t } = p;
    // Those in a van or on the metro are not to be seen.
    if (t.ride >= 2) continue;
    let [fx, fy] = [p.fx, p.fy];
    if (t.fighting) {
      const foe = placed.filter((o) => o.t.owner !== t.owner && o.t.fighting).sort((a, b) => (a.x - p.x) ** 2 + (a.y - p.y) ** 2 - (b.x - p.x) ** 2 - (b.y - p.y) ** 2)[0];
      const d = foe ? Math.hypot(foe.x - p.x, foe.y - p.y) : 0;
      if (foe && d > 1) [fx, fy] = [(foe.x - p.x) / d, (foe.y - p.y) / d];
    }
    const color = rgb(colorOf(t.owner));
    const cars = t.kinds.filter((k) => k === 'truck' || k === 'armour');
    const people = t.kinds.filter((k) => k !== 'truck' && k !== 'armour').sort((a, b) => Number(b === 'head') - Number(a === 'head'));
    const all: ModelName[] = [...cars, ...people, ...(t.cargo === 1 ? (['person'] as const) : [])];
    // Vehicles go in front, one after the other; people follow two by two.
    const count = all.length - cars.length;
    const front = (cars.length * 1.7 + Math.ceil(count / 2) * 0.5) / 2;
    all.forEach((kind, i) => {
      const car = i < cars.length;
      const k = i - cars.length;
      const ahead = size * (front - (car ? 0.85 + i * 1.7 : cars.length * 1.7 + 0.25 + Math.floor(k / 2) * 0.5));
      const side = size * (car || (k === count - 1 && count % 2 === 1) ? 0 : k % 2 === 0 ? -0.29 : 0.29);
      const [x, y] = [p.x + fx * ahead - fy * side, p.y + fy * ahead + fx * side];
      const z = t.inside >= 0 ? p.z : hills.at(x, y);
      const big = kind === 'head' ? 1.22 : kind === 'lieutenant' ? 1.08 : car ? 0.95 : 1;
      add(kind, x, y, z, fx, fy, size * big, kind === 'person' ? NEAR_WHITE : color, p.moving && !car ? now / 95 + i * 1.7 : 0);
      if (kind === 'truck' && t.cargo === 2) add('object', x - fx * 0.35 * size, y - fy * 0.35 * size, z + size * 0.86, fx, fy, size, color, 0);
    });
  }
  for (const w of view.workers) {
    const at = motion.at(w.id, now) ?? { x: w.x, y: w.y, fx: 0, fy: 1, moving: false };
    const sx = screenX(cam, at.x);
    if (sx < -40 || sx > cam.width + 40) continue;
    const z = hills.at(at.x, at.y);
    const sy = screenY(cam, at.y, z);
    if (sy < -40 || sy > cam.height + 60) continue;
    const small = size * 0.8;
    add(w.kind, at.x, at.y, z, at.fx, at.fy, small, rgb(colorOf(w.owner)), 0);
    if (w.kind === 'van' && w.load > 0) add('object', at.x - at.fx * 0.2 * small, at.y - at.fy * 0.2 * small, z + small * 1.12, at.fx, at.fy, small * 0.8, NEAR_WHITE, 0);
  }
  return crowd;
}
