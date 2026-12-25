// immediately.run renders this through platform.tsx. Global CSS is imported here because
// main.tsx never runs there.
import './index.css';
import './App.css';
import { useCallback, useEffect, useState } from 'react';
import { budapest } from './data/city.ts';
import { usePlace } from './hooks/usePlace.ts';
import { randomName } from './lib/names.ts';
import { setMuted, unlockSound } from './lib/sound.ts';
import { HostSession } from './net/hostSession.ts';
import { OnlineSession } from './net/online.ts';
import { codeFromPath, createCode, createId, openRoom } from './net/room.ts';
import type { Session } from './net/session.ts';
import Entry, { type EnterAs } from './screens/Entry.tsx';
import Game from './screens/Game.tsx';

export default function App() {
  const { path, inviteUrl, goTo } = usePlace();
  const [name, setName] = useState(randomName);
  const [muted, setMutedState] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  /** An invite this phone is done with: the address still names it, but it is not the plan. */
  const [declined, setDeclined] = useState<string | null>(null);
  const linked = codeFromPath(path);
  const invite = linked === declined ? null : linked;

  useEffect(() => () => session?.leave(), [session]);
  useEffect(() => setMuted(muted), [muted]);

  const enter = useCallback(
    async (as: EnterAs) => {
      unlockSound();
      const city = budapest();
      if (as === 'guest' && invite) {
        setSession(new OnlineSession(city, await openRoom(invite), createId(), name, 'guest'));
        return;
      }
      if (invite) setDeclined(invite);
      if (as === 'host') {
        const code = createCode();
        setSession(new OnlineSession(city, await openRoom(code), createId(), name, 'host'));
        goTo(code);
      } else {
        const alone = new HostSession({ city, room: null, id: createId(), name, guided: as === 'guided' });
        if (as === 'guided') alone.start();
        setSession(alone);
      }
    },
    [invite, name, goTo],
  );

  if (!session) return <Entry invited={invite !== null} name={name} onName={setName} onEnter={enter} />;
  return (
    <Game
      key={session.getUi().me}
      session={session}
      inviteUrl={inviteUrl}
      muted={muted}
      onMuted={setMutedState}
      onLeave={() => {
        if (linked) setDeclined(linked);
        setSession(null);
      }}
      onRetry={() => void enter('guest')}
    />
  );
}
