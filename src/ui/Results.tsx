import { clock } from '../lib/describe.ts';
import type { View } from '../sim/view.ts';
import Badge from './Badge.tsx';

interface Props {
  view: View;
  isHost: boolean;
  onAgain: () => void;
  onLook: () => void;
  onLeave: () => void;
}

const HOW = { points: 'Contracts decided', time: 'Most points when time ran out' };

export default function Results({ view, isHost, onAgain, onLook, onLeave }: Props) {
  const won = view.winners.includes(view.me);
  const names = view.winners.map((w) => (w === view.me ? 'You' : view.players[w].name));
  const brought = view.players.map((_, i) => view.contracts.reduce((n, c) => n + c.have[i], 0));
  const got = (i: number) => view.contracts.filter((c) => c.winner === i).length;
  const order = view.players.map((_, i) => i).sort((a, b) => Number(view.winners.includes(b)) - Number(view.winners.includes(a)) || view.players[b].points - view.players[a].points || brought[b] - brought[a]);
  return (
    <section className="results" role="dialog" aria-label="Results">
      <h1>{won ? <span className="grad-text">You won.</span> : 'You lost.'}</h1>
      <p className="lede">
        {view.how ? HOW[view.how] : ''} after {clock(view.tick)}
        {won && names.length === 1 ? '.' : `: ${names.join(' and ') || 'nobody'}.`}
      </p>
      <ul>
        {order.map((i) => (
          <li key={i} className={i === view.me ? 'mine' : ''}>
            <Badge owner={i} icon="haul" size={36} solid />
            <b>{i === view.me ? 'You' : view.players[i].name}</b>
            <span>
              {got(i)} {got(i) === 1 ? 'contract' : 'contracts'}, {brought[i]} goods delivered
            </span>
            <em>{view.players[i].points}</em>
          </li>
        ))}
      </ul>
      {isHost ? (
        <button type="button" className="btn btn-primary" onClick={onAgain}>
          Play again
        </button>
      ) : (
        <p className="hint">The host can start another match.</p>
      )}
      <div className="row">
        <button type="button" className="link" onClick={onLook}>
          Look at the map
        </button>
        <button type="button" className="link" onClick={onLeave}>
          Leave
        </button>
      </div>
    </section>
  );
}
