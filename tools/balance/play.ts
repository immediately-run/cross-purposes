// One match between bots, without graphics.
import fs from 'node:fs';
import { createBot, decide, type Ban, type Bot, type Style, type Taste } from '../../src/bots/bot.ts';
import { BALANCE, type Balance } from '../../src/data/balance.ts';
import { PLACES, type PlaceId } from '../../src/data/places.ts';
import { createCity, type City } from '../../src/sim/city.ts';
import { command } from '../../src/sim/commands.ts';
import { deal } from '../../src/sim/dealer.ts';
import { createSim, type Sim } from '../../src/sim/sim.ts';
import { stepLead, stepSight } from '../../src/sim/sight.ts';
import { countLoad, step } from '../../src/sim/step.ts';
import type { GameEvent, World } from '../../src/sim/types.ts';
import { viewFor } from '../../src/sim/view.ts';

const cities = new Map<PlaceId, City>();
export function cityOf(id: PlaceId): City {
  let city = cities.get(id);
  if (!city) cities.set(id, (city = createCity(JSON.parse(fs.readFileSync(new URL(`../../src/data/${id}.json`, import.meta.url), 'utf8')), PLACES[id].words)));
  return city;
}

/** Where the matches of this run are played: `PLACE=batorove-kosihy node tools/balance/report.ts`. */
export const here = (): City => cityOf((process.env.PLACE ?? 'budapest') as PlaceId);

export interface Seat {
  style: Style;
  pace?: number;
  ban?: Ban;
  taste?: Partial<Taste>;
}

/** The same small random sequence everywhere, so a match can be played again. */
export function dice(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Options {
  bal?: Balance;
  /** Called after every step, with what has happened in it. */
  watch?: (sim: Sim, events: GameEvent[]) => void;
  /** Go on from here instead of dealing. */
  from?: { world: World; bots: Bot[] };
  /** Hands over the bots, so that a match can be frozen with them. */
  expose?: (bots: Bot[]) => void;
}

export function play(seed: number, seats: Seat[], { bal = BALANCE, watch, from, expose }: Options = {}): { sim: Sim; bots: Bot[] } {
  const sim = from ? createSim(here(), bal, structuredClone(from.world)) : deal(here(), bal, seed, seats.map((s) => s.style));
  if (from) {
    countLoad(sim);
    stepLead(sim);
    stepSight(sim);
  }
  const roll = dice(seed * 7919 + 13);
  const bots: Bot[] = from ? structuredClone(from.bots) : seats.map((s) => createBot(s.style, s.pace ?? 15, s.ban, false, s.taste));
  expose?.(bots);
  while (!sim.world.over) {
    step(sim);
    bots.forEach((bot, p) => {
      if (sim.world.tick < bot.next) return;
      const c = decide(bot, viewFor(sim, p), sim.city, roll, bal);
      if (c) command(sim, p, c);
    });
    if (watch) watch(sim, sim.events);
    sim.events.length = 0;
  }
  return { sim, bots };
}
