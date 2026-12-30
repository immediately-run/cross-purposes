import { BALANCE } from '../data/balance.ts';
import type { City } from '../sim/city.ts';
import type { Command } from '../sim/types.ts';
import type { View } from '../sim/view.ts';
import Badge from './Badge.tsx';
import ContractCard from './ContractCard.tsx';
import Icon from './Icon.tsx';

interface Props {
  view: View;
  city: City;
  /** Shown before the match begins, with the rules in a nutshell. */
  first: boolean;
  send: (c: Command) => void;
  onShow: (site: number) => void;
  onClose: () => void;
  /** Switches the advice on or off. */
  advised: boolean;
  onAdvice: () => void;
}

/** The score, and every contract that has been posted. */
export default function ContractsSheet({ view, city, first, send, onShow, onClose, advised, onAdvice }: Props) {
  const { goal, rounds } = BALANCE.contracts;
  const total = rounds.reduce((n, r) => n + r.count, 0);
  const list = [...view.contracts].sort((a, b) => Number(a.closed >= 0) - Number(b.closed >= 0) || a.opens - b.opens);
  return (
    <section className="sheet" aria-label="Contracts">
      <header>
        <Icon name="haul" size={34} />
        <div>
          <h2>{first ? `Supply the ${city.words.place}.` : `First to ${goal} points.`}</h2>
          <p>
            {first
              ? `Public buildings need goods, and everybody may bring them. Whoever delivers all of it first gets the points. ${goal} points win.`
              : `${view.contracts.length} of ${total} contracts posted. Later ones bring more.`}
          </p>
        </div>
        {!first && (
          <button type="button" className="close" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </button>
        )}
      </header>
      {first ? (
        <>
          <ol className="steps">
            {['Take banks, markets, fuel stations and metalworks: your vans collect there', 'Tap a contract and start to supply it', 'Guard your vans, and stop those of others'].map((text, i) => (
              <li key={text}><b>{i + 1}</b>{text}</li>
            ))}
          </ol>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Begin
          </button>
        </>
      ) : (
        <>
          <ul className="score">
            {view.players.map((p, i) => (
              <li key={i}>
                <Badge owner={i} size={22} solid />
                <span>{i === view.me ? 'You' : p.name}</span>
                <b>{p.points}</b>
              </li>
            ))}
          </ul>
          {list.map((c) => <ContractCard key={c.site} view={view} city={city} contract={c} send={send} onShow={onShow} />)}
          <button type="button" className="tool wide" onClick={onAdvice}>
            <Icon name="help" size={18} />
            {advised ? 'Hide the advice' : 'Show me how, step by step'}
          </button>
        </>
      )}
    </section>
  );
}
