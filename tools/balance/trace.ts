// One match, minute by minute: node tools/balance/trace.ts [match] [players]
import { play } from './play.ts';
import { table } from './report.ts';
import { tweaked, type Tweak } from './pool.ts';

const [seed, players] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 2)];
const [{ seats }] = table(seed, players).slice(-1);
const tweak = process.env.TWEAK ? (JSON.parse(process.env.TWEAK) as Tweak) : undefined;
play(seed, seats, {
  bal: tweaked(tweak),
  watch: ({ world, city }) => {
    if (world.tick === 1) for (const c of world.contracts) console.log(`contract at ${c.site}: ${c.need} ${c.res} for ${c.worth} from ${c.opens / 600} min; metres from homes ${world.sites.flatMap((s, i) => (s.facility === 'hq' ? [Math.round(Math.hypot(city.sites[i].x - city.sites[c.site].x, city.sites[i].y - city.sites[c.site].y))] : [])).join(', ')}`);
    if (world.tick % 600 !== 0) return;
    console.log(`${world.tick / 600} min   ${world.contracts.filter((c) => world.tick >= c.opens && (c.winner < 0 || c.closed > world.tick - 600)).map((c) => `${c.res} ${c.have.join(':')}${c.winner >= 0 ? ` won by ${c.winner}` : ''}`).join(' | ')}`);
    world.players.forEach((p, i) => {
      const mine = world.workers.filter((w) => w.owner === i && w.kind !== 'crew');
      const routes = world.routes.filter((r) => r.owner === i);
      const sites = world.sites.filter((s) => s.owner === i);
      console.log(`  ${seats[i].style.padEnd(11)} ${Object.values(p.goods).map((g) => String(Math.floor(g)).padStart(4)).join(' ')}  collected ${String(p.delivered).padStart(4)}  vans ${mine.filter((w) => w.kind === 'van').length} trucks ${mine.filter((w) => w.kind === 'truck').length} (hauling ${mine.filter((w) => routes.some((r) => r.id === w.task && r.kind === 'haul')).length}, idle ${mine.filter((w) => w.state === 'idle').length})  sources ${routes.filter((r) => r.kind === 'gather').length}  ${sites.filter((s) => s.facility).map((s) => s.facility).join(' ')}  | ${world.teams.filter((t) => t.owner === i).map((t) => `${t.members.map((m) => m.kind[0]).join('')}${t.inside >= 0 ? (world.contracts.some((c) => c.site === t.inside) ? '*' : '=') : ''}`).join(' ')}`);
    });
  },
});
