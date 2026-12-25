import { useRef, useState } from 'react';
import { copyText } from '../lib/copyText.ts';
import QrCode from './QrCode.tsx';

export default function Invite({ url }: { url: string }) {
  const field = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<'idle' | 'copied' | 'select'>('idle');

  const copy = () => {
    const done = copyText(field.current!);
    setState(done ? 'copied' : 'select');
    if (done) window.setTimeout(() => setState('idle'), 2000);
  };

  return (
    <section className="invite" aria-label="Invite">
      <QrCode text={url} />
      <div>
        <h2>Bring your friends.</h2>
        <p className="hint">They scan this with their camera, or open the link you send them.</p>
        <input ref={field} className="url" readOnly value={url} aria-label="Invite link" />
        <button type="button" className="btn btn-ghost" onClick={copy}>
          {state === 'copied' ? 'Link copied' : 'Copy link'}
        </button>
        {state === 'select' && (
          <p className="hint warn" role="alert">
            The link is selected. Copy it from your phone’s menu.
          </p>
        )}
      </div>
    </section>
  );
}
