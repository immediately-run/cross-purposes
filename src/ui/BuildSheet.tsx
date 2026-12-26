import { useState } from 'react';
import { BALANCE } from '../data/balance.ts';
import { blocked, FACILITIES, makerKind, makersOf, placesFor, priceAt, type Convertible } from '../lib/build.ts';
import { say } from '../data/places.ts';
import { FACILITY, LINK, SITE, siteName, UNIT } from '../lib/describe.ts';
import type { City } from '../sim/city.ts';
import { canPay } from '../sim/sim.ts';
import type { Command, LinkKind, UnitKind } from '../sim/types.ts';
import type { View } from '../sim/view.ts';
import Cost from './Cost.tsx';
import Icon from './Icon.tsx';

type Tab = 'units' | 'buildings' | 'roads';
const TABS: Array<[Tab, string]> = [['units', 'Units'], ['buildings', 'Buildings'], ['roads', 'Roads and bridges']];
const UNITS: UnitKind[] = ['van', 'crew', 'rifles', 'breachers', 'armour', 'truck', 'agent', 'lieutenant'];

interface Props {
  view: View;
  city: City;
  /** Where it was left the last time. */
  tab: string;
  onTab: (tab: Tab) => void;
  send: (c: Command) => void;
  onKind: (kind: LinkKind) => void;
  onFacility: (facility: Convertible) => void;
  onClose: () => void;
}

/** Everything that can be made, wherever it is made: the game finds the place or asks for it. */
export default function BuildSheet({ view, city, tab, onTab, send, onKind, onFacility, onClose }: Props) {
  const [made, setMade] = useState<UnitKind | null>(null);
  const waiting = view.sites.flatMap((s, site) => (s.owner === view.me && s.queue.length > 0 ? [{ site, queue: s.queue, name: s.facility ? FACILITY[s.facility].name : '' }] : []));
  return (
    <section className="sheet" aria-label="Build">
      <header>
        <div>
          <h2>Build.</h2>
        </div>
        <button type="button" className="close" aria-label="Close" onClick={onClose}>
          <Icon name="close" />
        </button>
      </header>
      <div className="tabs" role="tablist">
        {TABS.map(([id, name]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => onTab(id)}>
            {name}
          </button>
        ))}
      </div>

      {tab === 'units' && (
        <>
          {waiting.map(({ site, queue, name }) => (
            <div className="queue" key={site}>
              {name}
              {queue.map((q, i) => (
                <span key={i}>
                  <Icon name={q.unit} size={18} />
                  {q.left <= 0 ? 'waits for a free team' : i === 0 ? `${q.left} s` : ''}
                </span>
              ))}
              <button type="button" className="link" onClick={() => send({ t: 'unmake', site })}>
                Take back
              </button>
            </div>
          ))}
          <div className="cards">
            {UNITS.map((unit) => {
              const [site] = makersOf(view, unit);
              const maker = makerKind(unit);
              const { cost } = BALANCE.units[unit];
              // Without the building for it, the card leads to that building instead.
              if (site === undefined && maker !== 'hq') {
                const coming = view.jobs.some((j) => j.facility === maker);
                return (
                  <button key={unit} type="button" className="card needs" disabled={coming} onClick={() => onFacility(maker)}>
                    <Icon name={unit} size={26} />
                    <b>{UNIT[unit].name}</b>
                    <small>{UNIT[unit].about}</small>
                    <em>{coming ? `Your ${FACILITY[maker].name.toLowerCase()} is being built` : `First build ${maker === 'barracks' ? '' : 'a '}${FACILITY[maker].name.toLowerCase()} →`}</em>
                  </button>
                );
              }
              const why = blocked(view, unit);
              return (
                <button
                  key={unit}
                  type="button"
                  className="card"
                  disabled={why !== null || site === undefined || !canPay(view.goods, cost)}
                  onClick={() => {
                    send({ t: 'make', site, unit });
                    setMade(unit);
                  }}
                >
                  <Icon name={unit} size={26} />
                  <b>{UNIT[unit].name}</b>
                  <small>{UNIT[unit].about}</small>
                  {why ? <em>{why}</em> : <Cost cost={cost} have={view.goods} />}
                  {made === unit && !why && <em>Ordered. Tap again for another</em>}
                </button>
              );
            })}
          </div>
        </>
      )}

      {tab === 'buildings' && (
        <>
          <p className="hint">Choose what you need. Then you pick which of your buildings a crew turns into it.</p>
          <div className="cards">
            {FACILITIES.map((f) => {
              const [place] = placesFor(view, city, f);
              const have = view.sites.filter((s) => s.owner === view.me && s.facility === f).length;
              return (
                <button key={f} type="button" className="card" onClick={() => onFacility(f)}>
                  <Icon name={f} size={26} />
                  <b>
                    {FACILITY[f].name}
                    {have > 0 ? `, you have ${have}` : ''}
                  </b>
                  <small>{FACILITY[f].about}</small>
                  <Cost cost={place === undefined ? BALANCE.convert[f].cost : priceAt(city, place, f)} have={view.goods} />
                  <em>{place === undefined ? 'Take a building first' : `Half price: ${BALANCE.convert[f].cheapIn.map((k) => say(city.words, SITE[k].name.toLowerCase())).join(', ')}`}</em>
                </button>
              );
            })}
          </div>
        </>
      )}

      {tab === 'roads' && (
        <>
          {view.bridges.map((strength, i) =>
            strength < 1 && !view.jobs.some((j) => j.kind === 'repair' && j.bridge === i + 1) ? (
              <div className="row" key={city.file.bridges[i]}>
                <span>
                  <Icon name="repair" size={18} />
                  {city.file.bridges[i]} is {strength <= 0 ? 'cut' : 'damaged'}
                </span>
                <button type="button" className="link" disabled={view.goods.metal < BALANCE.bridge.repairMetal} onClick={() => send({ t: 'repair', bridge: i + 1 })}>
                  Repair for {BALANCE.bridge.repairMetal} metal
                </button>
              </div>
            ) : null,
          )}
          <div className="cards">
            {(Object.keys(LINK) as LinkKind[]).map((kind) => (
              <button key={kind} type="button" className="card" onClick={() => onKind(kind)}>
                <Icon name={kind} size={26} />
                <b>{LINK[kind].name}</b>
                <small>{say(city.words, LINK[kind].about)}</small>
                <em>
                  {BALANCE.links[kind].metal} metal{kind === 'block' ? '' : ' per 100 m'}
                </em>
              </button>
            ))}
          </div>
        </>
      )}

      {view.jobs.map((j) => (
        <div className="row" key={j.id}>
          <span>
            <Icon name="crew" size={18} />
            {j.kind === 'convert' ? `${FACILITY[j.facility!].name}, ${siteName(city, j.site)}` : j.kind === 'repair' ? `Repair ${city.file.bridges[j.bridge - 1]}` : LINK[j.link!].name}
            {j.crew < 0 ? ': waiting for a crew' : `: ${j.left} s`}
          </span>
          <button type="button" className="link" onClick={() => send({ t: 'dropJob', job: j.id })}>
            Cancel
          </button>
        </div>
      ))}
    </section>
  );
}
