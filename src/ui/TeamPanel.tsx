import { useState } from 'react';
import { BALANCE } from '../data/balance.ts';
import { UNIT, unitsText } from '../lib/describe.ts';
import { onFoot } from '../sim/sim.ts';
import type { Command } from '../sim/types.ts';
import type { OwnTeam, TeamView } from '../sim/view.ts';
import Icon from './Icon.tsx';

interface Props {
  team: TeamView;
  own: OwnTeam;
  canSplit: boolean;
  others: number;
  /** There is a van it could call. */
  vans: boolean;
  send: (c: Command) => void;
  onJoin: () => void;
}

/** What the selected team can be told besides where to go. */
export default function TeamPanel({ team, own, canSplit, others, vans, send, onJoin }: Props) {
  const [splitting, setSplitting] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const quiet = own.stance === 'quiet';
  if (splitting) {
    const toggle = (i: number) => setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]));
    const ready = picked.length > 0 && picked.length < team.kinds.length;
    return (
      <section className="panel" aria-label="Split the team">
        <p className="panel-title">Who leaves this team?</p>
        <div className="members">
          {team.kinds.map((k, i) => (
            <button key={i} type="button" aria-pressed={picked.includes(i)} aria-label={UNIT[k].name} onClick={() => toggle(i)}>
              <Icon name={k} />
              <i style={{ width: `${team.health[i]}%` }} />
            </button>
          ))}
        </div>
        <div className="tools">
          <button
            type="button"
            className="tool wide"
            disabled={!ready}
            onClick={() => {
              send({ t: 'split', team: team.id, members: picked });
              setSplitting(false);
              setPicked([]);
            }}
          >
            Make a new team
          </button>
          <button type="button" className="tool" onClick={() => setSplitting(false)}>
            Cancel
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="panel" aria-label="Selected team">
      <p className="panel-title">
        {unitsText(team.kinds)}
        <small>
          {team.ride === 1 ? 'Waits for a van' : team.ride === 2 ? 'In a van' : team.ride === 3 ? 'On the metro' : own.orders.length > 1 ? `${own.orders.length} orders` : 'Tap where to go'}
          {team.led > 0 && `. Your ${team.led === 2 ? 'Head' : 'lieutenant'} is near: fights ${Math.round((BALANCE.lead[team.led === 2 ? 'head' : 'lieutenant'].fight - 1) * 100)}% harder`}
        </small>
      </p>
      <div className="tools many">
        {team.kinds.every((k) => onFoot(k)) && (
          <button type="button" className="tool" disabled={!vans || team.ride === 3} onClick={() => send({ t: team.ride === 0 ? 'lift' : 'walk', team: team.id })}>
            <Icon name={team.ride === 0 ? 'van' : 'rifles'} />
            {team.ride === 0 ? 'Van' : 'Walk'}
          </button>
        )}
        <button type="button" className="tool" onClick={() => send({ t: 'stance', team: team.id, stance: quiet ? 'engage' : 'quiet' })}>
          <Icon name={quiet ? 'quiet' : 'engage'} />
          {quiet ? 'Quiet' : 'Engage'}
        </button>
        <button type="button" className="tool" disabled={own.orders.length === 0} onClick={() => send({ t: 'stop', team: team.id })}>
          <Icon name="stop" />
          Stop
        </button>
        <button type="button" className="tool" disabled={team.kinds.length < 2 || !canSplit} onClick={() => setSplitting(true)}>
          <Icon name="split" />
          Split
        </button>
        <button type="button" className="tool" disabled={others === 0} onClick={onJoin}>
          <Icon name="merge" />
          Join
        </button>
      </div>
    </section>
  );
}
