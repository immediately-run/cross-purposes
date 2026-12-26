import { useState } from 'react';
import { BALANCE } from '../data/balance.ts';
import type { Words } from '../data/places.ts';
import { UNIT, unitsText } from '../lib/describe.ts';
import { healthOf, truckSpace } from '../lib/teams.ts';
import { faceOf } from '../render/overlay.ts';
import { onFoot } from '../sim/sim.ts';
import type { Command } from '../sim/types.ts';
import type { OwnTeam, TeamView } from '../sim/view.ts';
import Action from './Action.tsx';
import Icon from './Icon.tsx';
import Selection from './Selection.tsx';

interface Props {
  team: TeamView;
  own: OwnTeam;
  canSplit: boolean;
  others: number;
  words: Words;
  /** Names of the stations it rides between on its way. */
  metro?: string[];
  van?: string;
  onTransport: () => void;
  onMove: () => void;
  onClose: () => void;
  send: (c: Command) => void;
  onJoin: () => void;
}

/** What the selected team can be told besides where to go. */
export default function TeamPanel({ team, own, canSplit, others, words, metro, van, send, onJoin, onTransport, onMove, onClose }: Props) {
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

  const { seats, passengers, free } = truckSpace(team);
  const face = faceOf(team);
  const order = own.orders[0];
  const pickup = order?.t === 'join' && order.pickup;
  const riding = team.ride === 1 || team.ride === 2;
  const armed = team.kinds.some((kind) => BALANCE.units[kind].dps > 0);
  const status = team.ride === 3 ? `On the ${words.ride}${metro ? ` to ${metro[1]}` : ''}` :
    team.ride === 1 ? `Waiting for ${van ?? 'a van'}` :
    team.ride === 2 ? `Aboard ${van ?? 'a van'}` :
    pickup ? 'Picking up a team' :
    team.cargo === 2 ? 'Carrying the heist object' :
    seats ? (passengers.length > seats ? 'Too few seats · Walking' : `${passengers.length}/${seats} seats used`) :
    team.fighting ? 'In combat' :
    order?.t === 'join' ? 'Joining a team' :
    order?.t === 'chase' ? 'Pursuing a rival' :
    order?.t === 'cut' ? 'Cutting a crossing' :
    team.inside >= 0 ? 'In a building' : order ? 'Moving' : 'Ready';
  const hint = pickup ? 'Tap where to drive after pickup.' :
    seats && passengers.length && !canSplit ? 'Join two other teams to free a slot for unloading.' :
    riding ? (order ? 'Riders get out on arrival.' : 'Tap a destination. Riders get out on arrival.') :
    team.ride === 3 ? `Wait for the next ${words.stop} to board a vehicle.` :
    seats && passengers.length ? 'Unload to give the riders separate orders.' :
    seats ? 'Load a team or tap where to drive.' :
    metro ? `Takes the ${words.ride} from ${metro[0]} to ${metro[1]}.` :
    face === 'head' ? 'Keep your Head safe. Lose it and you’re out.' :
    face === 'breachers' ? 'Tap a bridge or link to cut it.' :
    quiet ? 'Quiet teams only shoot back.' :
    'Tap a destination or hold to queue a stop.';
  return (
    <section className="panel" aria-label="Selected team">
      <Selection kind={face} owner={team.owner} title={unitsText(team.kinds)} health={healthOf(team)}
        count={team.kinds.length} speed={team.ride === 3 ? undefined : own.speed} led={team.led} onClose={onClose}
        status={<><b>{status}{own.orders.length > 1 && ` · ${own.orders.length} orders`}</b> {hint}</>}>
        <Action icon="route" label="Move" onClick={onMove} />
        {team.kinds.every(onFoot) && (riding
          ? <Action icon="rifles" label={team.ride === 1 ? 'Cancel' : 'Exit'} onClick={() => send({ t: 'walk', team: team.id })} />
          : <Action icon="van" label="Ride" disabled={team.ride === 3} onClick={onTransport} />)}
        {seats > 0 && !pickup && (free > 0 || !passengers.length) && <Action icon="merge" label="Load" disabled={free <= 0} onClick={onTransport} />}
        {seats > 0 && passengers.length > 0 && <Action icon="split" label="Unload" disabled={!canSplit} onClick={() => send({ t: 'split', team: team.id, members: passengers })} />}
        <Action icon="stop" label="Stop" disabled={!order && !riding} onClick={() => send({ t: 'stop', team: team.id })} />
        {armed && <Action icon={quiet ? 'quiet' : 'engage'} label={quiet ? 'Quiet' : 'Engage'} active={!quiet} onClick={() => send({ t: 'stance', team: team.id, stance: quiet ? 'engage' : 'quiet' })} />}
        {team.kinds.length > 1 && <Action icon="split" label="Split" disabled={!canSplit} onClick={() => setSplitting(true)} />}
        {!riding && <Action icon="merge" label="Join" disabled={others === 0} onClick={onJoin} />}
      </Selection>
    </section>
  );
}
