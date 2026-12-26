// A unit on foot is a band of people. The rules know only where the team is; here each of them finds a
// place around it, walks there on their own feet, and thins out as the unit is hurt. Only for looks.
import { truckSpace } from '../lib/teams.ts';
import type { UnitKind } from '../sim/types.ts';
import type { TeamView } from '../sim/view.ts';
import type { Motion } from './motion.ts';
import type { PersonModel } from './models.ts';
import { Traffic } from './traffic.ts';

export interface Walker {
  model: PersonModel;
  x: number;
  y: number;
  fx: number;
  fy: number;
  /** How far into the step, in radians, and how much of a step it is: 0 stands, 1 walks. */
  step: number;
  gait: number;
  /** 0 to 1: gun at the shoulder, and down on one knee. */
  aim: number;
  kneel: number;
  /** A number of their own in [0, 1), so that no two are quite alike. */
  own: number;
}

interface Band {
  walkers: Walker[];
  size: number;
  /** The building on whose roof it stands, or -1. */
  roof: number;
  /** How much of the column has come out of the door since, in metres. */
  out: number;
  sure: boolean;
  x: number;
  y: number;
}

/** Who a unit consists of; the first are the last to fall. The list is repeated as often as it takes. */
const WHO: Partial<Record<UnitKind, PersonModel[]>> = {
  rifles: ['rifleman', 'scout', 'rifleman'],
  breachers: ['shield', 'breacher', 'breacher'],
  agent: ['agent'],
  lieutenant: ['officer', 'bearer', 'rifleman'],
  head: ['head', 'guard'],
};
/** People in one unit when it is alone; those of small bands do not get fewer in a crowd. */
const MANY: Partial<Record<UnitKind, number>> = { rifles: 12, breachers: 9, agent: 2, lieutenant: 3, head: 5 };
/** With more units in a team each shows fewer people, or a team would fill a whole street. */
const SHARE = [1, 1, 0.8, 0.62, 0.5, 0.44, 0.4];

/** Length of two steps in body heights. The legs in the shader reach just as far, so that feet do not slide. */
export const STRIDE = 0.87;
/** Between one row and the next, and between people side by side, in body heights. */
const ROW = 0.62;
const ABREAST = 0.36;

/** Everybody who should be there now. */
export function roster(t: Pick<TeamView, 'kinds' | 'health' | 'cargo'> & Partial<Pick<TeamView, 'inside' | 'fighting'>>): PersonModel[] {
  const units = t.kinds.filter((k) => MANY[k]).length;
  if (t.inside === -1 && !t.fighting && t.kinds.includes('truck') && truckSpace(t).seats >= units) return [];
  const out: PersonModel[] = [];
  t.kinds.forEach((kind, i) => {
    const full = MANY[kind];
    if (!full) return;
    const many = Math.max(1, Math.ceil(full * (full > 5 ? SHARE[Math.min(units, 6)] : 1) * (t.health[i] / 100)));
    const who = WHO[kind]!;
    for (let n = 0; n < many; n++) out.push(kind === 'head' ? who[Math.min(n, 1)] : who[n % who.length]);
  });
  if (t.cargo === 1) out.push('person');
  // Shields go first, and whoever must not be hit in the middle.
  const rank = (m: PersonModel) => (m === 'shield' ? 0 : m === 'head' || m === 'person' || m === 'officer' || m === 'bearer' ? 2 : 1);
  const [front, rest, kept] = [0, 1, 2].map((r) => out.filter((m) => rank(m) === r));
  const half = Math.floor(rest.length / 2);
  return [...front, ...rest.slice(0, half), ...kept, ...rest.slice(half)];
}

/** People side by side in a column of so many: few enough to stay in the street. */
const width = (count: number): number => (count > 16 ? 3 : 2);
/** How long the column of so many people is, in body heights. */
export const columnOf = (count: number): number => Math.ceil(count / width(count)) * ROW;

