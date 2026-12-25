import { faceOf } from '../render/overlay.ts';
import type { TeamView, View } from '../sim/view.ts';
import Icon from './Icon.tsx';

interface Props {
  view: View;
  selected: number;
  /** Teams to choose from for something, or null in normal use. */
  onTeam: (team: TeamView) => void;
  building: boolean;
  onBuild: () => void;
}

export default function TeamBar({ view, selected, onTeam, building, onBuild }: Props) {
  const mine = view.teams.filter((t) => t.owner === view.me).sort((a, b) => a.id - b.id);
  return (
    <nav className="teams" aria-label="Your teams">
      {mine.map((t) => {
        const health = t.health.reduce((a, b) => a + b, 0) / t.health.length;
        const idle = !view.own.find((o) => o.id === t.id)?.orders.length;
        return (
          <button
            key={t.id}
            type="button"
            className={`team${t.fighting ? ' fighting' : ''}${idle ? ' idle' : ''}`}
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
      <button type="button" className="team build" aria-pressed={building} aria-label="Build" onClick={onBuild}>
        <Icon name="build" size={24} />
      </button>
    </nav>
  );
}
