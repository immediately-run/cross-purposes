// Small synthesised sounds: nothing to download, nothing to cache.
type Note = [frequency: number, start: number, length: number];

const SOUNDS = {
  tap: [[520, 0, 0.05]],
  order: [[420, 0, 0.05], [560, 0.05, 0.07]],
  no: [[220, 0, 0.09], [180, 0.08, 0.12]],
  taken: [[392, 0, 0.09], [523, 0.08, 0.14]],
  made: [[660, 0, 0.07], [880, 0.07, 0.1]],
  built: [[330, 0, 0.08], [440, 0.08, 0.08], [587, 0.16, 0.14]],
  attack: [[300, 0, 0.09], [240, 0.1, 0.09], [300, 0.2, 0.09]],
  lost: [[392, 0, 0.16], [330, 0.15, 0.16], [262, 0.3, 0.3]],
  alarm: [[620, 0, 0.12], [470, 0.14, 0.12], [620, 0.28, 0.12], [470, 0.42, 0.16]],
  stage: [[523, 0, 0.12], [659, 0.11, 0.12], [784, 0.22, 0.24]],
  won: [[523, 0, 0.12], [659, 0.11, 0.12], [784, 0.22, 0.12], [1047, 0.33, 0.34]],
  ping: [[900, 0, 0.06], [1200, 0.07, 0.08]],
} satisfies Record<string, Note[]>;

export type SoundName = keyof typeof SOUNDS;

let context: AudioContext | null = null;
let muted = false;

/** Call from a tap: phones keep audio silent until one. */
export function unlockSound(): void {
  try {
    context ??= new AudioContext();
    void context.resume();
  } catch {
    // No audio on this device; the game does not need it.
  }
}

export function setMuted(value: boolean): void {
  muted = value;
}

export function playSound(name: SoundName): void {
  if (muted || !context) return;
  if (context.state !== 'running') {
    // A phone call pauses audio; the next tap after it brings it back.
    context.resume().catch(() => undefined);
    return;
  }
  for (const [frequency, start, length] of SOUNDS[name]) {
    const at = context.currentTime + start;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'triangle';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.16, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    osc.connect(gain).connect(context.destination);
    osc.start(at);
    osc.stop(at + length);
  }
}

export function buzz(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // iPhones have no vibration for web pages.
  }
}
