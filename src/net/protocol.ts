import type { PlaceId } from '../data/places.ts';
import type { Command, GameEvent, TeamUnit } from '../sim/types.ts';
import type { SiteView, TeamView, View, WorkerView } from '../sim/view.ts';
import type { Level } from './table.ts';

/** Bump when a message changes shape: phones on different versions say so instead of misreading. */
export const VERSION = 4;

export interface LobbyPlayer {
  id: string;
  name: string;
  host: boolean;
  online: boolean;
}

/** A seat in a running match whose player is away. */
export interface FreeSeat {
  seat: number;
  name: string;
}

export interface Settings {
  /** Players at the table, bots included. */
  seats: number;
  level: Level;
  place: PlaceId;
}

export type TeamRow = [id: number, owner: number, x: number, y: number, inside: number, flags: number, kinds: string, ...health: number[]];
export type WorkerRow = [id: number, owner: number, x: number, y: number, flags: number];

/** Where everything is. Sent often, over the channel that may lose some. */
export interface Moves {
  t: 'm';
  k: number;
  T: TeamRow[];
  W: WorkerRow[];
}

type Slow = Omit<View, 'teams' | 'workers' | 'sites' | 'tick'>;

/** What changed in the rest of the view. */
export interface Changes {
  t: 'v';
  k: number;
  /** The first of a match, with everything in it. */
  all: boolean;
  v: Partial<Slow>;
  s: Array<[site: number, state: SiteView]>;
}

export type HostMessage =
  | { t: 'lobby'; players: LobbyPlayer[]; settings: Settings; playing: boolean; free: FreeSeat[]; epoch: number }
  | { t: 'events'; events: GameEvent[] }
  /** For the phone that would take over: a copy of the match. */
  | { t: 'copy'; data: string }
  | { t: 'refuse'; reason: 'full' | 'version' }
  | { t: 'pong' }
  | { t: 'bye' }
  | Moves
  | Changes;

export type GuestMessage =
  | { t: 'hello'; version: number; name: string }
  | { t: 'c'; c: Command }
  /** Back with a new page: this seat was mine. */
  | { t: 'seat'; seat: number }
  /** Missed something: send the whole view again. */
  | { t: 'all' }
  | { t: 'ping' }
  | { t: 'bye' };

export const MAX_NAME = 14;
export const cleanName = (name: unknown): string =>
  // eslint-disable-next-line no-control-regex
  (typeof name === 'string' ? name : '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_NAME) || 'Player';

const LETTERS: Record<TeamUnit, string> = { rifles: 'r', breachers: 'b', armour: 'v', agent: 'a', lieutenant: 'l', head: 'h', truck: 't' };
const UNITS = Object.fromEntries(Object.entries(LETTERS).map(([unit, letter]) => [letter, unit])) as Record<string, TeamUnit>;

export const packMoves = (view: View): Moves => ({
  t: 'm',
  k: view.tick,
  T: view.teams.map((t) => [
    t.id, t.owner, t.x, t.y, t.inside, (t.fighting ? 1 : 0) | (t.led << 1) | (t.cargo << 3) | (t.ride << 5), t.kinds.map((k) => LETTERS[k]).join(''), ...t.health,
  ]),
  W: view.workers.map((w) => [w.id, w.owner, w.x, w.y, (w.kind === 'van' ? 1 : 0) | (w.load > 0 ? 2 : 0)]),
});

export const unpackTeam = ([id, owner, x, y, inside, flags, kinds, ...health]: TeamRow): TeamView => ({
  id, owner, x, y, inside, health, kinds: [...kinds].map((k) => UNITS[k]),
  fighting: (flags & 1) > 0, led: ((flags >> 1) & 3) as 0 | 1 | 2, cargo: ((flags >> 3) & 3) as 0 | 1 | 2, ride: ((flags >> 5) & 3) as 0 | 1 | 2 | 3,
});

export const unpackWorker = ([id, owner, x, y, flags]: WorkerRow): WorkerView => ({
  id, owner, x, y, kind: flags & 1 ? 'van' : 'crew', load: flags & 2 ? 1 : 0,
});

/** Remembers what a guest has been told, to send only the difference. */
export class Differ {
  private known = new Map<string, string>();
  private fresh = true;

  reset(): void {
    this.known.clear();
    this.fresh = true;
  }

  changes(view: View): Changes | null {
    const out: Changes = { t: 'v', k: view.tick, all: this.fresh, v: {}, s: [] };
    let any = this.fresh;
    const changed = (key: string, value: unknown): boolean => {
      const text = JSON.stringify(value);
      if (this.known.get(key) === text) return false;
      this.known.set(key, text);
      any = true;
      return true;
    };
    for (const key of Object.keys(view) as Array<keyof View>) {
      if (key === 'teams' || key === 'workers' || key === 'sites' || key === 'tick') continue;
      if (changed(key, view[key])) (out.v as Record<string, unknown>)[key] = view[key];
    }
    view.sites.forEach((s, i) => {
      if (changed(`s${i}`, s)) out.s.push([i, s]);
    });
    this.fresh = false;
    return any ? out : null;
  }
}

/** A new view with the changes in it; null when they build on something that never arrived. */
export function applyChanges(view: View | null, c: Changes): View | null {
  if (!view && !c.all) return null;
  const base: View = c.all || !view ? ({ teams: view?.teams ?? [], workers: view?.workers ?? [], sites: [] } as unknown as View) : view;
  const sites = [...base.sites];
  for (const [i, s] of c.s) sites[i] = s;
  return { ...base, ...c.v, sites, tick: Math.max(base.tick ?? 0, c.k) };
}

export const applyMoves = (view: View, m: Moves): View => ({
  ...view, tick: m.k, teams: m.T.map(unpackTeam), workers: m.W.map(unpackWorker),
});
