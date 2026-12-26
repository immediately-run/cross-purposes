import type { ReactNode } from 'react';
import { BALANCE } from '../data/balance.ts';
import type { Facility, SiteKind, UnitKind } from '../sim/types.ts';
import Badge from './Badge.tsx';
import Icon from './Icon.tsx';
import Portrait from './Portrait.tsx';

interface Props {
  kind: UnitKind | SiteKind | Facility | 'bus';
  owner: number;
  title: string;
  health?: number;
  count?: number;
  speed?: number;
  led?: 0 | 1 | 2;
  status: ReactNode;
  onClose: () => void;
  children: ReactNode;
}

/** Read the map tag in words, then give orders from the same row for every selection. */
export default function Selection({ kind, owner, title, health, count, speed, led, status, onClose, children }: Props) {
  const leader = led === 2 ? 'head' : 'lieutenant';
  const bonus = BALANCE.lead[leader];
  return (
    <div className="selection">
      <div className="identity">
        <Portrait kind={kind} owner={owner} />
        <div className="readout">
          <h2>{title}</h2>
          {health !== undefined && <>
            <div className="vitals">
              <span><Badge owner={owner} size={14} solid />{count} {count === 1 ? 'unit' : 'units'}</span>
              <span>Health {health}%</span>
              {speed !== undefined && <span>{Number(speed.toFixed(1))} m/s</span>}
            </div>
            <div className="condition"><i style={{ width: `${health}%`, background: health > 50 ? 'var(--good)' : 'var(--bad)' }} /></div>
          </>}
          {!!led && <div className="inspired">
            <span style={{ color: led === 2 ? 'var(--warn)' : 'var(--ink)' }}>★</span>
            {led === 2 ? 'Head' : 'Lieutenant'}: +{Math.round((bonus.fight - 1) * 100)}% damage · +{Math.round((bonus.take - 1) * 100)}% capture
          </div>}
          {health === undefined && <div className="orders">{status}</div>}
        </div>
        <button type="button" className="close" aria-label="Deselect" onClick={onClose}><Icon name="close" /></button>
      </div>
      {health !== undefined && <div className="orders">{status}</div>}
      <div className="tools many">{children}</div>
    </div>
  );
}