export class Bands {
  private bands = new Map<number, Band>();
  private last = 0;
  /** When teams were last given their places. */
  placed = 0;
  /** How far each team hangs back behind another on the same way, evened out over time. */
  readonly queue = new Map<number, number>();
  readonly traffic = new Traffic();
  /** Where each van and crew was drawn last: on the screen, at its wheels. */
  readonly drawn = new Map<number, [sx: number, sy: number]>();
  /** The order in which teams came to stand where they are: whoever was there first stays. */
  readonly stood = new Map<number, number>();
  /** Points along the columns of teams in the street, and where they are going. */
  readonly columns: Array<[x: number, y: number, fx: number, fy: number]> = [];

  /** Let a picture's worth of time pass. */
  tick(now: number): number {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    return dt;
  }

  /** Forget those who are gone or out of sight. */
  keep(ids: Set<number>): void {
    for (const id of this.bands.keys()) if (!ids.has(id)) this.bands.delete(id);
    for (const own of [this.queue, this.stood]) for (const id of own.keys()) if (!ids.has(id)) own.delete(id);
  }

  /** People do not stand in each other. */
  private spread(walkers: Walker[], size: number, dt: number): void {
    const room = size * 0.27;
    const all = [...this.bands.values()].filter((b) => b.roof < 0 && b.walkers !== walkers && b.walkers.length > 0 && Math.hypot(b.x - walkers[0].x, b.y - walkers[0].y) < size * 12);
    const push = Math.min(1, dt * 8);
    walkers.forEach((w, i) => {
      const from = (o: Walker, share: number) => {
        const [dx, dy] = [w.x - o.x, w.y - o.y];
        if (Math.abs(dx) > room || Math.abs(dy) > room) return;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d >= room) return;
        const by = (room - d) * share * push;
        const [ux, uy] = d > 0.01 ? [dx / d, dy / d] : [Math.cos(w.own * 40), Math.sin(w.own * 40)];
        w.x += ux * by;
        w.y += uy * by;
      };
      for (let n = 0; n < walkers.length; n++) if (n !== i) from(walkers[n], 0.5);
      for (const b of all) for (const o of b.walkers) from(o, 0.5);
    });
  }

  /** How much of a team can be seen outside, in metres from its front: they come out of a building one after the other. */
  shown(id: number, roof: number): number {
    const band = this.bands.get(id);
    return !band || band.roof === roof ? (band?.out ?? Infinity) : roof < 0 ? 0 : Infinity;
  }

  /**
   * The people of a team that stands at x, y, `size` metres tall each, `behind` metres after its vehicles,
   * which are `queued` metres behind the place of the team. `roof` is the building it stands on, or -1.
   * `sure` says that the direction is known; until then they stand anyhow, and then line up at once.
   * `foe` is the place of whoever they fight. Outside they keep to the street they came by.
   */
  step(t: TeamView, roof: number, x: number, y: number, face: [number, number], sure: boolean, foe: [number, number] | null, size: number, queued: number, behind: number, motion: Motion, now: number, dt: number): Walker[] {
    const who = roster(t);
    let band = this.bands.get(t.id);
    const went = band ? Math.sqrt((band.x - x) ** 2 + (band.y - y) ** 2) : 0;
    const fresh = !band || band.roof !== roof || band.sure !== sure || went > size * 6;
    if (!band || fresh) this.bands.set(t.id, (band = { walkers: [], size, roof, out: this.shown(t.id, roof), sure, x, y }));
    else band.out += Math.max(went, size * 1.2 * dt);
    // When the map is zoomed people change size, and the distances between them with it.
    if (band.size !== size) {
      const by = size / band.size;
      for (const w of band.walkers) [w.x, w.y] = [x + (w.x - x) * by, y + (w.y - y) * by];
    }
    Object.assign(band, { size, x, y });

    const outside = roof < 0;
    const abreast = outside ? width(who.length) : Math.min(who.length, width(who.length) + 1);
    const rows = Math.ceil(who.length / abreast);
    const place = (i: number, own: number): [number, number] => {
      const [r, c] = [Math.floor(i / abreast), i % abreast];
      const inRow = r === rows - 1 ? who.length - r * abreast : abreast;
      const loose = outside ? 0.16 : 0.14;
      const side = ((c - (inRow - 1) / 2) * ABREAST + (own - 0.5) * loose) * size;
      const after = (r + (((own * 7) % 1) - 0.5) * loose * 2) * ROW * size;
      if (outside) {
        // In column, along the way the first of them went.
        const [ax, ay] = motion.behind(t.id, now, queued + behind + after);
        const [bx, by] = motion.behind(t.id, now, queued + behind + after + size * 0.5);
        const d = Math.hypot(ax - bx, ay - by) || 1;
        return [ax - ((ay - by) / d) * side, ay + ((ax - bx) / d) * side];
      }
      const back = after - ((rows - 1) / 2) * ROW * size + (behind > 0 ? behind + ((rows - 1) / 2) * ROW * size : 0);
      return [x - face[0] * back - face[1] * side, y - face[1] * back + face[0] * side];
    };

    const spare = band.walkers;
    const pace = size * 1.5;
    band.walkers = who.map((model, i) => {
      const at = spare.findIndex((w) => w.model === model);
      const own = at >= 0 ? spare[at].own : (((t.id * 131 + i * 977) % 997) / 997);
      let [tx, ty] = place(i, own);
      if (outside) [tx, ty] = this.traffic.dodge(tx, ty, size, t.id, own, true);
      const w: Walker = at >= 0 ? spare.splice(at, 1)[0] : { model, x: tx, y: ty, fx: face[0], fy: face[1], step: own * 6.28, gait: 0, aim: 0, kneel: 0, own };
      // Still indoors.
      if (behind + Math.floor(i / abreast) * ROW * size > band.out) [w.x, w.y] = [tx, ty];
      const [dx, dy] = [tx - w.x, ty - w.y];
      const d = Math.sqrt(dx * dx + dy * dy);
      // Nobody shuffles about for a hand's breadth; whoever has fallen far behind catches up at once.
      const go = d > size * 5 ? d : d > size * (w.gait > 0.3 ? 0.03 : 0.12) ? Math.min(d, Math.max(d * 4, size * 0.3) * dt, Math.max(pace, d) * dt) : 0;
      if (go > 0) {
        w.x += (dx / d) * go;
        w.y += (dy / d) * go;
        if (go < size) w.step = (w.step + (go / (size * STRIDE)) * Math.PI * 2) % (Math.PI * 2);
      }
      // Nobody is run over: whoever is still in the way jumps aside.
      if (outside) {
        const [sx, sy] = this.traffic.dodge(w.x, w.y, size, t.id, own, false);
        const far = Math.hypot(sx - w.x, sy - w.y);
        const hop = Math.min(far, size * 3.5 * dt);
        if (far > 0) [w.x, w.y] = [w.x + ((sx - w.x) / far) * hop, w.y + ((sy - w.y) / far) * hop];
      }
      const walks = go > 0 && dt > 0 && go / dt > size * 0.1;
      const ease = 1 - Math.exp(-dt * 9);
      w.gait += (Number(walks) - w.gait) * ease;
      const fights = foe !== null && !walks;
      w.aim += (Number(fights && model !== 'agent' && model !== 'head') - w.aim) * ease;
      w.kneel += (Number(fights && (own * 5) % 1 < 0.45 && model !== 'shield' && model !== 'bearer') - w.kneel) * ease;
      // Whoever waits looks around, everybody their own way.
      const turn = (own - 0.5) * (outside ? 1.8 : 4.4);
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      let [gx, gy] = [face[0] * c - face[1] * s, face[0] * s + face[1] * c];
      if (walks) [gx, gy] = [dx / d, dy / d];
      else if (foe) {
        const far = Math.hypot(foe[0] - w.x, foe[1] - w.y) || 1;
        [gx, gy] = [(foe[0] - w.x) / far, (foe[1] - w.y) / far];
      }
      const bend = 1 - Math.exp(-dt * (walks ? 10 : 5));
      let [nx, ny] = [w.fx + (gx - w.fx) * bend, w.fy + (gy - w.fy) * bend];
      let long = Math.sqrt(nx * nx + ny * ny);
      if (long < 0.05) [nx, ny, long] = [-w.fy, w.fx, 1];
      [w.fx, w.fy] = [nx / long, ny / long];
      return w;
    });
    if (outside) this.spread(band.walkers, size, dt);
    const { out } = band;
    return band.walkers.filter((_, i) => behind + Math.floor(i / abreast) * ROW * size <= out);
  }
}
