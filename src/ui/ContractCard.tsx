import { clock, GOODS, pointsText, siteName } from '../lib/describe.ts';
import { colorOf } from '../render/palette.ts';
import type { City } from '../sim/city.ts';
import type { Command, Contract } from '../sim/types.ts';
import type { View } from '../sim/view.ts';
import Icon from './Icon.tsx';
import Race from './Race.tsx';

interface Props {
  view: View;
  city: City;
  contract: Contract;
  send: (c: Command) => void;
  /** Leave out to hide the way to the map. */
  onShow?: (site: number) => void;
}

/** What a contract needs, who has brought how much, and the switch for our own vans. */
export default function ContractCard({ view, city, contract: c, send, onShow }: Props) {
  const done = c.closed >= 0;
  const open = !done && view.tick >= c.opens;
  const runs = view.routes.some((r) => r.kind === 'haul' && r.to === c.site);
  const name = GOODS[c.res].toLowerCase();
  const winner = c.winner === view.me ? 'You got it' : c.winner >= 0 ? `${view.players[c.winner].name} got it` : 'Nobody got it';
  return (
    <article className={done ? 'contract done' : 'contract'}>
      <header>
        <Icon name={c.res} size={26} />
        <div>
          <b>{c.need} {name}</b>
          {onShow && <small>{siteName(city, c.site)}</small>}
        </div>
        <em style={done && c.winner >= 0 ? { background: colorOf(c.winner) } : undefined}>{pointsText(c.worth)}</em>
      </header>
      {(open || done) && <Race contract={c} me={view.me} />}
      <p className="hint">
        {done ? `${winner} at ${clock(c.closed)}.` : open
          ? `You brought ${c.have[view.me]}, and have ${view.goods[c.res]} ${name} in your stores.`
          : `Opens in ${clock(c.opens - view.tick)}. Collect ${name} until then.`}
      </p>
      {(!done || onShow) && (
        <div className="tools">
          {!done && (
            <button type="button" className={runs ? 'tool wide' : 'tool wide strong'} disabled={!open} aria-pressed={runs} onClick={() => send({ t: 'supply', site: c.site, on: !runs })}>
              <Icon name={runs ? 'stop' : 'haul'} size={20} />
              {runs ? 'Stop supplying' : 'Supply'}
            </button>
          )}
          {onShow && (
            <button type="button" className="tool" onClick={() => onShow(c.site)}>
              <Icon name="target" size={18} />
              Show
            </button>
          )}
        </div>
      )}
    </article>
  );
}
