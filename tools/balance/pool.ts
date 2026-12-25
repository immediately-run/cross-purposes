// Plays many matches on all cores and hands back what matters of each.
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { Balance } from '../../src/data/balance.ts';
import type { MissionKind } from '../../src/sim/types.ts';
import { play, type Seat } from './play.ts';

export interface Game {
  seed: number;
  seats: Seat[];
  missions?: MissionKind[];
}

export interface Result {
  game: Game;
  winners: number[];
  how: string;
  minutes: number;
  missions: MissionKind[];
  /** Minutes at which each player reached the first and the last stage; -1 if never. */
  stages: Array<[number, number]>;
  progress: number[];
  out: boolean[];
  delivered: number[];
  /** Largest lead in progress anybody had at ten minutes, and whose it was. */
  lead: [number, number];
}

function run(game: Game, bal: Balance): Result {
  const stages = game.seats.map((): [number, number] => [-1, -1]);
  const o = play(game.seed, game.seats, {
    missions: game.missions, bal,
    watch: (sim) => {
      if (sim.world.tick % 10 !== 0) return;
      sim.world.players.forEach((p, i) => {
        for (let k = 0; k < 2; k++) if (p.mission.stage > k && stages[i][k] < 0) stages[i][k] = sim.world.tick / 600;
      });
    },
  });
  const sorted = o.early.map((p, i): [number, number] => [p, i]).sort((a, b) => b[0] - a[0]);
  return {
    game, winners: o.winners, how: o.how, minutes: o.minutes, missions: o.missions, stages, progress: o.ended,
    out: o.sim.world.players.map((p) => p.out >= 0), delivered: o.sim.world.players.map((p) => p.delivered),
    lead: sorted.length > 1 ? [sorted[0][0] - sorted[1][0], sorted[0][1]] : [0, -1],
  };
}

export async function playAll(games: Game[], bal: Balance): Promise<Result[]> {
  const cores = Math.min(os.availableParallelism(), games.length);
  const results: Result[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: cores }, () => new Promise<void>((done, fail) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { bal } });
    const more = () => {
      if (next < games.length) worker.postMessage([next, games[next++]]);
      else void worker.terminate().then(() => done());
    };
    worker.on('message', ([i, result]: [number, Result]) => {
      results[i] = result;
      more();
    });
    worker.on('error', fail);
    more();
  })));
  return results;
}

if (!isMainThread && workerData?.bal) {
  parentPort!.on('message', ([i, game]: [number, Game]) => parentPort!.postMessage([i, run(game, workerData.bal as Balance)]));
}
