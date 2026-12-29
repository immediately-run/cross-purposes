import { useState, type FormEvent } from 'react';
import { MAX_NAME } from '../net/protocol.ts';
import Backdrop from './Backdrop.tsx';

export type EnterAs = 'host' | 'guest' | 'solo' | 'guided';

interface Props {
  /** Opened from an invite link, so the main action is to join that game. */
  invited: boolean;
  name: string;
  onName: (name: string) => void;
  onEnter: (as: EnterAs) => Promise<void>;
}

export default function Entry({ invited, name, onName, onEnter }: Props) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const enter = (as: EnterAs) => {
    setBusy(true);
    setFailed(false);
    onEnter(as).catch(() => {
      setBusy(false);
      setFailed(true);
    });
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    enter(invited ? 'guest' : 'solo');
  };

  return (
    <main className="entry">
      <Backdrop />
      <form className="entry-sheet" onSubmit={submit}>
        <h1>
          Cross <span className="grad-text">purposes.</span>
        </h1>
        <p className="lede">
          {invited
            ? 'You are invited to a race: who supplies the city first, on the same streets as everybody else?'
            : 'Budapest or Bátorove Kosihy, street by street. The city needs goods, and everybody races to deliver them over the same bridges.'}
        </p>
        <div className="field">
          <label className="label" htmlFor="name">
            Your name
          </label>
          <input
            id="name" value={name} maxLength={MAX_NAME} autoComplete="off" autoCapitalize="words" spellCheck={false}
            enterKeyHint="go" onFocus={(e) => e.target.select()} onChange={(e) => onName(e.target.value)}
          />
        </div>
        <button className="btn btn-primary" disabled={busy}>
          {invited ? 'Join the match' : 'Play against bots'}
        </button>
        {!invited && (
          <div className="pair">
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => enter('host')}>
              Invite friends
            </button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => enter('guided')}>
              Learn to play
            </button>
          </div>
        )}
        {invited && (
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => enter('solo')}>
            Play against bots instead
          </button>
        )}
        {failed && (
          <p className="hint warn" role="alert">
            This browser cannot open a direct connection to other phones. Try a current version of Chrome or Safari.
          </p>
        )}
        <p className="credit">
          Map data <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
        </p>
      </form>
    </main>
  );
}
