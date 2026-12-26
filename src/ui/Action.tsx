import type { IconName } from '../data/icons.ts';
import Icon from './Icon.tsx';

interface Props {
  icon: IconName;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
}

export default function Action({ icon, label, onClick, disabled, active }: Props) {
  return (
    <button type="button" className="tool" aria-pressed={active} disabled={disabled} onClick={onClick}>
      <Icon name={icon} />
      {label}
    </button>
  );
}
