import type { Contract } from '../sim/types.ts';
import { colorOf } from '../render/palette.ts';

interface Props {
  contract: Contract;
  me: number;
  /** Only our own bar and the longest of the others. */
  short?: boolean;
}

/** How far everybody is with a contract, our own bar on top. */
export default function Race({ contract: { have, need }, me, short = false }: Props) {
  const others = have.map((_, p) => p).filter((p) => p !== me).sort((a, b) => have[b] - have[a]);
  const shown = [me, ...(short ? others.slice(0, 1) : others)];
  return (
    <span className="race" role="img" aria-label={shown.map((p) => `${p === me ? 'you' : `rival ${p + 1}`} ${have[p]} of ${need}`).join(', ')}>
      {shown.map((p) => (
        <i key={p}>
          <i style={{ width: `${(have[p] / need) * 100}%`, background: colorOf(p) }} />
        </i>
      ))}
    </span>
  );
}
