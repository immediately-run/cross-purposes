// Room in the streets. People and vehicles are drawn larger than life, so narrow streets are drawn wider
// than they are, as on a printed map: the fronts of the houses are set back. Only for looks; the
// rules know the real houses. Also finds the street somebody stands in line along.
import { unpack, type City } from '../sim/city.ts';

/** Metres kept free on each side of the middle of a street, by its level. */
export const ROOM = [11.5, 11.5, 12.5, 13.5];
/** A wall is cut into pieces this long where it is moved, so that it follows the street round a bend. */
const PIECE = 10;
/** A house reaching this far over a street is cut back to its own side; further, and it is a passage under it. */
const OVER = 15;
const CELL = 32;

type Stretch = [ax: number, ay: number, bx: number, by: number, room: number];

/** Whether two stretches cross. */
const crosses = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): boolean => {
  const side = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  return side(ax, ay, bx, by, cx, cy) > 0 !== side(ax, ay, bx, by, dx, dy) > 0 && side(cx, cy, dx, dy, ax, ay) > 0 !== side(cx, cy, dx, dy, bx, by) > 0;
};

/** The outline of every house in the map file, x and y in turn, moved back from the streets; empty where nothing is left. */
export function setBack(city: City): number[][] {
  const cols = Math.ceil(city.width / CELL) + 1;
  const cells = new Map<number, Stretch[]>();
  for (const e of city.edges) {
    if (e.metro || e.bridge) continue;
    const room = ROOM[e.level];
    for (let i = 2; i < e.points.length; i += 2) {
      const s: Stretch = [e.points[i - 2], e.points[i - 1], e.points[i], e.points[i + 1], room];
      const [left, right, top, low] = [Math.min(s[0], s[2]) - OVER, Math.max(s[0], s[2]) + OVER, Math.min(s[1], s[3]) - OVER, Math.max(s[1], s[3]) + OVER];
      for (let r = Math.floor(top / CELL); r <= low / CELL; r++) {
        for (let c = Math.floor(left / CELL); c <= right / CELL; c++) {
          const list = cells.get(r * cols + c);
          if (list) list.push(s);
          else cells.set(r * cols + c, [s]);
        }
      }
    }
  }
  const near = (x: number, y: number) => cells.get(Math.floor(y / CELL) * cols + Math.floor(x / CELL));

  return city.file.buildings.map((b) => {
    const ring = unpack(b, 3);
    let [mx, my] = [0, 0];
    for (let i = 0; i < ring.length; i += 2) [mx, my] = [mx + (ring[i] * 2) / ring.length, my + (ring[i + 1] * 2) / ring.length];
    const out: number[] = [];
    let moved = false;
    for (let i = 0; i < ring.length; i += 2) {
      const [ax, ay, bx, by] = [ring[i], ring[i + 1], ring[(i + 2) % ring.length], ring[(i + 3) % ring.length]];
      const parts = near(ax, ay) || near(bx, by) || near((ax + bx) / 2, (ay + by) / 2) ? Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / PIECE)) : 1;
      for (let k = 0; k < parts; k++) {
        const [fromX, fromY] = [ax + ((bx - ax) * k) / parts, ay + ((by - ay) * k) / parts];
        let [x, y] = [fromX, fromY];
        // More than once, because a corner lies between two streets.
        for (let turn = 0; turn < 4; turn++) {
          let far = 0;
          for (const [cx, cy, dx, dy, room] of near(x, y) ?? []) {
            const t = Math.max(0, Math.min(1, ((x - cx) * (dx - cx) + (y - cy) * (dy - cy)) / ((dx - cx) ** 2 + (dy - cy) ** 2 || 1)));
            const [qx, qy] = [cx + (dx - cx) * t, cy + (dy - cy) * t];
            let [nx, ny] = [x - qx, y - qy];
            const d = Math.hypot(nx, ny);
            const over = d < OVER && crosses(mx, my, x, y, cx, cy, dx, dy);
            if (d >= room && !over) continue;
            if (d < 0.1) {
              const long = Math.hypot(dx - cx, dy - cy) || 1;
              [nx, ny] = [-(dy - cy) / long, (dx - cx) / long];
              if (nx * (mx - qx) + ny * (my - qy) < 0) [nx, ny] = [-nx, -ny];
            } else [nx, ny] = over ? [-nx / d, -ny / d] : [nx / d, ny / d];
            far = Math.max(far, Math.hypot(qx + nx * room - x, qy + ny * room - y));
            [x, y] = [qx + nx * room, qy + ny * room];
          }
          if (far < 0.2) break;
          moved = true;
        }
        out.push(x, y);
      }
    }
    if (!moved) return ring;
    // Of sheds right by the street next to nothing is left; without them it looks better. Places in the game stay.
    const left = tidy(out);
    return b[2] !== 1 && surface(left) < 0.15 * surface(ring) ? [] : left;
  });
}

