// The host tells us where things are a few times a second; this fills in the frames between.
import type { View } from '../sim/view.ts';

interface Track {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

export class Motion {
  private tracks = new Map<number, Track>();
  private since = 0;
  private span = 200;
  private last = 0;

  /** A new state of the match has come in. */
  update(view: View, now: number): void {
    const gap = now - this.last;
    this.last = now;
    const next = new Map<number, Track>();
    for (const list of [view.teams, view.workers]) {
      for (const m of list) {
        const old = this.tracks.get(m.id);
        const at = old ? this.where(old, now) : m;
        // Whoever comes into sight, or has been away for long, does not fly across the map.
        const jump = !old || (at.x - m.x) ** 2 + (at.y - m.y) ** 2 > 90000;
        next.set(m.id, { fromX: jump ? m.x : at.x, fromY: jump ? m.y : at.y, toX: m.x, toY: m.y });
      }
    }
    this.tracks = next;
    this.since = now;
    // Follow the real rhythm of the messages, evened out.
    if (gap > 40 && gap < 1000) this.span += (gap * 1.1 - this.span) * 0.15;
  }

  private where(t: Track, now: number): { x: number; y: number } {
    const k = Math.min(1, (now - this.since) / this.span);
    return { x: t.fromX + (t.toX - t.fromX) * k, y: t.fromY + (t.toY - t.fromY) * k };
  }

  at(id: number, now: number): { x: number; y: number } | null {
    const t = this.tracks.get(id);
    return t ? this.where(t, now) : null;
  }
}
