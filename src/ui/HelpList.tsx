import { HELP } from '../data/help.ts';
import { say, type Words } from '../data/places.ts';
import Icon from './Icon.tsx';

export default function HelpList({ words }: { words: Words }) {
  return (
    <ul className="help">
      {HELP.map(({ icon, title, text }) => (
        <li key={text}>
          <Icon name={icon === 'station' ? words.icon : icon} size={24} />
          <div>
            <b>{say(words, title)}</b>
            <p>{say(words, text)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
