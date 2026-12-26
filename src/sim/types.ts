// The match as plain data: everything in `World` survives JSON, because a copy of it is what lets
// another phone take over hosting.

export type Resource = 'money' | 'food' | 'fuel' | 'metal';
export type Goods = Record<Resource, number>;
export type SiteKind = Resource | 'comms' | 'police' | 'museum' | 'gov' | 'hotel' | 'station';
export type Facility = 'hq' | 'depot' | 'barracks' | 'garage' | 'safehouse' | 'workshop';
/** Units that move in teams, then the two that work from a pool. */
export type TeamUnit = 'rifles' | 'breachers' | 'armour' | 'agent' | 'lieutenant' | 'head' | 'truck';
export type PoolUnit = 'crew' | 'van';
export type UnitKind = TeamUnit | PoolUnit;
export type LinkKind = 'express' | 'tunnel' | 'track' | 'pontoon' | 'block';
export type Stance = 'quiet' | 'engage';
export type MissionKind = 'extraction' | 'heist' | 'data' | 'haul' | 'relocation' | 'lifeline';

/** Owner of nothing and nobody: neutral sites and their guards. */
export const NEUTRAL = -1;

export interface Mover {
  id: number;
  owner: number;
  x: number;
  y: number;
  /** The junction it stands on, or the one it left last. */
  node: number;
  /** The street or link it is on, or -1 when standing on `node`. */
  edge: number;
  /** Metres along that edge, counted from `node`. */
  along: number;
  /** Edges still to take after this one. */
  path: number[];
}

export interface Member {
  kind: TeamUnit;
  hp: number;
}

export type Order =
  | { t: 'go'; node: number; site: number }
  | { t: 'chase'; team: number }
  /** Go to another team of ours and become part of it. */
  | { t: 'join'; team: number; pickup?: boolean }
  /** Wreck a bridge (`bridge` is its number) or a built link (its edge). */
  | { t: 'cut'; bridge: number; edge: number; node: number };

/** What a team carries besides itself: the target of a mission. */
export interface Cargo {
  kind: 'person' | 'object';
  /** Whose mission it belongs to. */
  mission: number;
}

export interface Team extends Mover {
  members: Member[];
  stance: Stance;
  orders: Order[];
  /** The site it is inside of, or -1. */
  inside: number;
  /** Seconds spent on what it is doing where it stands: taking, searching, tapping, cutting. */
  work: number;
  cargo: Cargo | null;
  /** Tick of the last shot fired or taken. */
  fought: number;
  /** Who inspires it: 0 nobody, 1 a lieutenant nearby, 2 the Head. */
  led: 0 | 1 | 2;
  /** The van it rides in or waits for, or -1. */
  van: number;
  /** It sits in that van. */
  aboard: boolean;
}

export interface Worker extends Mover {
  kind: PoolUnit;
  hp: number;
  state: 'idle' | 'out' | 'busy' | 'back';
  /** Route of a van or job of a crew, or -1. */
  task: number;
  timer: number;
  load: number;
  res: Resource;
  /** Where a player has sent it, to stay there; -1 while it finds its own work. */
  post: number;
  /** For a van: the only building it collects from, or -1 for any. */
  only: number;
  /** For a van: the team it fetches or carries, or -1. */
  lift: number;
}

export interface Production {
  unit: UnitKind;
  left: number;
}

export interface Site {
  owner: number;
  facility: Facility | null;
  /** What is left to collect. */
  stock: number;
  queue: Production[];
  /** The rival quietly taking a share, or -1. */
  tap: number;
  /** Who is taking it over and for how many seconds so far. */
  taker: number;
  taking: number;
}

export interface Link {
  kind: LinkKind;
  owner: number;
  a: number;
  b: number;
  length: number;
  /** For a track, the inner points of the street it follows. */
  points: number[];
  hp: number;
  /** Streets this link changes instead of adding one: an express road or a road block. */
  covers: number[];
  /** Players who know about it. */
  known: number[];
}

export interface Job {
  id: number;
  owner: number;
  kind: 'convert' | 'link' | 'repair';
  node: number;
  site: number;
  facility: Facility | null;
  link: Link | null;
  bridge: number;
  left: number;
  total: number;
  crew: number;
}

export interface Route {
  id: number;
  owner: number;
  from: number;
  to: number;
  /** `gather` brings goods in; `haul` takes them from the pool to a mission site. */
  kind: 'gather' | 'haul';
  res: Resource;
}

