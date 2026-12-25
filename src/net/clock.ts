// Browsers slow the timers of a page in the background, but not those of a worker. The host's match
// must go on while its page is behind another window, so its beat comes from a tiny inline worker.
export function startClock(ms: number, beat: () => void): () => void {
  try {
    const source = `setInterval(() => postMessage(0), ${ms})`;
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    const worker = new Worker(url);
    let fallback = 0;
    worker.onmessage = beat;
    worker.onerror = () => {
      if (!fallback) fallback = window.setInterval(beat, ms);
    };
    URL.revokeObjectURL(url);
    return () => {
      worker.terminate();
      clearInterval(fallback);
    };
  } catch {
    const timer = window.setInterval(beat, ms);
    return () => clearInterval(timer);
  }
}
