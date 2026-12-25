// The shape of the ground. Only for looks: the rules know a flat city.
import { unpack, type City } from '../sim/city.ts';
import { groundX, groundY, RISE, type Camera } from './camera.ts';

export interface HillsFile {
  step: number;
  cols: number;
  /** Metres above the river, each row as steps from one point to the next. */
  rows: number[][];
}

export interface Hills {
  /** Metres above the river. */
  at: (x: number, y: number) => number;
  /** Top of the building a site is in. */
  roofs: number[];
}

export function createHills({ step, cols, rows }: HillsFile, city: City): Hills {
  const grid = new Float32Array(cols * rows.length);
  rows.forEach((row, r) => {
    let h = 0;
    row.forEach((by, c) => (grid[r * cols + c] = h += by));
  });
  const at = (x: number, y: number): number => {
    const col = Math.max(0, Math.min(cols - 1.001, x / step));
    const row = Math.max(0, Math.min(rows.length - 1.001, y / step));
    const [c, r] = [Math.floor(col), Math.floor(row)];
    const [u, v] = [col - c, row - r];
    const i = r * cols + c;
    return (grid[i] * (1 - u) + grid[i + 1] * u) * (1 - v) + (grid[i + cols] * (1 - u) + grid[i + cols + 1] * u) * v;
  };
  const roofs = city.sites.map((s) => at(s.x, s.y));
  for (const b of city.file.buildings) {
    const [height, site, flag] = b;
    if (flag === 1 && site >= 0) roofs[site] = baseOf({ at }, unpack(b, 3)).floor + height;
  }
  return { at, roofs };
}

/** Where a building stands: its floor, and the lowest ground its walls must reach. */
export function baseOf(hills: Pick<Hills, 'at'>, ring: number[]): { floor: number; foot: number } {
  let sum = 0;
  let foot = Infinity;
  for (let i = 0; i < ring.length; i += 2) {
    const h = hills.at(ring[i], ring[i + 1]);
    sum += h;
    foot = Math.min(foot, h);
  }
  return { floor: sum / (ring.length / 2), foot };
}

/** The place on the ground under a point of the screen. */
export function groundUnder(cam: Camera, hills: Hills, sx: number, sy: number): { x: number; y: number } {
  const x = groundX(cam, sx);
  let y = groundY(cam, sy);
  // Higher ground is drawn further up, so what is seen here lies further south.
  for (let i = 0; i < 10; i++) y += (groundY(cam, sy + hills.at(x, y) * RISE * cam.zoom) - y) * 0.6;
  return { x, y };
}
