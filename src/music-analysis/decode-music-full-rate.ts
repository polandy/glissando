import { assertMusicWithinLimits } from "../import/music-limits";
import { probeMusicDurationMs } from "../import/music-probe";

/** A track decoded to every channel at its own sample rate (ADR-0040, ADR-0051). */
export interface DecodedMusic {
  readonly channels: readonly Float32Array[];
  readonly sampleRate: number;
}

/** Turns a music file into its channels; the browser's decoder behind a seam. Rejects when it cannot. */
export type DecodeMusic = (music: Blob) => Promise<DecodedMusic>;

/** The device's output rate; asked once, since it does not change while the app runs. */
export type ProbeSampleRate = () => Promise<number>;

/** Reads a rate on first use and keeps the answer, so `probe` runs at most once. */
export function onceProbed(probe: ProbeSampleRate): ProbeSampleRate {
  let rate: Promise<number> | undefined;
  return () => (rate ??= probe());
}

/** Opens an `AudioContext` only to read its rate, which is the device's output rate. */
export const probeDeviceSampleRate: ProbeSampleRate = async () => {
  const context = new AudioContext();
  const { sampleRate } = context;
  await context.close();
  return sampleRate;
};

/** All channels, no resampling (ADR-0040); rate probed lazily; too-big songs refused unread. */
export function createFullRateDecoder(probeSampleRate: ProbeSampleRate): DecodeMusic {
  const deviceSampleRate = onceProbed(probeSampleRate);
  return async (music) => {
    await assertMusicWithinLimits(music, probeMusicDurationMs);
    const context = new OfflineAudioContext(1, 1, await deviceSampleRate());
    const buffer = await context.decodeAudioData(await music.arrayBuffer());
    const channels = Array.from({ length: buffer.numberOfChannels }, (_unused, channel) =>
      buffer.getChannelData(channel),
    );
    return { channels, sampleRate: buffer.sampleRate };
  };
}
