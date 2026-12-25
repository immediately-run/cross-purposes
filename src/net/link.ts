// One WebRTC connection between a guest and the host, with two data channels: a reliable one
// for things that must arrive, and a lossy one for movement, where a late packet is worthless.

const ICE_SERVERS: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' },
];
/** Send the description after this long even if some address checks have not finished. */
const GATHER_MS = 1500;
/** Skip a movement packet while more than this is still waiting to leave. */
const MAX_BACKLOG = 16_000;

export interface LinkHandlers {
  onOpen: () => void;
  onMessage: (message: unknown) => void;
  onClose: () => void;
}

export interface Link {
  /** Make an offer (guest). */
  offer: () => Promise<string>;
  /** Take the other side's description; as the host, returns the answer to send back. */
  accept: (sdp: string) => Promise<string | null>;
  send: (message: unknown) => void;
  sendFast: (message: unknown) => void;
  close: () => void;
}

export function createLink(handlers: LinkHandlers): Link {
  const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  const sure = pc.createDataChannel('sure', { negotiated: true, id: 0 });
  const fast = pc.createDataChannel('fast', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
  let closed = false;

  const close = () => {
    if (closed) return;
    closed = true;
    pc.close();
    handlers.onClose();
  };
  const receive = (e: MessageEvent) => {
    if (closed || typeof e.data !== 'string') return;
    try {
      handlers.onMessage(JSON.parse(e.data));
    } catch {
      // A broken packet is a lost packet.
    }
  };
  sure.onopen = handlers.onOpen;
  sure.onmessage = receive;
  fast.onmessage = receive;
  sure.onclose = close;
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed' || pc.connectionState === 'closed') close();
  };

  const gathered = () =>
    new Promise<string>((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        resolve(pc.localDescription?.sdp ?? '');
      };
      const timer = window.setTimeout(finish, GATHER_MS);
      if (pc.iceGatheringState === 'complete') finish();
      pc.addEventListener('icegatheringstatechange', () => {
        if (pc.iceGatheringState === 'complete') finish();
      });
    });

  return {
    async offer() {
      await pc.setLocalDescription(await pc.createOffer());
      return gathered();
    },
    async accept(sdp) {
      if (pc.signalingState === 'have-local-offer') {
        await pc.setRemoteDescription({ type: 'answer', sdp });
        return null;
      }
      await pc.setRemoteDescription({ type: 'offer', sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      return gathered();
    },
    send(message) {
      if (sure.readyState === 'open') sure.send(JSON.stringify(message));
    },
    sendFast(message) {
      if (fast.readyState === 'open' && fast.bufferedAmount < MAX_BACKLOG) fast.send(JSON.stringify(message));
    },
    close,
  };
}
