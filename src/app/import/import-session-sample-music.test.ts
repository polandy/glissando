import { describe, expect, it } from "vitest";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { sampleMediaId } from "../../sample-music/sample-tracks";
import type { SampleSongPickPorts } from "../sample-music/sample-song-pick";
import { createStorageChosenSongMarks } from "../sample-music/chosen-song-marks";
import { createMemoryStorage } from "../testing/memory-storage";
import { chosenSongs, type ImportSession, type ImportSessionPorts } from "./import-session";
import {
  LoggingStore,
  choicesOf,
  pictureFile,
  sessionWith,
} from "./testing/import-session-fixtures";
import {
  heldDownload,
  holding,
  ONLINE,
  sampleMusicPorts,
  track,
} from "./testing/sample-music-ports";

async function sessionWithPictures(
  store: MemoryLibraryStore,
  sampleMusic?: SampleSongPickPorts,
  overrides: Partial<ImportSessionPorts> = {},
) {
  const setup = sessionWith(store, {
    ...(sampleMusic === undefined ? {} : { sampleMusic }),
    ...overrides,
  });
  setup.session.addPictures([pictureFile("one.jpg", "2025-07-01T10:00:00Z")]);
  await setup.session.intake.settled();
  return setup;
}

describe("ImportSession, sample music", () => {
  it("reuses the device copy of a track already on this device, without downloading", async () => {
    const store = new LoggingStore();
    const stored = new Blob(["device copy"], { type: "audio/mpeg" });
    const { session } = await sessionWithPictures(
      store,
      sampleMusicPorts({
        hasMusic: (id) => Promise.resolve(id === sampleMediaId(track.id)),
        musicBlob: () => Promise.resolve(stored),
      }),
    );

    await session.addSampleTrack(track);

    expect(chosenSongs(choicesOf(session))).toMatchObject([
      { kind: "chosen", pickedName: "Hold the Frame.mp3", sample: { trackId: "hold-the-frame" } },
    ]);
    expect(store.log.filter((entry) => entry.startsWith("music "))).toEqual([]);
  });

  it("downloads a track not on this device, reporting its progress", async () => {
    const download = heldDownload();
    const { session } = await sessionWithPictures(
      new MemoryLibraryStore(),
      sampleMusicPorts({ fetch: download.fetch }),
    );

    const added = session.addSampleTrack(track);
    await download.started;

    expect(choicesOf(session).songs).toEqual([
      {
        key: 1,
        kind: "downloadingSample",
        trackId: "hold-the-frame",
        title: "Hold the Frame",
        progress: 0,
      },
    ]);
    download.respond();
    await added;

    expect(chosenSongs(choicesOf(session))).toMatchObject([
      { kind: "chosen", sample: { trackId: "hold-the-frame", alreadyStored: false } },
    ]);
  });

  it("stores a downloaded track under its fixed media id when the slideshow is created", async () => {
    const download = heldDownload();
    const store = new LoggingStore();
    const { session } = await sessionWithPictures(
      store,
      sampleMusicPorts({ fetch: download.fetch }),
    );
    const added = session.addSampleTrack(track);
    await download.started;
    download.respond();
    await added;

    const created = await session.create("de");

    expect(created.songs[0]).toMatchObject({
      id: sampleMediaId("hold-the-frame"),
      sampleTrack: "hold-the-frame",
    });
    expect(await (await store.musicBlob(sampleMediaId("hold-the-frame"))).text()).toBe(
      "sample bytes",
    );
  });

  it("turns a failed download into a failed row and offers Add again", async () => {
    const download = heldDownload();
    const { session } = await sessionWithPictures(
      new MemoryLibraryStore(),
      sampleMusicPorts({ fetch: download.fetch }),
    );
    const added = session.addSampleTrack(track);
    await download.started;
    download.failHttp();
    await added;

    expect(choicesOf(session).songs).toEqual([
      { key: 1, kind: "failedSampleDownload", trackId: "hold-the-frame", title: "Hold the Frame" },
    ]);
    expect(session.isSampleTrackAdded("hold-the-frame")).toBe(false);
  });

  it("replaces a failed row with a new download on retry, leaving only one row", async () => {
    type Response = { ok: boolean; status: number; body: ReadableStream<Uint8Array> | null };
    const pending: ((response: Response) => void)[] = [];
    const starts: (() => void)[] = [];
    const started = (): Promise<void> => new Promise((resolve) => starts.push(resolve));
    const fetch: SampleSongPickPorts["fetch"] = () => {
      starts.shift()?.();
      return new Promise((resolve) => pending.push(resolve));
    };
    const { session } = await sessionWithPictures(
      new MemoryLibraryStore(),
      sampleMusicPorts({ fetch }),
    );

    const firstStarted = started();
    const firstAdd = session.addSampleTrack(track);
    await firstStarted;
    pending.shift()?.({ ok: false, status: 500, body: null });
    await firstAdd;
    expect(choicesOf(session).songs).toEqual([
      { key: 1, kind: "failedSampleDownload", trackId: "hold-the-frame", title: "Hold the Frame" },
    ]);

    const secondStarted = started();
    void session.addSampleTrack(track);
    await secondStarted;

    expect(choicesOf(session).songs).toEqual([
      {
        key: 2,
        kind: "downloadingSample",
        trackId: "hold-the-frame",
        title: "Hold the Frame",
        progress: 0,
      },
    ]);
  });

  it("does not add a track already in the choices a second time", async () => {
    const download = heldDownload();
    const { session } = await sessionWithPictures(
      new MemoryLibraryStore(),
      sampleMusicPorts({ fetch: download.fetch }),
    );

    const first = session.addSampleTrack(track);
    await download.started;
    void session.addSampleTrack(track);

    expect(choicesOf(session).songs).toHaveLength(1);
    download.respond();
    await first;
    expect(choicesOf(session).songs).toHaveLength(1);
  });

  it("aborts a track's download when its downloading row is removed", async () => {
    const download = heldDownload();
    const { session } = await sessionWithPictures(
      new MemoryLibraryStore(),
      sampleMusicPorts({ fetch: download.fetch }),
    );
    const added = session.addSampleTrack(track);
    await download.started;

    session.removeSampleTrack("hold-the-frame");
    download.failNetwork();
    await added;

    expect(download.aborted()).toBe(true);
    expect(choicesOf(session).songs).toEqual([]);
  });

  it("refuses to create the slideshow while a sample track is still downloading", async () => {
    const download = heldDownload();
    const { session } = await sessionWithPictures(
      new MemoryLibraryStore(),
      sampleMusicPorts({ fetch: download.fetch }),
    );
    void session.addSampleTrack(track);
    await download.started;

    await expect(session.create("de")).rejects.toThrow(/still being read|still downloading/);
  });
});

