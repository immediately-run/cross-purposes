// Every number that decides who wins. The game, the bots and tools/balance read this one object;
// docs/balance-report.md says how these values were reached.
import type { Facility, Goods, LinkKind, PoolUnit, SiteKind, TeamUnit, UnitKind } from '../sim/types.ts';

export interface UnitStats {
  cost: Goods;
  hp: number;
  /** Damage a second. */
  dps: number;
  /** Metres a second. */
  speed: number;
  command: number;
  /** Seconds to make. */
  time: number;
}

const goods = (money: number, food: number, fuel: number, metal: number): Goods => ({ money, food, fuel, metal });

export const BALANCE = {
  units: {
    rifles: { cost: goods(50, 50, 0, 0), hp: 100, dps: 10, speed: 9, command: 1, time: 14 },
    breachers: { cost: goods(40, 25, 0, 20), hp: 90, dps: 12, speed: 9, command: 1, time: 16 },
    armour: { cost: goods(70, 0, 65, 75), hp: 260, dps: 18, speed: 22, command: 2, time: 32 },
    head: { cost: goods(0, 0, 0, 0), hp: 320, dps: 8, speed: 8, command: 0, time: 0 },
    truck: { cost: goods(60, 0, 30, 40), hp: 200, dps: 0, speed: 15, command: 0, time: 20 },
    crew: { cost: goods(40, 30, 0, 10), hp: 80, dps: 0, speed: 15, command: 0, time: 14 },
    van: { cost: goods(40, 0, 10, 10), hp: 140, dps: 0, speed: 22, command: 0, time: 10 },
  } satisfies Record<UnitKind, UnitStats> as Record<UnitKind, UnitStats>,

  /** Damage multipliers, attacker first; 1 where nothing is said. */
  versus: {
    rifles: { breachers: 1.9, armour: 0.7 },
    breachers: { armour: 2.4, truck: 2.4, van: 2.4, crew: 1 },
    armour: { rifles: 1.4, breachers: 1, head: 1.2 },
  } as Partial<Record<UnitKind, Partial<Record<UnitKind, number>>>>,

  combat: {
    range: 90,
    rangeInside: 130,
    /** Share of the damage that reaches people inside a building; breachers do not mind the walls. */
    cover: 0.5,
    /** Members of one team that can shoot along a street at the same time. */
    frontage: 4,
    healPerSecond: 3,
    healAfter: 10,
    /** Damage a second a squad of breachers does to a bridge or link. */
    wreck: 30,
  },

  start: {
    goods: goods(400, 200, 150, 250),
    crews: 2,
    vans: 5,
    rifles: 3,
  },

  economy: {
    load: { van: 40, truck: 120 },
    /** Cash is light: this many times as much of it fits. */
    cash: 1.5,
    loadSeconds: 5,
    unloadSeconds: 3,
    siteStock: 500,
    refill: goods(1.2, 0.7, 0.7, 0.7),
    /** What a headquarters brings in a second by itself, so that nobody is ever stuck. */
    hqIncome: goods(0.3, 0.2, 0.1, 0.1),
    vansPerDepot: 6,
    /** Share of the vans and trucks that may work for contracts at a time; the others keep the stores filled. */
    haulers: 0.5,
    crews: 4,
    /** Share of a destroyed van's load that its attacker takes. */
    lootShare: 0.6,
  },

  /** Squads one player can lead; an armoured car counts as two. */
  command: 12,

  /** What it does for teams to have their Head nearby: how far it reaches, how much harder they fight and faster they take buildings; and how much faster things are made and converted in the building it is in. */
  lead: { range: 260, fight: 1.3, take: 1.6, make: 1.6 },

  sight: { near: 60, far: 170, site: 120, /** How far a telecom site hears, walls or not. */ comms: 450 },


  take: { neutral: 10, rival: 20, /** How much faster breachers get into a rival's building. */ breach: 2 },

  convert: {
    depot: { cost: goods(60, 0, 0, 40), time: 18, cheapIn: ['hotel', 'station', 'comms'] },
    barracks: { cost: goods(100, 0, 0, 50), time: 26, cheapIn: ['police'] },
    garage: { cost: goods(80, 0, 0, 80), time: 26, cheapIn: ['fuel'] },
    workshop: { cost: goods(80, 0, 0, 60), time: 24, cheapIn: ['metal'] },
  } as Record<Exclude<Facility, 'hq'>, { cost: Goods; time: number; cheapIn: SiteKind[] }>,

  makes: {
    hq: ['rifles', 'crew', 'van'],
    depot: ['van', 'truck'],
    barracks: ['rifles', 'breachers'],
    garage: ['armour', 'van'],
    workshop: ['crew'],
  } as Record<Facility, UnitKind[]>,

  links: {
    express: { metal: 6, seconds: 2, hp: 1, max: 3000, speed: 2.6 },
    tunnel: { metal: 45, seconds: 9, hp: 200, max: 750, speed: 14 },
    track: { metal: 18, seconds: 7, hp: 150, max: 1800, speed: 40 },
    pontoon: { metal: 45, seconds: 8, hp: 260, max: 520, speed: 14 },
    /** Metal and seconds for the whole block, not per 100 metres. */
    block: { metal: 40, seconds: 14, hp: 220, max: 0, speed: 0 },
  } as Record<LinkKind, { metal: number; seconds: number; hp: number; max: number; speed: number }>,
  /** Work speed with at least one workshop. */
  workshopBonus: 1.5,

  bridge: { hp: 900, repairMetal: 120, repairSeconds: 45 },
  /** From any station to any other, on foot. */
  metroSeconds: 15,
  /** Metres of lane a vehicle needs before a street slows down. */
  laneMetres: 110,

  contracts: {
    /** When each round of contracts opens, how many there are, how many points each brings, how much each needs and for how many seconds it is open (0: until somebody has brought it all). */
    rounds: [
      { at: 60, count: 2, worth: 1, need: 160, lasts: 0 },
      { at: 210, count: 2, worth: 2, need: 200, lasts: 0 },
      { at: 360, count: 2, worth: 2, need: 240, lasts: 0 },
      { at: 540, count: 2, worth: 3, need: 320, lasts: 0 },
    ],
    /** Seconds between the news of a contract and the first goods it takes. */
    lead: 60,
    /** Points that win the match at once. */
    goal: 8,
    /** Share of what they brought that those who did not get a contract have back. */
    back: 1,
    /** Share of a contract at which everybody is warned. */
    warnAt: 0.7,
  },

  /** What a second of way more costs, in percent of matches won: on foot to the first goods of a kind, by van to the nearest eight buildings with goods, and to the contracts. The dealer evens it out. */
  deal: { money: 0.12, food: 0.32, metal: 0.19, drive: 1, contract: 0.65 },

  /** Seconds until a lost Head is replaced. */
  headBack: 90,

  /** Seconds. */
  clock: { end: 20 * 60 },
};

export type Balance = typeof BALANCE;

export const TEAM_LIMIT = 6;
export const TEAM_SIZE = 6;
export const TEAM_UNITS: TeamUnit[] = ['rifles', 'breachers', 'armour', 'head'];
export const POOL_UNITS: PoolUnit[] = ['crew', 'van', 'truck'];
