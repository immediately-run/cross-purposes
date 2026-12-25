import { schnorr } from '@noble/curves/secp256k1.js';
import { openRelaySocket } from './relaySocket.ts';
import type { Relay } from './signaling.ts';

// Public Nostr relays, used only to pass the connection handshake. Ephemeral events (kinds
// 20000 to 29999) are forwarded to whoever is listening and never stored.
const RELAYS = [
  'wss://relay.damus.io',
  'wss://nos.lol',
  'wss://relay.primal.net',
  'wss://relay.snort.social',
  'wss://nostr.mom',
];
const KIND = 21742;

const hex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

export function openNostr(topic: string, onText: (text: string) => void): Relay {
  // A throwaway identity per session: relays insist on signed events.
  const secret = crypto.getRandomValues(new Uint8Array(32));
  const pubkey = hex(schnorr.getPublicKey(secret));
  const request = JSON.stringify(['REQ', 'room', { kinds: [KIND], '#x': [topic] }]);

  const sockets = RELAYS.map((url) =>
    openRelaySocket(
      url,
      (send) => send(request),
      (data) => {
        try {
          const [type, , event] = JSON.parse(data) as [string, string, { content?: unknown; pubkey?: unknown }?];
          if (type === 'EVENT' && typeof event?.content === 'string' && event.pubkey !== pubkey) onText(event.content);
        } catch {
          // Not ours to understand.
        }
      },
    ),
  );

  return {
    async send(text) {
      const created_at = now();
      const tags = [['x', topic]];
      const body = new TextEncoder().encode(JSON.stringify([0, pubkey, created_at, KIND, tags, text]));
      const id = new Uint8Array(await crypto.subtle.digest('SHA-256', body));
      const sig = hex(schnorr.sign(id, secret));
      const message = JSON.stringify(['EVENT', { id: hex(id), pubkey, created_at, kind: KIND, tags, content: text, sig }]);
      for (const s of sockets) s.send(message);
    },
    close: () => sockets.forEach((s) => s.close()),
  };
}

const now = (): number => Math.floor(Date.now() / 1000);
