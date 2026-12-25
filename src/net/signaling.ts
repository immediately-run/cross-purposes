import { openNostr } from './nostr.ts';
import { openPeerBroker } from './peerBroker.ts';
import type { Room } from './room.ts';

// WebRTC needs a third party for one moment: to carry the two session descriptions between
// phones that cannot reach each other yet. Several independent public relays do that at once,
// so one of them being down does not matter. They see only sealed text.

export interface Relay {
  send: (text: string, to: string) => Promise<void>;
  close: () => void;
}

export interface Signal {
  kind: 'offer' | 'answer' | 'full';
  from: string;
  to: string;
  /** Pairs an answer with its offer, and marks copies that arrive over a second relay. */
  attempt: string;
  sdp: string;
}

export interface Signaling {
  send: (signal: Signal) => Promise<void>;
  close: () => void;
}

/** The host has a fixed address in its room, a new one each time hosting moves; guests use their own random id. */
export const hostAddress = (epoch: number): string => (epoch === 0 ? 'host' : `host${epoch}`);

export function openSignaling(room: Room, self: string, onSignal: (signal: Signal) => void): Signaling {
  const receive = (text: string) => {
    void room.unseal(text).then((message) => {
      if (isSignal(message) && message.to === self) onSignal(message);
    });
  };
  const relays = [openPeerBroker(room.topic, self, receive), openNostr(room.topic, receive)];
  return {
    async send(signal) {
      const text = await room.seal(signal);
      await Promise.allSettled(relays.map((r) => r.send(text, signal.to)));
    },
    close: () => relays.forEach((r) => r.close()),
  };
}

function isSignal(value: unknown): value is Signal {
  const s = value as Partial<Signal> | null;
  return (
    typeof s === 'object' &&
    s !== null &&
    (s.kind === 'offer' || s.kind === 'answer' || s.kind === 'full') &&
    [s.from, s.to, s.attempt, s.sdp].every((f) => typeof f === 'string')
  );
}
