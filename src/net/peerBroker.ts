import { openRelaySocket } from './relaySocket.ts';
import type { Relay } from './signaling.ts';

// The public PeerJS broker, used only to pass the connection handshake. It forwards a message
// to whichever socket holds the `dst` id, so ids are built from the room's topic.
const URL_BASE = 'wss://0.peerjs.com/peerjs?key=peerjs&version=1.5.4';
const HEARTBEAT_MS = 5000;

const peerId = (topic: string, id: string): string => `mzr-${topic}-${id}`;

export function openPeerBroker(topic: string, self: string, onText: (text: string) => void): Relay {
  const id = peerId(topic, self);
  const token = Math.random().toString(36).slice(2);
  const socket = openRelaySocket(
    `${URL_BASE}&id=${id}&token=${token}`,
    () => undefined,
    (data) => {
      try {
        const message = JSON.parse(data) as { type?: string; payload?: { text?: unknown } };
        if (message.type === 'OFFER' && typeof message.payload?.text === 'string') onText(message.payload.text);
      } catch {
        // Not ours to understand.
      }
    },
  );
  const beat = window.setInterval(() => socket.send(JSON.stringify({ type: 'HEARTBEAT' })), HEARTBEAT_MS);

  return {
    async send(text, to) {
      socket.send(JSON.stringify({ type: 'OFFER', dst: peerId(topic, to), payload: { text } }));
    },
    close: () => {
      clearInterval(beat);
      socket.close();
    },
  };
}
