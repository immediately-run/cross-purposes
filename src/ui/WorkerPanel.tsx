import { FACILITY, LINK, thePlace, UNIT } from '../lib/describe.ts';
import type { City } from '../sim/city.ts';
import type { Command } from '../sim/types.ts';
import type { OwnWorker, View, WorkerView } from '../sim/view.ts';
import Icon from './Icon.tsx';

interface Props {
  view: View;
  city: City;
  worker: WorkerView;
  own: OwnWorker;
  send: (c: Command) => void;
  onNext: () => void;
  onBuild: () => void;
}

/** What it is doing right now. */
function doing(view: View, city: City, { kind }: WorkerView, own: OwnWorker): string {
  if (own.lift >= 0) return view.teams.find((t) => t.id === own.lift)?.ride === 2 ? 'Carries a team' : 'Fetches a team';
  if (own.post >= 0) return 'Goes where you sent it';
  if (kind === 'crew') {
    const job = view.jobs.find((j) => j.id === own.task);
    if (!job) return 'Free';
    return job.kind === 'convert' ? `Builds: ${FACILITY[job.facility!].name.toLowerCase()}` : job.kind === 'repair' ? 'Repairs a bridge' : `Builds: ${LINK[job.link!].name.toLowerCase()}`;
  }
  const route = view.routes.find((r) => r.id === own.task);
  const only = own.only >= 0 ? `Only collects from ${thePlace(city, own.only)}` : '';
  if (!route) return only || 'Free';
  return only || (route.kind === 'haul' ? `Brings ${route.res} to ${thePlace(city, route.to)}` : `Collects ${route.res} from ${thePlace(city, route.from)}`);
}

/** A van or crew that has been picked. */
export default function WorkerPanel({ view, city, worker, own, send, onNext, onBuild }: Props) {
  const van = worker.kind === 'van';
  const led = own.post >= 0 || own.only >= 0 || own.lift >= 0;
  return (
    <section className="panel" aria-label={`Selected ${van ? 'van' : 'crew'}`}>
      <p className="panel-title">
        {UNIT[worker.kind].name}: {doing(view, city, worker, own)}
        <small>
          {van ? 'Tap a team to carry it, a building of yours to collect only there, or any place to go to.' : 'Tap a building of yours to turn it into something, or any place to go to.'}
        </small>
      </p>
      <div className="tools">
        <button type="button" className="tool" disabled={!led} onClick={() => send({ t: 'auto', worker: worker.id })}>
          <Icon name="route" />
          {led ? 'Find own work' : 'Finds own work'}
        </button>
        {!van && (
          <button type="button" className="tool" onClick={onBuild}>
            <Icon name="build" />
            Build
          </button>
        )}
        <button type="button" className="tool" onClick={onNext}>
          <Icon name={worker.kind} />
          Next {van ? 'van' : 'crew'}
        </button>
      </div>
    </section>
  );
}
