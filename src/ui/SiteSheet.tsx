import { useState } from 'react';
import { say } from '../data/places.ts';
import { BALANCE } from '../data/balance.ts';
import { blocked, FACILITIES, isCheap, priceAt } from '../lib/build.ts';
import { FACILITY, SITE, siteName, UNIT, unitsText, type Step } from '../lib/describe.ts';
import { faceOf } from '../render/overlay.ts';
import type { City } from '../sim/city.ts';
import { canPay } from '../sim/sim.ts';
import { NEUTRAL, type Command, type Resource } from '../sim/types.ts';
import type { View } from '../sim/view.ts';
import Action from './Action.tsx';
import Selection from './Selection.tsx';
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

export default function SiteSheet({ view, city, site, step, send, onDepot, onClose }: Props) {
  const [detail, setDetail] = useState<'make' | 'convert' | 'send' | null>(null);
  const s = view.sites[site];
  const { kind } = city.sites[site];
  const mine = s.owner === view.me;
  const about = s.facility ? FACILITY[s.facility] : SITE[kind];
  const converting = view.jobs.find((j) => j.kind === 'convert' && j.site === site);
  const route = view.routes.find((r) => r.from === site);
  const inside = view.teams.filter((t) => t.inside === site && t.owner !== view.me);
  const teams = view.teams.filter((t) => t.owner === view.me && t.inside !== site);
  const target = view.mission.sites.includes(site);
  const owner = s.owner === NEUTRAL ? 'Neutral' : mine ? 'Yours' : `Held by ${view.players[s.owner].name}`;
  const resource = kind in view.goods && !s.facility;
  const supply = step.supply && (target || step.supply.from === site) ? step.supply : null;

  return (
    <section className="sheet site" aria-label={siteName(city, site)}>
      <Selection owner={s.owner} kind={s.facility ?? (kind === 'station' ? city.words.icon : kind)} title={s.facility ? about.name : siteName(city, site)}
        onClose={onClose} status={<>
          <b>{owner}{!s.seen && !mine ? ' · Last known' : ''}</b> {say(city.words, about.about)}
          {resource && s.seen && ` Stock: ${Math.round(s.stock * 100)}%.`}
          {s.taking > 0 && ` Capture: ${Math.round(s.taking * 100)}%.`}
        </>}>
        {mine && s.facility && <Action icon="build" label="Produce" active={detail === 'make'} onClick={() => setDetail(detail === 'make' ? null : 'make')} />}
        {mine && !converting && s.facility !== 'hq' && <Action icon="workshop" label="Convert" active={detail === 'convert'} onClick={() => setDetail(detail === 'convert' ? null : 'convert')} />}
        {mine && resource && <Action icon="route" label="Route" onClick={onDepot} />}
        {supply && <Action icon="haul" label="Supply" onClick={() => send({ t: 'route', ...supply })} />}
        <Action icon="rifles" label="Send team" disabled={!teams.length} active={detail === 'send'} onClick={() => setDetail(detail === 'send' ? null : 'send')} />
      </Selection>

      {inside.length > 0 && (
        <p className="notice-line">
          Inside: {inside.map((t) => `${unitsText(t.kinds)} (${t.owner === NEUTRAL ? 'guards' : view.players[t.owner].name})`).join('; ')}
        </p>
      )}

      {detail === 'make' && mine && s.facility && (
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
              {q.left <= 0 ? 'waits for a free team' : i === 0 ? `${q.left} s` : ''}
            </span>
          ))}
          <button type="button" className="link" onClick={() => send({ t: 'unmake', site })}>
            Take back the last
          </button>
        </div>
      )}

      {mine && resource && (
        <div className="row">
          <span>
            <Icon name="route" size={18} />
            {route ? `Goods go to ${view.sites[route.to].facility === 'hq' ? 'your headquarters' : siteName(city, route.to)}` : 'Nobody collects here yet'}
          </span>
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
      {detail === 'convert' && mine && s.facility !== 'hq' && !converting && (
        <>
          <h3>{s.facility ? 'Turn it into something else' : 'Turn it into'}</h3>
          {kind in view.goods && !s.facility && <p className="hint">It will no longer give {(kind as Resource)}.</p>}
          <div className="cards">
            {FACILITIES.filter((f) => f !== s.facility).map((f) => {
              const cheap = isCheap(city, site, f);
              const cost = priceAt(city, site, f);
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

      {detail === 'send' && teams.length > 0 && (
        <div className="rides">
          {teams.map((t) => (
            <button key={t.id} type="button" className="tool" aria-label={`Send ${unitsText(t.kinds)}`} onClick={() => send({ t: 'go', team: t.id, node: -1, site })}>
              <Icon name={faceOf(t)} size={22} />
              {unitsText(t.kinds)}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
