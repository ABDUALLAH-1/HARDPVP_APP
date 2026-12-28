import musicUrl from './music.mp3';
import shotUrl from './shot.mp3';
import { END, HOLD } from './times.ts';

export interface Music {
  /** Plays what belongs to this moment of the film. `hold` repeats the bars before the end. */
  at: (time: number, hold: boolean) => void;
  /** Lets the repeated bars run on to the end. */
  go: () => void;
  volume: (volume: number) => void;
  end: () => void;
}

export async function loadMusic(volume: number): Promise<Music> {
  const context = new AudioContext();
  const out = context.createGain();
  out.gain.value = volume;
  out.connect(context.destination);
  const load = async (url: string) => context.decodeAudioData(await (await fetch(url)).arrayBuffer());
  const [music, shot] = await Promise.all([load(musicUrl), load(shotUrl)]);
  void context.resume();
  let playing: AudioBufferSourceNode | null = null;
  return {
    at(time, hold) {
      playing?.stop();
      const isShot = time >= END;
      playing = context.createBufferSource();
      playing.buffer = isShot ? shot : music;
      if (hold && !isShot) {
        playing.loop = true;
        playing.loopStart = HOLD.from;
        playing.loopEnd = HOLD.to;
      }
      playing.connect(out);
      playing.start(0, isShot ? time - END : time);
    },
    go() {
      if (playing) playing.loop = false;
    },
    volume: (value) => out.gain.setTargetAtTime(value, context.currentTime, 0.05),
    end: () => void context.close(),
  };
}
