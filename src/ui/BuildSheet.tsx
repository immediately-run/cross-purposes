import { BALANCE } from '../data/balance.ts';
import { FACILITY, LINK, siteName } from '../lib/describe.ts';
import type { City } from '../sim/city.ts';
import type { Command, LinkKind } from '../sim/types.ts';
import type { View } from '../sim/view.ts';
import Icon from './Icon.tsx';

interface Props {
  view: View;
  city: City;
  send: (c: Command) => void;
  onKind: (kind: LinkKind) => void;
  onClose: () => void;
}

export default function BuildSheet({ view, city, send, onKind, onClose }: Props) {
  return (
    <section className="sheet" aria-label="Build">
      <header>
        <div>
          <h2>Build.</h2>
          <p>
            {view.crews[0]} of {view.crews[1]} crews. Metal: {view.goods.metal}.
          </p>
        </div>
        <button type="button" className="close" aria-label="Close" onClick={onClose}>
          <Icon name="close" />
        </button>
      </header>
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
      <div className="cards wide">
        {(Object.keys(LINK) as LinkKind[]).map((kind) => (
          <button key={kind} type="button" className="card" onClick={() => onKind(kind)}>
            <Icon name={kind} size={26} />
            <b>{LINK[kind].name}</b>
            <small>{LINK[kind].about}</small>
            <em>
              {BALANCE.links[kind].metal} metal{kind === 'block' ? '' : ' per 100 m'}
            </em>
          </button>
        ))}
      </div>
    </section>
  );
}
