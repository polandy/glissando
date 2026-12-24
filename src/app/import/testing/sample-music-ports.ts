import { sha256 } from "../../../sample-music/sha256";
import type { SampleTrack, SampleTrackId } from "../../../sample-music/sample-tracks";
import type { SampleSongPickPorts } from "../../sample-music/sample-song-pick";
import type { ImportSession } from "../import-session";

const SAMPLE_BYTES = new TextEncoder().encode("sample bytes");

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** A catalogue track whose size and hash match the bytes `heldDownload` answers with. */
export const track: SampleTrack = {
  id: "hold-the-frame",
  title: "Hold the Frame",
  durationMs: 175_099,
  bytes: SAMPLE_BYTES.length,
  sha256: toBase64(sha256(SAMPLE_BYTES)),
};

export function sampleMusicPorts(
  overrides: Partial<SampleSongPickPorts> = {},
): SampleSongPickPorts {
  return {
    baseUrl: "https://assets.example/music/",
    fetch: () => Promise.reject(new Error("no download expected in this test")),
    hasMusic: () => Promise.resolve(false),
    musicBlob: () => Promise.reject(new Error("not stored")),
    ...overrides,
  };
}

/** A download the test drives by hand: starts, then is told to succeed, fail or stay open. */
export function heldDownload() {
  let resolve: (result: {
    ok: boolean;
    status: number;
    body: ReadableStream<Uint8Array> | null;
  }) => void = () => undefined;
  let reject: (error: unknown) => void = () => undefined;
  let signal: AbortSignal | undefined;
  let markStarted: () => void = () => undefined;
  const started = new Promise<void>((markResolve) => (markStarted = markResolve));
  const urls: string[] = [];
  const body = (): ReadableStream<Uint8Array> =>
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("sample bytes"));
        controller.close();
      },
    });
  return {
    started,
    urls,
    fetch: ((url: string, init: { readonly signal?: AbortSignal }) => {
      urls.push(url);
      signal = init.signal;
      markStarted();
      return new Promise((res, rej) => {
        resolve = res;
        reject = rej;
      });
    }) as SampleSongPickPorts["fetch"],
    respond: () => resolve({ ok: true, status: 200, body: body() }),
    failHttp: () => resolve({ ok: false, status: 500, body: null }),
    failNetwork: () => reject(new Error("network down")),
    aborted: () => signal?.aborted === true,
  };
}

/** Sample-music ports of a device that already holds exactly `trackIds`. */
export function holding(...trackIds: readonly SampleTrackId[]): SampleSongPickPorts {
  const ids = trackIds.map((id) => `sample-${id}`);
  return sampleMusicPorts({
    hasMusic: (id) => Promise.resolve(ids.includes(id)),
    musicBlob: () => Promise.resolve(new Blob(["device copy"], { type: "audio/mpeg" })),
  });
}

export const ONLINE = { isOnline: () => true };

/** Resolves once `trackId` is a chosen song. */
export function waitForChosen(session: ImportSession, trackId: SampleTrackId): Promise<void> {
  return new Promise((resolve) => {
    const unsubscribe = session.choices.subscribe((next) => {
      if (next.songs.some((song) => song.kind === "chosen" && song.sample?.trackId === trackId)) {
        resolve();
        queueMicrotask(() => unsubscribe());
      }
    });
  });
}
