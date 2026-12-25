import { GOODS, clock, type Step } from '../lib/describe.ts';
import { RESOURCES } from '../sim/sim.ts';
import type { View } from '../sim/view.ts';
import Icon from './Icon.tsx';

interface Props {
  view: View;
  step: Step;
  onMission: () => void;
  onMenu: () => void;
}

export default function TopBar({ view, step, onMission, onMenu }: Props) {
  const out = view.players[view.me].out;
  return (
    <header className="top">
      <div className="goods">
        <button type="button" className="menu-button" aria-label="Menu" onClick={onMenu}>
          <svg viewBox="0 0 24 24" className="icon" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        {RESOURCES.map((r) => (
          <span key={r} className={r} title={GOODS[r]}>
            <Icon name={r} size={16} />
            <b aria-label={GOODS[r]}>{view.goods[r]}</b>
          </span>
        ))}
        <span title="Command points used">
          <Icon name="command" size={16} />
          <b aria-label="Command points">
            {view.command[0]}/{view.command[1]}
          </b>
        </span>
        <time>{clock(view.tick)}</time>
      </div>
      {!out && !view.over && (
        <button type="button" className="mission-line" onClick={onMission}>
          <Icon name={view.mission.kind} size={20} />
          <span>{step.text}</span>
          <i style={{ width: `${view.mission.progress * 100}%` }} />
        </button>
      )}
      {out && !view.over && <p className="mission-line">You are out. Watch how it ends.</p>}
    </header>
  );
}
