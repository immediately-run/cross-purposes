// One finger moves the map, taps and holds; two fingers zoom. A mouse does the same, plus the wheel
// and the right button.
export interface GestureHandlers {
  tap: (x: number, y: number) => void;
  hold: (x: number, y: number) => void;
  /** Right button. */
  second: (x: number, y: number) => void;
  drag: (dx: number, dy: number) => void;
  /** Finger lifted at this speed, in pixels a millisecond. */
  fling: (vx: number, vy: number) => void;
  zoom: (x: number, y: number, by: number) => void;
}

const SLOP = 9;
const HOLD_MS = 420;

export function listen(el: HTMLElement, on: GestureHandlers): () => void {
  const down = new Map<number, { x: number; y: number }>();
  let start = { x: 0, y: 0 };
  let moved = false;
  let held = false;
  let timer = 0;
  let speed = { x: 0, y: 0, at: 0 };

  const at = (e: PointerEvent | WheelEvent) => {
    const box = el.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const press = (e: PointerEvent) => {
    const p = at(e);
    if (e.button === 2) {
      on.second(p.x, p.y);
      return;
    }
    if (e.button > 0) return;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // The finger was gone again already.
    }
    down.set(e.pointerId, p);
    clearTimeout(timer);
    if (down.size > 1) {
      moved = true;
      return;
    }
    start = p;
    moved = false;
    held = false;
    speed = { x: 0, y: 0, at: e.timeStamp };
    timer = window.setTimeout(() => {
      held = true;
      on.hold(start.x, start.y);
    }, HOLD_MS);
  };
  const move = (e: PointerEvent) => {
    const old = down.get(e.pointerId);
    if (!old) return;
    const p = at(e);
    if (down.size === 2) {
      const other = [...down.entries()].find(([id]) => id !== e.pointerId)![1];
      const was = Math.hypot(old.x - other.x, old.y - other.y);
      const is = Math.hypot(p.x - other.x, p.y - other.y);
      on.drag((p.x - old.x) / 2, (p.y - old.y) / 2);
      if (was > 10 && is > 10) on.zoom((p.x + other.x) / 2, (p.y + other.y) / 2, is / was);
      down.set(e.pointerId, p);
      return;
    }
    if (held) return;
    if (!moved) {
      if (Math.hypot(p.x - start.x, p.y - start.y) < SLOP) return;
      moved = true;
      clearTimeout(timer);
    }
    const dt = Math.max(1, e.timeStamp - speed.at);
    const k = Math.min(1, dt / 60);
    speed = { x: speed.x + ((p.x - old.x) / dt - speed.x) * k, y: speed.y + ((p.y - old.y) / dt - speed.y) * k, at: e.timeStamp };
    on.drag(p.x - old.x, p.y - old.y);
    down.set(e.pointerId, p);
  };
  const lift = (e: PointerEvent) => {
    if (!down.delete(e.pointerId)) return;
    clearTimeout(timer);
    if (down.size > 0) return;
    if (!moved && !held && e.type === 'pointerup') on.tap(start.x, start.y);
    else if (moved && e.timeStamp - speed.at < 60) on.fling(speed.x, speed.y);
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    const p = at(e);
    on.zoom(p.x, p.y, Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0022));
  };
  const quiet = (e: Event) => e.preventDefault();

  el.addEventListener('pointerdown', press);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', lift);
  el.addEventListener('pointercancel', lift);
  el.addEventListener('wheel', wheel, { passive: false });
  el.addEventListener('contextmenu', quiet);
  return () => {
    clearTimeout(timer);
    el.removeEventListener('pointerdown', press);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', lift);
    el.removeEventListener('pointercancel', lift);
    el.removeEventListener('wheel', wheel);
    el.removeEventListener('contextmenu', quiet);
  };
}
