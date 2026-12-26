// The host tells us where things are a few times a second; this fills in the frames between.
import type { City } from '../sim/city.ts';
import type { View } from '../sim/view.ts';
import { wayAlong } from './streets.ts';

interface Track {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  /** Direction it faced at the start and faces at the end of this stretch. */
  wasX: number;
  wasY: number;
  faceX: number;
  faceY: number;
  /** When it last moved. */
  moved: number;
  /** Where it has been, x and y, the latest at the end; whoever comes behind goes the same way. */
  trail: number[];
  /** Whether its direction is known: not in its first moment in sight. */
  sure: boolean;
}

/** How long a trail is kept, in metres, and how far apart its points are. */
const TRAIL = 330;
const GAP = 3;

export interface Pose {
  x: number;
  y: number;
  fx: number;
  fy: number;
  moving: boolean;
  sure: boolean;
}

/** The direction in which a trail ends. */
function facing(trail: number[]): [number, number] {
  const n = trail.length;
  if (n < 4) return [0.6, 0.8];
  const [dx, dy] = [trail[n - 2] - trail[n - 4], trail[n - 1] - trail[n - 3]];
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  return [dx / d, dy / d];
}

export class Motion {
  private tracks = new Map<number, Track>();
  private since = 0;
  private span = 200;
  private last = 0;
  private readonly city: City;

  constructor(city: City) {
    this.city = city;
  }

  /** A new state of the match has come in. */
  update(view: View, now: number): void {
    const gap = now - this.last;
    this.last = now;
    const next = new Map<number, Track>();
    for (const list of [view.teams, view.workers]) {
      for (const m of list) {
        const old = this.tracks.get(m.id);
        const at = old ? this.pose(old, now) : null;
        const d = at ? Math.sqrt((at.x - m.x) ** 2 + (at.y - m.y) ** 2) : 0;
        // Whoever comes into sight, or has been away for long, does not fly across the map.
        const jump = !at || (d > 300 && !('ride' in m && m.ride === 3));
        // Small steps say little about the direction.
        const turn = at !== null && !jump && d > 1.5;
        const first = turn && !old!.sure;
        // Whoever comes into sight walking came by the street behind them; whoever stands there waits along any of them.
        const trail = jump ? this.came(m.x, m.y, null, 'kinds' in m ? 1 : m.kind === 'crew' ? 2 : 0) : first ? this.came(at.x, at.y, [(at.x - m.x) / d, (at.y - m.y) / d], 0) : old!.trail;
        const face = turn ? [(m.x - at.x) / d, (m.y - at.y) / d] : jump ? facing(trail) : [old!.faceX, old!.faceY];
        next.set(m.id, {
          fromX: jump ? m.x : at.x, fromY: jump ? m.y : at.y, toX: m.x, toY: m.y,
          wasX: at && !first && !jump ? at.fx : face[0], wasY: at && !first && !jump ? at.fy : face[1], faceX: face[0], faceY: face[1],
          moved: turn ? now : (old?.moved ?? -1e6), trail, sure: !jump,
        });
      }
    }
    this.tracks = next;
    this.since = now;
    // Follow the real rhythm of the messages, evened out.
    if (gap > 40 && gap < 1000) this.span += (gap * 1.1 - this.span) * 0.15;
  }

  /** A trail that ends here, along the streets. */
  private came(x: number, y: number, back: [number, number] | null, choice: number): number[] {
    const way = wayAlong(this.city, x, y, TRAIL, back, choice);
    const out: number[] = [];
    for (let i = way.length - 2; i >= 0; i -= 2) out.push(way[i], way[i + 1]);
    return out;
  }

  private pose(t: Track, now: number): Pose {
    const k = Math.min(1, (now - this.since) / this.span);
    const fx = t.wasX + (t.faceX - t.wasX) * k;
    const fy = t.wasY + (t.faceY - t.wasY) * k;
    const long = Math.sqrt(fx * fx + fy * fy);
    return {
      x: t.fromX + (t.toX - t.fromX) * k, y: t.fromY + (t.toY - t.fromY) * k,
      fx: long > 0.05 ? fx / long : t.faceX, fy: long > 0.05 ? fy / long : t.faceY, moving: now - t.moved < 500, sure: t.sure,
    };
  }

  at(id: number, now: number): Pose | null {
    const t = this.tracks.get(id);
    return t ? this.pose(t, now) : null;
  }

  /** Once a picture: note where everybody is by now. */
  follow(now: number): void {
    for (const t of this.tracks.values()) {
      const { x, y } = this.pose(t, now);
      const n = t.trail.length;
      if (n > 0 && (t.trail[n - 2] - x) ** 2 + (t.trail[n - 1] - y) ** 2 < GAP * GAP) continue;
      t.trail.push(x, y);
      if (n > (TRAIL / GAP) * 3) t.trail.splice(0, n >> 2);
    }
  }

  /** The place `back` metres behind somebody on the way they came; straight on from there if it is not known. */
  behind(id: number, now: number, back: number): [x: number, y: number] {
    const t = this.tracks.get(id);
    if (!t) return [0, 0];
    const at = this.pose(t, now);
    let { x, y } = at;
    let [dx, dy] = [-at.fx, -at.fy];
    let left = back;
    for (let i = t.trail.length - 2; i >= 0 && left > 0; i -= 2) {
      const [px, py] = [t.trail[i], t.trail[i + 1]];
      const d = Math.sqrt((px - x) ** 2 + (py - y) ** 2);
      if (d < 0.01) continue;
      [dx, dy] = [(px - x) / d, (py - y) / d];
      if (d >= left) return [x + dx * left, y + dy * left];
      left -= d;
      [x, y] = [px, py];
    }
    return [x + dx * left, y + dy * left];
  }

  /** Where the marker of a site is. */
  site(id: number): [number, number] {
    const s = this.city.sites[id];
    return [s.x, s.y];
  }
}
