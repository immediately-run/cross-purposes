// One match between bots, without graphics.
import fs from 'node:fs';
import { createBot, decide, type Ban, type Bot, type Style } from '../../src/bots/bot.ts';
import { BALANCE, type Balance } from '../../src/data/balance.ts';
import { PLACES, type PlaceId } from '../../src/data/places.ts';
import { createCity, type City } from '../../src/sim/city.ts';
import { command } from '../../src/sim/commands.ts';
import { deal } from '../../src/sim/dealer.ts';
import type { Sim } from '../../src/sim/sim.ts';
import { step } from '../../src/sim/step.ts';
import type { MissionKind } from '../../src/sim/types.ts';
import { viewFor } from '../../src/sim/view.ts';

const cities = new Map<PlaceId, City>();
export function cityOf(id: PlaceId): City {
  let city = cities.get(id);
  if (!city) cities.set(id, (city = createCity(JSON.parse(fs.readFileSync(new URL(`../../src/data/${id}.json`, import.meta.url), 'utf8')), PLACES[id].words)));
  return city;
}

/** Where the matches of this run are played: `PLACE=batorove-kosihy node tools/balance/stages.ts`. */
export const here = (): City => cityOf((process.env.PLACE ?? 'budapest') as PlaceId);

export interface Seat {
  style: Style;
  pace?: number;
  ban?: Ban;
}

export interface Outcome {
  sim: Sim;
  winners: number[];
  how: string;
  minutes: number;
  missions: MissionKind[];
  /** Mission progress of each player at ten minutes. */
  early: number[];
  ended: number[];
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

export function play(seed: number, seats: Seat[], options: { missions?: MissionKind[]; bal?: Balance; watch?: (sim: Sim) => void } = {}): Outcome {
  const bal = options.bal ?? BALANCE;
  const sim = deal(here(), bal, seed, seats.map((s) => s.style), options.missions);
  const roll = dice(seed * 7919 + 13);
  const bots: Bot[] = seats.map((s) => createBot(s.style, s.pace ?? 15, s.ban));
  let early: number[] = [];
  while (!sim.world.over) {
    step(sim);
    sim.events.length = 0;
    bots.forEach((bot, p) => {
      if (sim.world.tick < bot.next || sim.world.players[p].out >= 0) return;
      const c = decide(bot, viewFor(sim, p), sim.city, roll, bal);
      if (c) command(sim, p, c);
    });
    if (sim.world.tick === 6000) early = sim.world.players.map((p) => p.mission.progress);
    options.watch?.(sim);
  }
  return {
    sim, winners: sim.world.winners, how: sim.world.how!, minutes: sim.world.tick / 600,
    missions: sim.world.players.map((p) => p.mission.kind), early, ended: sim.world.players.map((p) => p.mission.progress),
  };
}
