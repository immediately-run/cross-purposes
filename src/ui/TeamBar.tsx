import type { ReactNode } from 'react';
import { isBusy } from '../lib/teams.ts';
import { faceOf } from '../render/overlay.ts';
import type { PoolUnit } from '../sim/types.ts';
import type { TeamView, View } from '../sim/view.ts';
import Icon from './Icon.tsx';

interface Props {
  view: View;
  /** Selected team, van or crew. */
  selected: number;
  /** Team to point out. */
  hint: number;
  onTeam: (team: TeamView) => void;
  onPool: (kind: PoolUnit) => void;
  building: boolean;
  onBuild: () => void;
}

/** Everybody you command, and the way to get more. */
export default function TeamBar({ view, selected, hint, onTeam, onPool, building, onBuild }: Props) {
  const mine = view.teams.filter((t) => t.owner === view.me).sort((a, b) => a.id - b.id);
  const pool = (kind: PoolUnit, name: string): ReactNode => {
    const list = view.workers.filter((w) => w.owner === view.me && w.kind === kind);
    if (list.length === 0) return null;
    return (
      <button type="button" className="team pool" aria-pressed={list.some((w) => w.id === selected)} aria-label={`${name}: ${list.length}`} onClick={() => onPool(kind)}>
        <Icon name={kind} size={24} />
        <b>{list.length}</b>
      </button>
    );
  };
  return (
    <nav className="teams" aria-label="Your units">
      <div className="units">
        {mine.map((t) => {
          const health = t.health.reduce((a, b) => a + b, 0) / t.health.length;
          const idle = !isBusy(view, t);
          return (
            <button
              key={t.id}
              type="button"
              className={`team${t.fighting ? ' fighting' : ''}${idle ? ' idle' : ''}${hint === t.id ? ' hinted' : ''}`}
              aria-pressed={selected === t.id}
              aria-label={`${t.kinds.length} in this team, health ${Math.round(health)} percent`}
              onClick={() => onTeam(t)}
            >
              <Icon name={t.cargo ? (t.cargo === 1 ? 'person' : 'object') : faceOf(t)} size={24} />
              {t.kinds.length > 1 && <b>{t.kinds.length}</b>}
              <i style={{ width: `${health}%` }} />
            </button>
          );
        })}
        {pool('van', 'Vans')}
        {pool('crew', 'Crews')}
      </div>
      <button type="button" className="team build" aria-pressed={building} onClick={onBuild}>
        <Icon name="build" size={22} />
        Build
      </button>
    </nav>
  );
}
