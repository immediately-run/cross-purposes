import type { CSSProperties } from 'react';
import type { IconName } from '../data/icons.ts';
import { colorOf, shapeOf } from '../render/palette.ts';
import Icon from './Icon.tsx';

/** A player's shape in their colour, with an icon in it: the same mark as on the map. */
export default function Badge({ owner, icon, size = 30, solid = false }: { owner: number; icon?: IconName; size?: number; solid?: boolean }) {
  const style = { '--owner': colorOf(owner), width: size, height: size } as CSSProperties;
  return (
    <span className={`badge ${shapeOf(owner)}${solid ? ' solid' : ''}`} style={style}>
      {icon && <Icon name={icon} size={size * 0.62} />}
    </span>
  );
}