export interface Mission {
  kind: MissionKind;
  stage: 0 | 1 | 2;
  /** 0 to 1, for ranking when time runs out. */
  progress: number;
  /** Sites that matter, by role; the meaning depends on the kind. */
  sites: number[];
  /** Where the hidden person is among `sites`; never sent to a player until found. */
  secret: number;
  /** Sites already searched or infiltrated. */
  done: number[];
  /** Amounts: goods, loads or seconds, by kind. */
  need: number;
  have: number;
  res: Resource;
  /** Where the person or object is lying, if dropped; -1 while carried or not yet taken. */
  dropped: number;
}

export interface Player {
  name: string;
  /** Alive, or out since a given tick. */
  out: number;
  goods: Goods;
  mission: Mission;
  /** Site owners and facilities as last seen, by site. */
  seen: Array<[number, Facility | null]>;
  /** Seconds this player has listened in on each other one. */
  heard: number[];
  /** Goods brought in over the whole match; settles ties. */
  delivered: number;
}

export type GameEvent = { to: number } & (
  | { t: 'taken'; site: number; by: number }
  | { t: 'lost'; site: number; by: number }
  | { t: 'attack'; x: number; y: number }
  | { t: 'killed'; unit: UnitKind; owner: number; x: number; y: number }
  | { t: 'made'; unit: UnitKind; site: number }
  | { t: 'converted'; site: number }
  | { t: 'built'; kind: LinkKind; node: number }
  | { t: 'cut'; bridge: number; node: number }
  | { t: 'short'; site: number }
  | { t: 'tapped'; site: number }
  | { t: 'loot'; res: Resource; amount: number }
  | { t: 'stage'; stage: number }
  | { t: 'searched'; site: number; found: boolean }
  | { t: 'dropped'; x: number; y: number }
  | { t: 'alarm'; player: number; site: number }
  | { t: 'out'; player: number; by: number }
  | { t: 'curfew' }
  /** We know more about a rival; somebody knows more about us. */
  | { t: 'intel'; player: number; level: number }
  | { t: 'overheard'; level: number }
  | { t: 'ping'; player: number; x: number; y: number }
  | { t: 'refused'; why: Refusal }
  | { t: 'over' }
);

export type Refusal = 'cost' | 'command' | 'teams' | 'depots' | 'crew' | 'path' | 'place' | 'length' | 'busy' | 'vans' | 'pickup';

export interface World {
  seed: number;
  rng: number;
  tick: number;
  over: boolean;
  winners: number[];
  how: 'mission' | 'last' | 'time' | null;
  nextId: number;
  players: Player[];
  sites: Site[];
  teams: Team[];
  workers: Worker[];
  links: Link[];
  jobs: Job[];
  routes: Route[];
  /** Strength left of each named bridge; 0 is cut. */
  bridges: number[];
  /** Goes up whenever a way opens or closes, so that paths are worked out again. */
  network: number;
}

export type Command =
  | { t: 'go'; team: number; node: number; site: number; queue?: boolean }
  | { t: 'chase'; team: number; target: number; queue?: boolean }
  | { t: 'cut'; team: number; bridge: number; edge: number; queue?: boolean }
  | { t: 'stop'; team: number }
  | { t: 'stance'; team: number; stance: Stance }
  | { t: 'merge'; team: number; into: number }
  /** Drive to a team on foot and take it aboard, keeping the truck's orders. */
  | { t: 'pickup'; team: number; passenger: number }
  | { t: 'split'; team: number; members: number[] }
  /** Call a van for a team, the nearest or a certain one, or get out of it and walk. */
  | { t: 'lift'; team: number; van?: number }
  | { t: 'walk'; team: number }
  /** Send a van or crew somewhere; a van sent to goods of ours collects only those. */
  | { t: 'drive'; worker: number; node: number; site: number }
  /** Let it find its own work again. */
  | { t: 'auto'; worker: number }
  | { t: 'make'; site: number; unit: UnitKind }
  | { t: 'unmake'; site: number }
  | { t: 'convert'; site: number; facility: Facility }
  | { t: 'link'; kind: LinkKind; a: number; b: number }
  | { t: 'repair'; bridge: number }
  | { t: 'dropJob'; job: number }
  | { t: 'route'; from: number; to: number }
  | { t: 'dropRoute'; route: number }
  | { t: 'ping'; x: number; y: number };
