import { PLACES } from '../data/places.ts';
import { colorOf } from '../render/palette.ts';
import { MAX_PLAYERS } from '../net/hostSession.ts';
import type { Session, SessionUi } from '../net/session.ts';
import type { Level } from '../net/table.ts';
import Badge from '../ui/Badge.tsx';
import HelpList from '../ui/HelpList.tsx';
import Invite from './Invite.tsx';

const LEVELS: Array<{ value: Level; label: string }> = [
  { value: 'easy', label: 'Easy' },
  { value: 'normal', label: 'Normal' },
  { value: 'hard', label: 'Hard' },
];

interface Props {
  session: Session;
  ui: SessionUi;
  url: string;
  onLeave: () => void;
}

export default function Lobby({ session, ui, url, onLeave }: Props) {
  const people = ui.players.filter((p) => p.online);
  const { seats, level } = ui.settings;
  const place = PLACES[ui.settings.place];
  const table = Math.max(seats, people.length, 2);
  const bots = table - people.length;

  return (
    <main className="page">
      <header>
        <h1>
          {ui.solo ? 'You against ' : 'Who gets '}
          <span className="grad-text">{ui.solo ? `the ${place.words.place}.` : `${place.name}?`}</span>
        </h1>
      </header>
      {!ui.solo && <Invite url={url} />}
      <section>
        <h2>
          At the table <small>{table}</small>
        </h2>
        <ul className="players">
          {Array.from({ length: table }, (_, i) => (
            <li key={people[i]?.id ?? i}>
              <Badge owner={i} icon="head" solid />
              <b style={{ color: colorOf(i) }}>{people[i]?.name ?? 'Bot'}</b>
              <span>{people[i] ? (people[i].id === ui.me ? 'You' : people[i].host ? 'Host' : 'Ready') : level}</span>
            </li>
          ))}
        </ul>
      </section>
      {ui.isHost && (
        <>
          <div className="field">
            <span className="label" id="place-label">Place</span>
            <div className="segments" role="group" aria-labelledby="place-label">
              {Object.values(PLACES).map(({ id, name }) => (
                <button key={id} type="button" aria-pressed={place.id === id} onClick={() => session.setSettings({ place: id })}>
                  {name}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span className="label" id="seats-label">Players</span>
            <div className="segments" role="group" aria-labelledby="seats-label">
              {[2, 3, 4].map((n) => (
                <button key={n} type="button" aria-pressed={table === n} disabled={n < people.length} onClick={() => session.setSettings({ seats: n })}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          {bots > 0 && (
            <div className="field">
              <span className="label" id="level-label">Bots</span>
              <div className="segments" role="group" aria-labelledby="level-label">
                {LEVELS.map(({ value, label }) => (
                  <button key={value} type="button" aria-pressed={level === value} onClick={() => session.setSettings({ level: value })}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
      <details className="rules">
        <summary>How to play</summary>
        <HelpList words={place.words} />
      </details>
      <footer>
        {ui.isHost ? (
          <button type="button" className="btn btn-primary" onClick={session.start}>
            Start the match
          </button>
        ) : (
          <p className="waiting" role="status">
            {ui.playing ? (ui.free.length > 0 ? 'A match is running. Were you in it?' : 'A match is running. You can join the next one.') : `Waiting for ${ui.players.find((p) => p.host)?.name ?? 'the host'} to start.`}
          </p>
        )}
        {!ui.isHost && ui.playing && ui.free.map(({ seat, name }) => (
          <button key={seat} type="button" className="btn btn-primary" onClick={() => session.takeSeat(seat)}>
            Go on as {name}
          </button>
        ))}
        {!ui.solo && (
          <p className="hint">
            A match takes 15 to 30 minutes, for up to {MAX_PLAYERS} players. Phones on the same Wi-Fi connect best; some mobile networks do not allow it.
          </p>
        )}
        <button type="button" className="link" onClick={onLeave}>
          Leave
        </button>
      </footer>
    </main>
  );
}
