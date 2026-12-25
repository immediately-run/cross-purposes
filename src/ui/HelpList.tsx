import { HELP } from '../data/help.ts';
import Icon from './Icon.tsx';

export default function HelpList() {
  return (
    <ul className="help">
      {HELP.map(({ icon, title, text }) => (
        <li key={title}>
          <Icon name={icon} size={24} />
          <div>
            <b>{title}</b>
            <p>{text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
