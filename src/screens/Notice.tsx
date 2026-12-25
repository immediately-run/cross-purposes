import type { GoneReason } from '../net/session.ts';

const TEXT: Record<GoneReason, { title: string; body: string; retry: boolean }> = {
  'no-host': {
    title: 'Nobody is hosting.',
    body: 'The game behind this link has ended, or the host’s phone is asleep. Ask them to open it again.',
    retry: true,
  },
  blocked: {
    title: 'No way through.',
    body: 'The host answered, but your two networks do not let the phones talk directly. Join the same Wi-Fi as the host, then try again.',
    retry: true,
  },
  lost: { title: 'Connection lost.', body: 'The host’s phone stopped answering.', retry: true },
  'host-left': { title: 'Game over.', body: 'The host closed the game.', retry: false },
  full: { title: 'This game is full.', body: 'Four players are at the table already.', retry: true },
  version: {
    title: 'Different versions.',
    body: 'The host’s phone and yours loaded different versions of the game. Reload both pages.',
    retry: true,
  },
};

interface Props {
  reason: GoneReason;
  onRetry: () => void;
  onHost: () => void;
}

export default function Notice({ reason, onRetry, onHost }: Props) {
  const { title, body, retry } = TEXT[reason];
  return (
    <main className="page notice">
      <h1>{title}</h1>
      <p className="lede">{body}</p>
      {retry && (
        <button type="button" className="btn btn-primary" onClick={onRetry}>
          Try again
        </button>
      )}
      <button type="button" className={retry ? 'btn btn-ghost' : 'btn btn-primary'} onClick={onHost}>
        Back to the start
      </button>
    </main>
  );
}
