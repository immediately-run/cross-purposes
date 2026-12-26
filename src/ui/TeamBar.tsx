import { useEffect, useRef } from 'react';
import { UNIT, unitsText } from '../lib/describe.ts';
import { healthOf, isBusy, workerName } from '../lib/teams.ts';
import { faceOf } from '../render/overlay.ts';
import type { TeamView, View } from '../sim/view.ts';
import Icon from './Icon.tsx';

interface Props {
  view: View;
  /** Selected team, van or crew. */
  selected: number;
  /** Team to point out. */
  hint: number;
  onTeam: (team: TeamView) => void;
  onWorker: (id: number) => void;
  building: boolean;
  onBuild: () => void;
}

/** Everybody you command, and the way to get more. */
export default function TeamBar({ view, selected, hint, onTeam, onWorker, building, onBuild }: Props) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bar.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selected]);
  const mine = view.teams.filter((t) => t.owner === view.me).sort((a, b) => a.id - b.id);
  const workers = view.workers.filter((w) => w.owner === view.me).sort((a, b) => Number(a.kind === 'crew') - Number(b.kind === 'crew') || a.id - b.id);
  return (
    <nav className="teams" aria-label="Your units">
      <div className="units" ref={bar}>
        {mine.map((t) => {
          const health = healthOf(t);
          const face = faceOf(t);
          const idle = !isBusy(view, t);
          return (
            <button
              key={t.id}
              type="button"
              className={`team${t.fighting ? ' fighting' : ''}${idle ? ' idle' : ''}${hint === t.id ? ' hinted' : ''}`}
              aria-pressed={selected === t.id}
              aria-label={`${unitsText(t.kinds)}, health ${health} percent`}
              onClick={() => onTeam(t)}
            >
              <Icon name={t.cargo ? (t.cargo === 1 ? 'person' : 'object') : face} size={21} />
              <span>{face === 'armour' ? 'Car' : face === 'lieutenant' ? 'Lt.' : face === 'breachers' ? 'Breach' : UNIT[face].name}</span>
              {t.kinds.length > 1 && <b>{t.kinds.length}</b>}
              <i style={{ width: `${health}%` }} />
            </button>
          );
        })}
        {workers.map((w) => {
          const own = view.staff.find((o) => o.id === w.id);
          const name = workerName(view, w);
          return (
            <button type="button" key={w.id} className="team" aria-pressed={selected === w.id}
              aria-label={`${name}, health ${own?.health ?? 100} percent`} onClick={() => onWorker(w.id)}>
              <Icon name={w.kind} size={21} />
              <span>{name}</span>
              {own && own.lift >= 0 && <b><Icon name="rifles" size={13} /></b>}
              <i style={{ width: `${own?.health ?? 100}%` }} />
            </button>
          );
        })}
      </div>
      <button type="button" className="team build" aria-pressed={building} onClick={onBuild}>
        <Icon name="build" size={22} />
        Build
      </button>
    </nav>
  );
}
