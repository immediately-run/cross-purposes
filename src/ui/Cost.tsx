import { RESOURCES } from '../sim/sim.ts';
import type { Goods } from '../sim/types.ts';
import Icon from './Icon.tsx';

/** What something costs; what is missing stands out. */
export default function Cost({ cost, have }: { cost: Goods; have: Goods }) {
  return (
    <span className="cost">
      {RESOURCES.filter((r) => cost[r] > 0).map((r) => (
        <span key={r} className={have[r] < cost[r] ? `short ${r}` : r}>
          <Icon name={r} size={13} />
          {cost[r]}
        </span>
      ))}
    </span>
  );
}
