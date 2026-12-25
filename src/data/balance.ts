// Every number that decides who wins. The game, the bots and tools/balance read this one object;
// docs/balance-report.md says how these values were reached.
import type { Facility, Goods, LinkKind, MissionKind, PoolUnit, SiteKind, TeamUnit, UnitKind } from '../sim/types.ts';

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
    agent: { cost: goods(110, 40, 0, 0), hp: 60, dps: 4, speed: 10, command: 1, time: 20 },
    lieutenant: { cost: goods(120, 60, 0, 0), hp: 120, dps: 4, speed: 10, command: 0, time: 26 },
    head: { cost: goods(0, 0, 0, 0), hp: 320, dps: 8, speed: 8, command: 0, time: 0 },
    truck: { cost: goods(50, 0, 40, 60), hp: 160, dps: 0, speed: 17, command: 1, time: 20 },
    crew: { cost: goods(40, 30, 0, 10), hp: 80, dps: 0, speed: 15, command: 0, time: 14 },
    van: { cost: goods(30, 0, 15, 25), hp: 90, dps: 0, speed: 22, command: 0, time: 10 },
  } satisfies Record<UnitKind, UnitStats> as Record<UnitKind, UnitStats>,

  /** Damage multipliers, attacker first; 1 where nothing is said. */
  versus: {
    rifles: { breachers: 1.9, armour: 0.7 },
    breachers: { armour: 2.4, truck: 2.4, van: 2.4, crew: 1 },
    armour: { rifles: 1.4, breachers: 1, agent: 1.4, lieutenant: 1.4, head: 1.2 },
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
    vans: 3,
    rifles: 3,
  },

  economy: {
    vanLoad: 25,
    /** Cash is light. */
    vanMoney: 40,
    loadSeconds: 5,
    unloadSeconds: 3,
    siteStock: 500,
    refill: goods(1.2, 0.7, 0.7, 0.7),
    /** What a headquarters brings in a second by itself, so that nobody is ever stuck. */
    hqIncome: goods(0.3, 0.2, 0.1, 0.1),
    vansPerDepot: 4,
    /** Vans that serve one supply run of a mission at a time. */
    haulVans: 5,
    crews: 4,
    /** Share of a shipment a tap takes, and of a destroyed van's load its attacker takes. */
    tapShare: 0.4,
    lootShare: 0.6,
  },

  command: { base: 6, perLieutenant: 4, max: 24 },

  /** What it does for teams to have a leader nearby: how far it reaches, and how much harder they fight and faster they take buildings. */
  lead: {
    head: { range: 260, fight: 1.3, take: 1.6 },
    lieutenant: { range: 160, fight: 1.15, take: 1.25 },
    /** How much faster things are made and converted in the building the Head is in. */
    make: 1.6,
  },

  sight: { near: 60, far: 170, site: 120, /** How far a telecom site hears, walls or not. */ comms: 450 },

  /** Learning a rival's mission by getting close to their Head: seconds for each of three levels, and how far and how fast each way of listening works. */
  intel: { level: 25, agent: { range: 110, speed: 1 }, wire: { range: 450, speed: 0.25 } },

  take: { neutral: 10, rival: 20, tap: 30, /** How much faster breachers get into a rival's building. */ breach: 2 },

  convert: {
    depot: { cost: goods(60, 0, 0, 40), time: 22, cheapIn: ['station', 'comms'] },
    barracks: { cost: goods(100, 0, 0, 50), time: 26, cheapIn: ['police'] },
    garage: { cost: goods(80, 0, 0, 120), time: 30, cheapIn: ['fuel'] },
    safehouse: { cost: goods(120, 40, 0, 0), time: 24, cheapIn: ['hotel'] },
    workshop: { cost: goods(80, 0, 0, 60), time: 24, cheapIn: ['metal'] },
  } as Record<Exclude<Facility, 'hq'>, { cost: Goods; time: number; cheapIn: SiteKind[] }>,

  makes: {
    hq: ['rifles', 'crew', 'van'],
    depot: ['van'],
    barracks: ['rifles', 'breachers'],
    garage: ['truck', 'armour', 'van'],
    safehouse: ['agent', 'lieutenant'],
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

  missions: {
    /** Scales the work of each mission until all take the same time; fitted by simulation. */
    effort: { extraction: 2.6, heist: 1.59, data: 2.64, haul: 1.03, relocation: 1.65, lifeline: 0.69 } as Record<MissionKind, number>,
    /** Seconds in each hiding place, and at the object with the truck. */
    search: 45,
    /** At the station with the contact, until the train leaves. */
    board: 45,
    load: 20,
    /** Seconds an agent needs in each archive, and the data to go out. */
    infiltrate: 75,
    transmit: 210,
    /** Speed of a truck with the object, and of people with the person they escort. */
    carrying: 0.75,
    escorting: 0.55,
    haulGoods: 1100,
    relocationLoads: 8,
    /** Seconds the Head must stay in the new headquarters. */
    settle: 60,
    lifelineLoads: 20,
    guards: { extraction: 4, heist: 3, data: 3 } as Partial<Record<MissionKind, number>>,
  },

  /** Seconds. */
  clock: { curfew: 21 * 60, end: 30 * 60, /** How much faster mission work goes from curfew on. */ rush: 2 },
};

export type Balance = typeof BALANCE;

export const TEAM_LIMIT = 6;
export const TEAM_SIZE = 6;
export const TRUCK_SEATS = 3;
export const TEAM_UNITS: TeamUnit[] = ['rifles', 'breachers', 'armour', 'agent', 'lieutenant', 'head', 'truck'];
export const POOL_UNITS: PoolUnit[] = ['crew', 'van'];
