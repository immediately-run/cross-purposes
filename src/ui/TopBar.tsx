import { BALANCE } from '../data/balance.ts';
import { GOODS, clock, thePlace } from '../lib/describe.ts';
import type { City } from '../sim/city.ts';
import { RESOURCES } from '../sim/sim.ts';
import type { View } from '../sim/view.ts';
import Badge from './Badge.tsx';
import Icon from './Icon.tsx';
import Race from './Race.tsx';

interface Props {
  view: View;
  city: City;
  /** The site that is open, or -1. */
  site: number;
  onContracts: () => void;
  onContract: (site: number) => void;
  onMenu: () => void;
}

/** What we have, the score, and every contract that can still be won. */
export default function TopBar({ view, city, site, onContracts, onContract, onMenu }: Props) {
  const running = view.contracts.filter((c) => c.closed < 0);
  return (
    <header className="top">
      <div className="goods">
        <button type="button" className="menu-button" aria-label="Menu" onClick={onMenu}>
          <svg viewBox="0 0 24 24" className="icon" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        {RESOURCES.map((r) => (
          <span key={r} className={r} title={GOODS[r]}>
            <Icon name={r} size={16} />
            <b aria-label={GOODS[r]}>{view.goods[r]}</b>
          </span>
        ))}
        <span title="Command points used">
          <Icon name="command" size={16} />
          <b aria-label="Command points">
            {view.command[0]}/{view.command[1]}
          </b>
        </span>
        <time>{clock(view.tick)}</time>
      </div>
      {!view.over && (
        <div className="contracts">
          <button type="button" className="points" onClick={onContracts} aria-label={`Score, first to ${BALANCE.contracts.goal}: ${view.players.map((p, i) => `${i === view.me ? 'you' : p.name} ${p.points}`).join(', ')}`}>
            <span>
              {view.players.map((p, i) => (
                <span key={i}><Badge owner={i} size={13} solid />{p.points}</span>
              ))}
            </span>
            <small>to {BALANCE.contracts.goal}</small>
          </button>
          <div className="chips">
            {running.map((c) => {
              const wait = c.opens - view.tick;
              const runs = view.routes.some((r) => r.kind === 'haul' && r.to === c.site);
              return (
                <button
                  key={c.site} type="button" className={`${c.res}${runs ? ' runs' : ''}`} aria-pressed={site === c.site} onClick={() => onContract(c.site)}
                  aria-label={`Contract for ${c.need} ${c.res}, ${c.worth} points, ${thePlace(city, c.site)}${runs ? ', you supply it' : ''}`}
                >
                  <span><Icon name={c.res} size={17} /><b>{c.worth}</b>★</span>
                  {wait > 0 ? <small>{clock(wait)}</small> : <Race contract={c} me={view.me} short />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
}
