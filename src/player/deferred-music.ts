import type { MusicPlayback } from "./ports";

/** Opens only when played: WebKit can hang when a routed audio element loads while busy. */
export class DeferredMusic implements MusicPlayback {
  readonly #open: () => MusicPlayback;
  #music: MusicPlayback | null = null;
  #volume: number | undefined;

  constructor(open: () => MusicPlayback) {
    this.#open = open;
  }

  play(atSeconds: number): Promise<void> {
    if (this.#music === null) {
      this.#music = this.#open();
      if (this.#volume !== undefined) this.#music.setVolume(this.#volume);
    }
    return this.#music.play(atSeconds);
  }

  setVolume(volume: number): void {
    this.#volume = volume;
    this.#music?.setVolume(volume);
  }

  playingSeconds(): number | null {
    return this.#music?.playingSeconds() ?? null;
  }

  seek(atSeconds: number): void {
    this.#music?.seek(atSeconds);
  }

  pause(): void {
    this.#music?.pause();
  }

  dispose(): void {
    this.#music?.dispose();
  }
}
