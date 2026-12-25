import { BALANCE, TEAM_LIMIT, TEAM_SIZE } from '../data/balance.ts';
import { FACILITY, SITE, siteName, UNIT, unitsText, type Step } from '../lib/describe.ts';
import { faceOf } from '../render/overlay.ts';
import type { City } from '../sim/city.ts';
import { canPay, scaled } from '../sim/sim.ts';
import { NEUTRAL, type Command, type Facility, type Resource, type UnitKind } from '../sim/types.ts';
import type { View } from '../sim/view.ts';
import Badge from './Badge.tsx';
import Cost from './Cost.tsx';
import Icon from './Icon.tsx';

interface Props {
  view: View;
  city: City;
  site: number;
  step: Step;
  send: (c: Command) => void;
  onDepot: () => void;
  onClose: () => void;
}

const FACILITIES = Object.keys(BALANCE.convert) as Array<Exclude<Facility, 'hq'>>;

/** Why this unit cannot be made now, or null. */
function blocked(view: View, unit: UnitKind): string | null {
  if (unit === 'van') return view.vans[0] >= view.vans[1] ? 'Needs a depot' : null;
  if (unit === 'crew') return view.crews[0] >= view.crews[1] ? 'Four at most' : null;
  if (view.command[0] + BALANCE.units[unit].command > view.command[1]) return 'No command points';
  const mine = view.teams.filter((t) => t.owner === view.me);
  return mine.length >= TEAM_LIMIT && mine.every((t) => t.kinds.length >= TEAM_SIZE) ? 'Teams are full' : null;
}

export default function SiteSheet({ view, city, site, step, send, onDepot, onClose }: Props) {
  const s = view.sites[site];
  const { kind } = city.sites[site];
  const mine = s.owner === view.me;
  const about = s.facility ? FACILITY[s.facility] : SITE[kind];
  const converting = view.jobs.find((j) => j.kind === 'convert' && j.site === site);
  const route = view.routes.find((r) => r.from === site);
  const inside = view.teams.filter((t) => t.inside === site && t.owner !== view.me);
  const teams = view.teams.filter((t) => t.owner === view.me && t.inside !== site);
  const target = view.mission.sites.includes(site);
  const owner = s.owner === NEUTRAL ? 'Nobody’s' : mine ? 'Yours' : `Held by ${view.players[s.owner].name}`;

  return (
    <section className="sheet" aria-label={siteName(city, site)}>
      <header>
        <Badge owner={s.owner} icon={s.facility ?? kind} size={38} solid={s.owner !== NEUTRAL} />
        <div>
          <h2>{s.facility ? about.name : siteName(city, site)}</h2>
          <p>
            {owner}
            {!s.seen && !mine && s.owner !== NEUTRAL ? ', last you saw' : ''}. {about.about}
          </p>
        </div>
        <button type="button" className="close" aria-label="Close" onClick={onClose}>
          <Icon name="close" />
        </button>
      </header>

      {inside.length > 0 && (
        <p className="notice-line">
          Inside: {inside.map((t) => `${unitsText(t.kinds)} (${t.owner === NEUTRAL ? 'guards' : view.players[t.owner].name})`).join('; ')}
        </p>
      )}

      {step.supply && (target || step.supply.from === site) && (
        <button type="button" className="btn btn-primary" onClick={() => send({ t: 'route', ...step.supply! })}>
          Start the supply run
        </button>
      )}

      {mine && s.facility && (
        <div className="cards">
          {BALANCE.makes[s.facility].map((unit) => {
            const why = blocked(view, unit);
            const { cost } = BALANCE.units[unit];
            return (
              <button key={unit} type="button" className="card" disabled={why !== null || s.queue.length >= 5 || !canPay(view.goods, cost)} onClick={() => send({ t: 'make', site, unit })}>
                <Icon name={unit} size={26} />
                <b>{UNIT[unit].name}</b>
                <small>{UNIT[unit].about}</small>
                {why ? <em>{why}</em> : <Cost cost={cost} have={view.goods} />}
              </button>
            );
          })}
        </div>
      )}
      {mine && s.queue.length > 0 && (
        <div className="queue">
          {s.queue.map((q, i) => (
            <span key={i}>
              <Icon name={q.unit} size={18} />
              {i === 0 ? `${q.left} s` : ''}
            </span>
          ))}
          <button type="button" className="link" onClick={() => send({ t: 'unmake', site })}>
            Take back the last
          </button>
        </div>
      )}

      {mine && kind in view.goods && !s.facility && (
        <div className="row">
          <span>
            <Icon name="route" size={18} />
            {route ? `Goods go to ${view.sites[route.to].facility === 'hq' ? 'your headquarters' : siteName(city, route.to)}` : 'Nobody collects here yet'}
          </span>
          <button type="button" className="link" onClick={onDepot}>
            {route ? 'Change' : 'Choose a depot'}
          </button>
        </div>
      )}

      {converting && (
        <div className="row">
          <span>
            <Icon name="crew" size={18} />
            {FACILITY[converting.facility!].name}: {converting.crew < 0 ? 'waiting for a crew' : `${converting.left} s`}
          </span>
          <button type="button" className="link" onClick={() => send({ t: 'dropJob', job: converting.id })}>
            Cancel
          </button>
        </div>
      )}
      {mine && s.facility !== 'hq' && !converting && (
        <>
          <h3>{s.facility ? 'Turn it into something else' : 'Turn it into'}</h3>
          {kind in view.goods && !s.facility && <p className="hint">It will no longer give {(kind as Resource)}.</p>}
          <div className="cards">
            {FACILITIES.filter((f) => f !== s.facility).map((f) => {
              const cheap = BALANCE.convert[f].cheapIn.includes(kind);
              const cost = scaled(BALANCE.convert[f].cost, cheap ? 0.5 : 1);
              return (
                <button key={f} type="button" className={cheap ? 'card cheap' : 'card'} disabled={!canPay(view.goods, cost)} onClick={() => send({ t: 'convert', site, facility: f })}>
                  <Icon name={f} size={26} />
                  <b>{FACILITY[f].name}</b>
                  <small>{FACILITY[f].about}</small>
                  <Cost cost={cost} have={view.goods} />
                  {cheap && <em>Half price here</em>}
                </button>
              );
            })}
          </div>
        </>
      )}

      {teams.length > 0 && (
        <div className="send">
          <span>Send</span>
          {teams.map((t) => (
            <button key={t.id} type="button" aria-label={`Send ${UNIT[faceOf(t)].name}, ${t.kinds.length}`} onClick={() => send({ t: 'go', team: t.id, node: -1, site })}>
              <Icon name={faceOf(t)} size={22} />
              {t.kinds.length > 1 && <b>{t.kinds.length}</b>}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
