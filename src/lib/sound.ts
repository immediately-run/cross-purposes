// Small synthesised sounds: nothing to download, nothing to cache.
type Note = [frequency: number, start: number, length: number];

const SOUNDS = {
  dash: [[240, 0, 0.08], [420, 0.04, 0.08]],
  grab: [[520, 0, 0.09], [780, 0.08, 0.14]],
  tag: [[330, 0, 0.08], [220, 0.07, 0.12]],
  tagged: [[260, 0, 0.12], [150, 0.1, 0.24]],
  alarm: [[620, 0, 0.1], [470, 0.12, 0.1], [620, 0.24, 0.1]],
  score: [[523, 0, 0.12], [659, 0.11, 0.12], [784, 0.22, 0.12], [1047, 0.33, 0.28]],
  lost: [[392, 0, 0.16], [330, 0.15, 0.16], [262, 0.3, 0.3]],
  portal: [[392, 0, 0.14], [494, 0.1, 0.14], [587, 0.2, 0.2]],
  warp: [[300, 0, 0.1], [600, 0.06, 0.1], [1200, 0.12, 0.16]],
  tick: [[440, 0, 0.07]],
  go: [[880, 0, 0.25]],
  call: [[700, 0, 0.06], [900, 0.06, 0.08]],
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
  if (muted || context?.state !== 'running') return;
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
