// The table everybody sits at: the match itself, the bots in the empty seats, and the caretakers
// that play on for people who are away. Whoever hosts owns it; a copy of it can move to another phone.
import type { FreeSeat } from './protocol.ts';
import { createBot, decide, STYLES, type Ban, type Bot, type Style, type Taste } from '../bots/bot.ts';
import { BALANCE } from '../data/balance.ts';
import type { City } from '../sim/city.ts';
import { command } from '../sim/commands.ts';
import { deal } from '../sim/dealer.ts';
import { createSim, RATE, STEP, type Sim } from '../sim/sim.ts';
import { stepLead, stepSight } from '../sim/sight.ts';
import { countLoad, step } from '../sim/step.ts';
import type { Command, GameEvent, World } from '../sim/types.ts';
import { viewFor, type View } from '../sim/view.ts';

export type Level = 'easy' | 'normal' | 'hard';
/** Orders a minute, and what a bot of this level does not think of. */
const LEVELS: Record<Level, { pace: number; ban: Ban; own: Partial<Taste> }> = {
  easy: { pace: 3, ban: { blind: true, links: true, forward: true }, own: { fleet: 6 } },
  normal: { pace: 13, ban: {}, own: {} },
  hard: { pace: 30, ban: {}, own: {} },
};

export interface Chair {
  /** The person sitting there, or null for a bot. */
  person: string | null;
  name: string;
  bot: Bot | null;
  /** Tick since when the person has been away, or -1. */
  away: number;
}

export interface Checkpoint {
  world: World;
  chairs: Chair[];
  roll: number;
}

export const BOT_NAMES = ['Vesper Group', 'Halcyon', 'The Tern Office', 'Marrow & Finch', 'Saltline', 'North Quay'];
/** Someone who is away this long gets a caretaker. */
const CARE_AFTER = 20;

export class Table {
  readonly sim: Sim;
  readonly chairs: Chair[];
  private seed: number;
  private spare = 0;

  private constructor(sim: Sim, chairs: Chair[], seed: number) {
    this.sim = sim;
    this.chairs = chairs;
    this.seed = seed;
  }

  static open(city: City, people: Array<{ id: string; name: string }>, seats: number, level: Level, seed: number, guided = false): Table {
    const roll = roller(seed);
    const names = [...BOT_NAMES];
    const styles: Style[] = [...STYLES];
    const { pace, ban, own } = LEVELS[level];
    const chairs: Chair[] = people.map(({ id, name }) => ({ person: id, name, bot: null, away: -1 }));
    while (chairs.length < Math.max(2, seats)) {
      const [name] = names.splice(Math.floor(roll() * names.length), 1);
      const [style] = styles.splice(Math.floor(roll() * styles.length), 1);
      chairs.push({ person: null, name, away: -1, bot: createBot(guided ? 'turtle' : style, guided ? 1.5 : pace, ban, false, own) });
    }
    const sim = deal(city, BALANCE, seed, chairs.map((c) => c.name));
    // The first match is for learning, so there is less to deliver.
    if (guided) for (const c of sim.world.contracts) c.need = Math.round(c.need / 80) * 40;
    return new Table(sim, chairs, Math.floor(roll() * 2 ** 31));
  }

  static restore(city: City, { world, chairs, roll }: Checkpoint): Table {
    const sim = createSim(city, BALANCE, world);
    countLoad(sim);
    stepLead(sim);
    stepSight(sim);
    return new Table(sim, chairs, roll);
  }

  checkpoint(): Checkpoint {
    return { world: this.sim.world, chairs: this.chairs, roll: this.seed };
  }

  /** Let this much time pass. */
  advance(seconds: number): void {
    this.spare = Math.min(1, this.spare + seconds);
    while (this.spare > STEP - 1e-6) {
      this.spare -= STEP;
      this.tick();
    }
  }

  private tick(): void {
    const { sim } = this;
    if (sim.world.over) return;
    step(sim);
    this.chairs.forEach((chair, seat) => {
      if (chair.person && chair.away >= 0 && !chair.bot && sim.world.tick - chair.away > CARE_AFTER * RATE) {
        chair.bot = createBot('turtle', 10, {}, true);
        chair.bot.next = sim.world.tick;
      }
      if (!chair.bot || sim.world.tick < chair.bot.next) return;
      const c = decide(chair.bot, viewFor(sim, seat), sim.city, this.roll);
      if (c) command(sim, seat, c);
    });
  }

  private roll = (): number => {
    const r = roller(this.seed);
    this.seed = (this.seed + 0x6d2b79f5) | 0;
    return r();
  };

  seatOf(person: string): number {
    return this.chairs.findIndex((c) => c.person === person);
  }

  /** Seats whose players are away. */
  free(): FreeSeat[] {
    return this.sim.world.over ? [] : this.chairs.flatMap(({ person, name, away }, seat) => (person && away >= 0 ? [{ seat, name }] : []));
  }

  /** Give a free seat to somebody else, or to the same person with a new page. Returns who had it. */
  claim(seat: unknown, person: string): string | null {
    if (this.seatOf(person) >= 0 || !this.free().some((f) => f.seat === seat)) return null;
    const chair = this.chairs[seat as number];
    const before = chair.person;
    chair.person = person;
    this.setAway(person, false);
    return before;
  }

  setAway(person: string, away: boolean): void {
    const chair = this.chairs.find((c) => c.person === person);
    if (!chair) return;
    if (away) {
      if (chair.away < 0) chair.away = this.sim.world.tick;
      return;
    }
    chair.away = -1;
    chair.bot = null;
  }

  command(seat: number, c: Command): void {
    if (seat >= 0) command(this.sim, seat, c);
  }

  view(seat: number): View {
    return viewFor(this.sim, seat);
  }

  /** What has happened since the last call. */
  takeEvents(): GameEvent[] {
    return this.sim.events.splice(0);
  }
}

function roller(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
