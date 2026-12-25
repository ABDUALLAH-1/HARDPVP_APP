import { preferences } from './preferences.ts';

let context: AudioContext | null = null;

/** Short synthesised cues, so there are no files to load and nothing to license. */
function tone(frequency: number, at: number, length: number, gain: number, type: OscillatorType = 'triangle', glide?: number): void {
  const volume = preferences.get().soundVolume;
  if (volume <= 0) return;
  context ??= new AudioContext();
  void context.resume();
  const start = context.currentTime + at;
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  if (glide) oscillator.frequency.exponentialRampToValueAtTime(glide, start + length);
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(gain * volume, start + 0.012);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + length);
  oscillator.connect(envelope).connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + length + 0.03);
}

export const sound = {
  tick: () => tone(660, 0, 0.08, 0.35),
  go: () => {
    tone(990, 0, 0.32, 0.5);
    tone(1485, 0, 0.32, 0.25);
  },
  found: () => [440, 587, 880].forEach((f, i) => tone(f, i * 0.11, 0.28, 0.5)),
  kill: () => tone(1240, 0, 0.09, 0.4, 'square', 880),
  death: () => tone(220, 0, 0.35, 0.5, 'sawtooth', 90),
  roundWon: () => [587, 880].forEach((f, i) => tone(f, i * 0.12, 0.3, 0.45)),
  roundLost: () => [392, 294].forEach((f, i) => tone(f, i * 0.14, 0.34, 0.45)),
  tierUp: () => [784, 1175].forEach((f, i) => tone(f, i * 0.1, 0.4, 0.45)),
  levelUp: () => {
    tone(98, 0, 0.7, 0.6, 'sawtooth', 49);
    [392, 523, 659, 1047].forEach((f, i) => tone(f, 0.12 + i * 0.09, 1.1 - i * 0.1, 0.4));
  },
  won: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.45, 0.5)),
  lost: () => [392, 330, 262].forEach((f, i) => tone(f, i * 0.18, 0.5, 0.45)),
};
