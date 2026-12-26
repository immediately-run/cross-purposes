import { useSessionUi, useView } from '../hooks/useSession.ts';
import type { Session } from '../net/session.ts';
import Lobby from './Lobby.tsx';
import Notice from './Notice.tsx';
import Play from './Play.tsx';

interface Props {
  session: Session;
  inviteUrl: (code: string) => string;
  muted: boolean;
  onMuted: (muted: boolean) => void;
  onLeave: () => void;
  onRetry: () => void;
}

export default function Game({ session, inviteUrl, muted, onMuted, onLeave, onRetry }: Props) {
  const ui = useSessionUi(session);
  const view = useView(session);
  if (ui.stage === 'gone') return <Notice reason={ui.gone ?? 'lost'} onRetry={onRetry} onHost={onLeave} />;
  if (ui.stage === 'match' && view) {
    // A new match starts with a fresh screen.
    return <Play key={ui.settings.place + view.players.map((p) => p.name).join() + view.mission.sites.join()} session={session} ui={ui} view={view} muted={muted} onMuted={onMuted} onLeave={onLeave} />;
  }
  if (ui.stage === 'lobby') return <Lobby session={session} ui={ui} url={ui.solo ? '' : inviteUrl(ui.code)} onLeave={onLeave} />;
  return (
    <main className="page notice">
      <h1>Connecting.</h1>
      <p className="lede">Finding the host’s phone. This takes a few seconds.</p>
      <button type="button" className="link" onClick={onLeave}>
        Cancel
      </button>
    </main>
  );
}
