// The host tells us where things are a few times a second; this fills in the frames between.
import type { City } from '../sim/city.ts';
import type { View } from '../sim/view.ts';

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
}

export interface Pose {
  x: number;
  y: number;
  fx: number;
  fy: number;
  moving: boolean;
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
        const turn = at && !jump && d > 1.5;
        next.set(m.id, {
          fromX: jump ? m.x : at.x, fromY: jump ? m.y : at.y, toX: m.x, toY: m.y,
          wasX: at?.fx ?? 0.6, wasY: at?.fy ?? 0.8, faceX: turn ? (m.x - at.x) / d : (old?.faceX ?? 0.6), faceY: turn ? (m.y - at.y) / d : (old?.faceY ?? 0.8),
          moved: turn ? now : (old?.moved ?? -1e6),
        });
      }
    }
    this.tracks = next;
    this.since = now;
    // Follow the real rhythm of the messages, evened out.
    if (gap > 40 && gap < 1000) this.span += (gap * 1.1 - this.span) * 0.15;
  }

  private pose(t: Track, now: number): Pose {
    const k = Math.min(1, (now - this.since) / this.span);
    const fx = t.wasX + (t.faceX - t.wasX) * k;
    const fy = t.wasY + (t.faceY - t.wasY) * k;
    const long = Math.sqrt(fx * fx + fy * fy);
    return {
      x: t.fromX + (t.toX - t.fromX) * k, y: t.fromY + (t.toY - t.fromY) * k,
      fx: long > 0.05 ? fx / long : t.faceX, fy: long > 0.05 ? fy / long : t.faceY, moving: now - t.moved < 500,
    };
  }

  at(id: number, now: number): Pose | null {
    const t = this.tracks.get(id);
    return t ? this.pose(t, now) : null;
  }

  /** Where the marker of a site is. */
  site(id: number): [number, number] {
    const s = this.city.sites[id];
    return [s.x, s.y];
  }
}
