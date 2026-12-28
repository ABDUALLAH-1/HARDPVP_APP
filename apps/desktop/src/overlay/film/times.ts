/** The film is cut to its music, which has 110 beats a minute. In seconds. */
const BAR = 240 / 110;
export const SIXTEENTH = BAR / 16;
/** Where the music breaks loose. Bars are counted from here. */
export const DROP = 20.74;
export const bar = (k: number, sixteenth = 0): number => DROP + k * BAR + sixteenth * SIXTEENTH;
/** The end of the music, where the shot falls. */
export const END = 64.39;
/** These bars repeat while files are still coming. */
export const HOLD = { from: bar(12), to: bar(16) };
/** After the shot: the screen is black, the eyes begin to open, and they are open. */
export const BLACK = END + 0.6;
export const WAKE = END + 2;
export const AWAKE = END + 3.42;
