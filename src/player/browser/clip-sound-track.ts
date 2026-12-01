import { MILLISECONDS_PER_SECOND } from "../slideshow";
import type { AudioBufferSourceNodeLike, ClipSoundOutput, GainNodeLike } from "./music-output";

/** Small enough that a restart is rare, large enough that Web Audio jitter never triggers one. */
export const CLIP_SOUND_RESYNC_MS = 100;

/** A clip's sound on the music's AudioContext, as iOS plays only one audible media element. */
export class ClipSoundTrack {
  readonly #output: ClipSoundOutput | null;
  readonly #endMs: number;
  readonly #gain: GainNodeLike | null;
  /** Undefined until the decode settles; null once it failed or the clip has no sound track. */
  #decoded: AudioBuffer | null | undefined;
  #source: AudioBufferSourceNodeLike | null = null;
  #startedAtContextTime = 0;
  #startedAtClipMs = 0;
  /** Whether the clip is meant to be playing; distinct from `#source`, which needs a decoded buffer. */
  #playing = false;
  #disposed = false;

  constructor(decoded: Promise<AudioBuffer | null>, output: ClipSoundOutput | null, endMs: number) {
    this.#output = output;
    this.#endMs = endMs;
    this.#gain = output === null ? null : output.context.createGain();
    if (output !== null && this.#gain !== null) {
      this.#gain.connect(output.destination);
    }
    // The decode only sets a flag, so a clip stopped before it resolves never starts late.
    void decoded.then((buffer) => {
      if (this.#disposed) {
        return;
      }
      this.#decoded = buffer;
    });
  }

  /** Starts (or restarts) the clip's sound at `clipMs`; silent until its buffer is decoded. */
  play(clipMs: number): void {
    this.#playing = true;
    this.#stopSource();
    this.#startIfNeeded(clipMs);
  }

  /** Catches the sound up with the slide clock, restarting it past `CLIP_SOUND_RESYNC_MS`. */
  follow(clipMs: number): void {
    if (!this.#playing) {
      return;
    }
    if (clipMs >= this.#endMs) {
      this.#stopSource();
      return;
    }
    if (this.#source === null) {
      this.#startIfNeeded(clipMs);
      return;
    }
    if (Math.abs(this.#positionMs() - clipMs) > CLIP_SOUND_RESYNC_MS) {
      this.#stopSource();
      this.#startIfNeeded(clipMs);
    }
  }

  /** Silences the clip, e.g. on pause or a seek while paused; `play` starts it again. */
  stop(): void {
    this.#playing = false;
    this.#stopSource();
  }

  setVolume(volume: number): void {
    if (this.#gain !== null && this.#output !== null) {
      this.#gain.gain.setValueAtTime(volume, this.#output.context.currentTime);
    }
  }

  dispose(): void {
    this.#disposed = true;
    this.#stopSource();
    this.#gain?.disconnect();
    this.#decoded = null;
  }

  #startIfNeeded(clipMs: number): void {
    const output = this.#output;
    const buffer = this.#decoded;
    if (output === null || this.#gain === null || buffer === null || buffer === undefined) {
      return;
    }
    if (clipMs >= this.#endMs) {
      return;
    }
    const source = output.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.#gain);
    const offsetSeconds = clipMs / MILLISECONDS_PER_SECOND;
    const durationSeconds = (this.#endMs - clipMs) / MILLISECONDS_PER_SECOND;
    source.start(output.context.currentTime, offsetSeconds, durationSeconds);
    this.#source = source;
    this.#startedAtContextTime = output.context.currentTime;
    this.#startedAtClipMs = clipMs;
  }

  #stopSource(): void {
    const source = this.#source;
    if (source === null) {
      return;
    }
    this.#source = null;
    // Stopping an ended source is a no-op; only starting twice or stopping unstarted throws.
    source.stop();
    source.disconnect();
  }

  /** The clip time the sound is at now: where it started, plus the context clock since then. */
  #positionMs(): number {
    const output = this.#output;
    if (output === null) {
      return this.#startedAtClipMs;
    }
    return (
      this.#startedAtClipMs +
      (output.context.currentTime - this.#startedAtContextTime) * MILLISECONDS_PER_SECOND
    );
  }
}