const SUGGESTED = "before-the-world-awakens";

describe("ImportSession, the song suggestion (ADR-0067)", () => {
  const suggesting = (sampleMusic?: SampleSongPickPorts) =>
    sessionWithPictures(new MemoryLibraryStore(), sampleMusic, { network: ONLINE });

  it("adds the suggested song when the music step opens without one", async () => {
    const { session } = await suggesting(holding(SUGGESTED));

    await session.openMusicStep();

    expect(chosenSongs(choicesOf(session))).toMatchObject([{ sample: { trackId: SUGGESTED } }]);
  });

  it("does not suggest again after the song was removed", async () => {
    const { session } = await suggesting(holding(SUGGESTED));
    await session.openMusicStep();
    session.removeSampleTrack(SUGGESTED);

    await session.openMusicStep();

    expect(choicesOf(session).songs).toEqual([]);
  });

  it("drops a suggestion that could not be fetched, without an error", async () => {
    const download = heldDownload();
    const { session, errors } = await suggesting(sampleMusicPorts({ fetch: download.fetch }));
    const opened = session.openMusicStep();
    await download.started;

    download.failHttp();
    await opened;

    expect(download.urls).toEqual([`https://assets.example/music/${SUGGESTED}.mp3`]);
    expect(choicesOf(session).songs).toEqual([]);
    expect(errors).toEqual([]);
  });

  it("suggests nothing when sample music is turned off", async () => {
    const { session } = await suggesting();

    await session.openMusicStep();

    expect(choicesOf(session).songs).toEqual([]);
  });

  it("sets repeat for a slideshow created with only the suggestion", async () => {
    const { session } = await suggesting(holding(SUGGESTED));
    await session.openMusicStep();

    const created = await session.create("de");

    expect(created.songs.map((song) => song.sampleTrack)).toEqual([SUGGESTED]);
    expect(created.repeatMusic).toBe(true);
  });
});

describe("ImportSession, the mark on a suggested song", () => {
  async function suggested() {
    const chosenSongMarks = createStorageChosenSongMarks(createMemoryStorage(), () => {});
    const { session } = await sessionWithPictures(new MemoryLibraryStore(), holding(SUGGESTED), {
      network: ONLINE,
      chosenSongMarks,
    });
    await session.openMusicStep();
    return { session, chosenSongMarks };
  }

  it("marks a slideshow created with the untouched suggestion", async () => {
    const { session, chosenSongMarks } = await suggested();

    const created = await session.create("de");

    expect(chosenSongMarks.has(created.id)).toBe(true);
  });

  it.each([
    ["repeat", (session: ImportSession) => session.setRepeatMusic(undefined)],
    ["the removed suggestion", (session: ImportSession) => session.removeSampleTrack(SUGGESTED)],
  ])("does not mark after the user changed %s", async (_name, change) => {
    const { session, chosenSongMarks } = await suggested();

    change(session);
    const created = await session.create("de");

    expect(chosenSongMarks.has(created.id)).toBe(false);
  });
});
