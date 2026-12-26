import { describe, expect, it } from "vitest";
import { UnconvertibleMusicError } from "../../import/music-conversion";
import { MAX_MUSIC_BYTES, MAX_MUSIC_DURATION_MS } from "../../import/music-limits";
import { ascii, m4a } from "../../import/testing/music-headers";
import { readPickedMusic, type MusicPickPorts } from "./music-pick";

const MUSIC_MS = 60_000;

const appleLossless = (): File =>
  new File([m4a("alac")], "Evening Walk.m4a", { type: "audio/mp4" });
const mp3 = (): File => new File([ascii("ID3 tune")], "Mix.mp3", { type: "audio/mpeg" });
const flacCopy = (): File => new File(["flac copy"], "Evening Walk.flac", { type: "audio/flac" });
/** A file that reports `size` bytes, so no test holds 200 MiB. */
const fileOfSize = (file: File, size: number): File =>
  Object.defineProperty(file, "size", { value: size });

/** Reads `file`, noting which ports were asked and what was logged. */
async function read(file: File, overrides: Partial<MusicPickPorts> = {}) {
  const converted: string[] = [];
  const probed: string[] = [];
  const logged: unknown[] = [];
  const convertMusic = overrides.convertMusic ?? (() => Promise.resolve(flacCopy()));
  const probeMusic = overrides.probeMusic ?? (() => Promise.resolve({ durationMs: MUSIC_MS }));
  const music = await readPickedMusic(
    file,
    {
      convertMusic: (source, onProgress, signal) => {
        converted.push(source.name);
        return convertMusic(source, onProgress, signal);
      },
      probeMusic: (source, signal) => {
        probed.push(source.name);
        return probeMusic(source, signal);
      },
      log: (error) => logged.push(error),
    },
    () => undefined,
    new AbortController().signal,
  );
  return { music, converted, probed, logged };
}

const unusable = (pickedName: string, reason: string) => ({
  kind: "unusable",
  pickedName,
  reason,
});

describe("readPickedMusic, what it refuses", () => {
  it("refuses a song over the byte cap as too large, without converting or probing it", async () => {
    const { music, converted, probed } = await read(
      fileOfSize(appleLossless(), MAX_MUSIC_BYTES + 1),
    );

    expect(music).toEqual(unusable("Evening Walk.m4a", "tooLarge"));
    expect(converted).toEqual([]);
    expect(probed).toEqual([]);
  });

  it("refuses a FLAC copy over the byte cap as too large", async () => {
    const { music, probed } = await read(appleLossless(), {
      convertMusic: () => Promise.resolve(fileOfSize(flacCopy(), MAX_MUSIC_BYTES + 1)),
    });

    expect(music).toEqual(unusable("Evening Walk.m4a", "tooLarge"));
    expect(probed).toEqual([]);
  });

  it("refuses a song over the duration cap as too long", async () => {
    const { music } = await read(mp3(), {
      probeMusic: () => Promise.resolve({ durationMs: MAX_MUSIC_DURATION_MS + 1 }),
    });

    expect(music).toEqual(unusable("Mix.mp3", "tooLong"));
  });

  it("refuses copy-protected music without trying to convert it", async () => {
    const { music, converted } = await read(new File([m4a("drms")], "Song.m4p"));

    expect(music).toEqual(unusable("Song.m4p", "protected"));
    expect(converted).toEqual([]);
  });

  it("refuses music it cannot convert as unreadable and logs why", async () => {
    const failure = new UnconvertibleMusicError("Evening Walk.m4a");

    const { music, logged } = await read(appleLossless(), {
      convertMusic: () => Promise.reject(failure),
    });

    expect(music).toEqual(unusable("Evening Walk.m4a", "unreadable"));
    expect(logged).toEqual([failure]);
  });
});

describe("readPickedMusic, at the caps", () => {
  it("accepts a song exactly at the byte cap and at the duration cap", async () => {
    const { music } = await read(fileOfSize(mp3(), MAX_MUSIC_BYTES), {
      probeMusic: () => Promise.resolve({ durationMs: MAX_MUSIC_DURATION_MS }),
    });

    expect(music).toMatchObject({ kind: "chosen", durationMs: MAX_MUSIC_DURATION_MS });
  });

  it("accepts a FLAC copy exactly at the byte cap", async () => {
    const copy = fileOfSize(flacCopy(), MAX_MUSIC_BYTES);

    const { music } = await read(appleLossless(), {
      convertMusic: () => Promise.resolve(copy),
      probeMusic: () => Promise.resolve({ durationMs: MAX_MUSIC_DURATION_MS }),
    });

    expect(music).toMatchObject({ kind: "chosen", file: copy, convertedFrom: "alac" });
  });
});