function surface(ring: number[]): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) sum += ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
  return Math.abs(sum / 2);
}

/** Without corners that say nothing. */
function tidy(ring: number[]): number[] {
  const out: number[] = [];
  const n = ring.length;
  for (let i = 0; i < n; i += 2) {
    const [ax, ay] = out.length > 0 ? out.slice(-2) : [ring[n - 2], ring[n - 1]];
    const [x, y, bx, by] = [ring[i], ring[i + 1], ring[(i + 2) % n], ring[(i + 3) % n]];
    const long = Math.hypot(bx - ax, by - ay);
    if (Math.hypot(x - ax, y - ay) < 0.3) continue;
    if (long > 0.3 && Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / long < 0.15 && (x - ax) * (bx - x) + (y - ay) * (by - y) > 0) continue;
    out.push(x, y);
  }
  return out;
}

/**
 * A way of `metres` along the streets from a place, x and y in turn, for those of whom nobody saw where they
 * came from. It leaves in the direction given as far as there is a street, or by any of them; `choice`
 * says which. Empty where there is no street.
 */
export function wayAlong(city: City, x: number, y: number, metres: number, toward: [number, number] | null, choice = 0): number[] {
  // The nearest point of any street.
  let best = { d: 20, edge: -1, i: 0, x, y };
  for (const e of city.edges) {
    if (e.metro) continue;
    for (let i = 2; i < e.points.length; i += 2) {
      const [ax, ay, bx, by] = [e.points[i - 2], e.points[i - 1], e.points[i], e.points[i + 1]];
      if (Math.min(ax, bx) - 20 > x || Math.max(ax, bx) + 20 < x || Math.min(ay, by) - 20 > y || Math.max(ay, by) + 20 < y) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
      const [qx, qy] = [ax + (bx - ax) * t, ay + (by - ay) * t];
      const d = Math.hypot(qx - x, qy - y);
      if (d < best.d - 1e-6) best = { d, edge: e.id, i, x: qx, y: qy };
    }
  }
  if (best.edge < 0) return [];
  const heading = (points: number[]): [number, number] => {
    // Judged a few metres on, because streets begin with tiny bends.
    let k = 2;
    while (k + 2 < points.length && Math.hypot(points[k] - points[0], points[k + 1] - points[1]) < 12) k += 2;
    const d = Math.hypot(points[k] - points[0], points[k + 1] - points[1]) || 1;
    return [(points[k] - points[0]) / d, (points[k + 1] - points[1]) / d];
  };
  const leaving = (node: number, not: number) => city.around[node].filter((id) => id !== not && !city.edges[id].metro).map((id) => {
    const e = city.edges[id];
    const points = e.a === node ? e.points : flip(e.points);
    return { id, end: e.a === node ? e.b : e.a, points, level: e.level, way: heading(points) };
  });
  const start = city.edges[best.edge];
  const node = [start.a, start.b].find((n) => Math.hypot(city.nodes[n].x - best.x, city.nodes[n].y - best.y) < 2);
  let options: Array<{ id: number; end: number; points: number[]; level: number; way: [number, number] }>;
  if (node !== undefined) options = leaving(node, -1);
  else {
    const on = [best.x, best.y, ...start.points.slice(best.i)];
    const back = [best.x, best.y, ...flip(start.points.slice(0, best.i))];
    options = [{ id: start.id, end: start.b, points: on, level: start.level, way: heading(on) }, { id: start.id, end: start.a, points: back, level: start.level, way: heading(back) }];
  }
  const along = (way: [number, number], to: [number, number]) => way[0] * to[0] + way[1] * to[1];
  let next = toward
    ? options.sort((a, b) => along(b.way, toward) - along(a.way, toward))[0]
    : options.sort((a, b) => b.level - a.level || b.points.length - a.points.length)[choice % options.length];
  const out: number[] = [];
  let long = 0;
  const seen = new Set<number>();
  while (next && !seen.has(next.id)) {
    seen.add(next.id);
    for (let i = 0; i < next.points.length; i += 2) {
      const n = out.length;
      const d = n > 0 ? Math.hypot(next.points[i] - out[n - 2], next.points[i + 1] - out[n - 1]) : 1;
      if (d < 0.01) continue;
      if (n > 0) long += d;
      out.push(next.points[i], next.points[i + 1]);
    }
    if (long >= metres) break;
    const last = flip(next.points);
    const [bx, by] = heading(last);
    const ahead: [number, number] = [-bx, -by];
    next = leaving(next.end, next.id).sort((a, b) => along(b.way, ahead) - along(a.way, ahead))[0];
  }
  return out;
}

const flip = (points: number[]): number[] => {
  const out: number[] = [];
  for (let i = points.length - 2; i >= 0; i -= 2) out.push(points[i], points[i + 1]);
  return out;
};
