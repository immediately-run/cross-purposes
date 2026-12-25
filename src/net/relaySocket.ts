/** A WebSocket that comes back by itself, with growing pauses, until it is closed. */
export interface RelaySocket {
  send: (data: string) => void;
  close: () => void;
}

export function openRelaySocket(
  url: string,
  onOpen: (send: (data: string) => void) => void,
  onMessage: (data: string) => void,
): RelaySocket {
  let ws: WebSocket | null = null;
  let closed = false;
  let failures = 0;
  let timer = 0;

  const connect = () => {
    try {
      ws = new WebSocket(url);
    } catch {
      // Blocked outright (a content policy, a bad network). The other relays carry on.
      return;
    }
    const socket = ws;
    socket.onopen = () => {
      failures = 0;
      onOpen((data) => socket.send(data));
    };
    socket.onmessage = (e) => {
      if (typeof e.data === 'string') onMessage(e.data);
    };
    socket.onclose = () => {
      if (closed) return;
      failures++;
      timer = window.setTimeout(connect, Math.min(15000, 500 * 2 ** failures));
    };
  };
  connect();

  return {
    send: (data) => {
      if (ws?.readyState === WebSocket.OPEN) ws.send(data);
    },
    close: () => {
      closed = true;
      clearTimeout(timer);
      ws?.close();
    },
  };
}
