import { BALANCE } from '../data/balance.ts';
import { FACILITY, LINK, thePlace, unitsText } from '../lib/describe.ts';
import { workerName } from '../lib/teams.ts';
import type { City } from '../sim/city.ts';
import type { Command } from '../sim/types.ts';
import type { OwnWorker, View, WorkerView } from '../sim/view.ts';
import Action from './Action.tsx';
import Selection from './Selection.tsx';

interface Props {
  view: View;
  city: City;
  worker: WorkerView;
  own: OwnWorker;
  send: (c: Command) => void;
  onMove: () => void;
  onLoad: () => void;
  onCollect: () => void;
  onClose: () => void;
  onBuild: () => void;
}

/** What it is doing right now. */
function doing(view: View, city: City, { kind }: WorkerView, own: OwnWorker): string {
  if (own.lift >= 0) {
    const party = view.teams.find((t) => t.id === own.lift);
    return party ? `${party.ride === 2 ? 'Carrying' : 'Picking up'} ${unitsText(party.kinds)}` : 'Picking up a team';
  }
  if (own.post >= 0) return 'Manual destination';
  if (kind === 'crew') {
    const job = view.jobs.find((j) => j.id === own.task);
    if (!job) return 'Waiting for work';
    return job.kind === 'convert' ? `Builds: ${FACILITY[job.facility!].name.toLowerCase()}` : job.kind === 'repair' ? 'Repairs a bridge' : `Builds: ${LINK[job.link!].name.toLowerCase()}`;
  }
  const route = view.routes.find((r) => r.id === own.task);
  const only = own.only >= 0 ? `Only works for ${thePlace(city, own.only)}` : '';
  if (!route) return only || 'Available';
  return only || (route.kind === 'haul' ? `Brings ${route.res} to ${thePlace(city, route.to)}` : `Collects ${route.res} from ${thePlace(city, route.from)}`);
}

/** A van, truck or crew that has been picked. */
export default function WorkerPanel({ view, city, worker, own, send, onMove, onLoad, onCollect, onBuild, onClose }: Props) {
  const van = worker.kind === 'van';
  const drives = worker.kind !== 'crew';
  const led = own.post >= 0 || own.only >= 0 || own.lift >= 0;
  const lift = own.lift >= 0;
  const driving = lift && view.own.some((t) => t.id === own.lift && t.orders.length > 0);
  const aboard = lift && view.teams.some((t) => t.id === own.lift && t.ride === 2);
  return (
    <section className="panel" aria-label={`Selected ${worker.kind}`}>
      <Selection kind={worker.kind} owner={worker.owner} title={workerName(view, worker)} count={1}
        health={own.health} speed={BALANCE.units[worker.kind].speed} onClose={onClose}
        status={<><b>{doing(view, city, worker, own)}</b> {driving ? 'Riders get out on arrival.' : lift ? 'Tap where to drive.' : van ? 'Load a team, or assign it to one building. Auto finds work.' : drives ? 'Assign it to one building. Auto finds work.' : 'Choose Build to assign construction jobs.'}</>}>
        <Action icon="route" label="Move" onClick={onMove} />
        {van && (lift
          ? <Action icon="split" label={aboard ? 'Unload' : 'Cancel'} onClick={() => send({ t: 'stop', team: own.lift })} />
          : <Action icon="merge" label="Load" onClick={onLoad} />)}
        {drives && !lift && <Action icon="depot" label="Assign" onClick={onCollect} />}
        {!drives && <Action icon="build" label="Build" onClick={onBuild} />}
        {!lift && <Action icon="command" label="Auto" active={!led} disabled={!led} onClick={() => send({ t: 'auto', worker: worker.id })} />}
      </Selection>
    </section>
  );
}
