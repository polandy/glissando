import { describe, expect, it } from "vitest";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { chosenSongs, type ImportSessionPorts } from "./import-session";
import {
  choicesOf,
  pictureFile,
  sessionWith,
  withTwoPictures,
} from "./testing/import-session-fixtures";
import {
  heldDownload,
  holding,
  ONLINE,
  sampleMusicPorts,
  track,
  waitForChosen,
} from "./testing/sample-music-ports";

const FIRST = "before-the-world-awakens";
const SECOND = "morning-latitude";

const suggesting = (overrides: Partial<ImportSessionPorts>) =>
  withTwoPictures({ network: ONLINE, ...overrides });

const trackIds = (session: Awaited<ReturnType<typeof suggesting>>["session"]) =>
  chosenSongs(choicesOf(session)).map((song) => song.sample?.trackId);

async function heldSuggestion() {
  const download = heldDownload();
  const setup = await suggesting({ sampleMusic: sampleMusicPorts({ fetch: download.fetch }) });
  const opened = setup.session.openMusicStep();
  await download.started;
  return { ...setup, download, opened };
}

describe("SongSuggestion", () => {
  it("picks the song the library's slideshows use least", async () => {
    const store = new MemoryLibraryStore();
    const earlier = sessionWith(store, { sampleMusic: holding(FIRST), network: ONLINE });
    earlier.session.addPictures([pictureFile("one.jpg", "2025-07-01T10:00:00Z")]);
    await earlier.session.intake.settled();
    await earlier.session.openMusicStep();
    await earlier.session.create("de");
    const { session } = sessionWith(store, { sampleMusic: holding(SECOND), network: ONLINE });

    await session.openMusicStep();

    expect(trackIds(session)).toEqual([SECOND]);
  });

  it("offline, picks only among the songs on this device", async () => {
    const { session } = await withTwoPictures({ sampleMusic: holding("hold-the-frame") });

    await session.openMusicStep();

    expect(trackIds(session)).toEqual(["hold-the-frame"]);
  });

  it("says a song is being chosen until the suggestion has a row", async () => {
    const { session } = await suggesting({ sampleMusic: holding(FIRST) });

    const opened = session.openMusicStep();

    expect(choicesOf(session).suggesting).toBe(true);
    await opened;
    expect(choicesOf(session).suggesting).toBeUndefined();
  });

  it("aborts and removes the downloading suggestion when a file is added", async () => {
    const { session, download, opened } = await heldSuggestion();

    const added = session.addSongs([new File(["ID3 x"], "Mine.mp3", { type: "audio/mpeg" })]);
    download.failNetwork();
    await Promise.all([opened, added]);

    expect(download.aborted()).toBe(true);
    expect(chosenSongs(choicesOf(session)).map((song) => song.pickedName)).toEqual(["Mine.mp3"]);
    expect(choicesOf(session).songs).toHaveLength(1);
  });

  it("aborts and removes the downloading suggestion when another sample song is added", async () => {
    const download = heldDownload();
    const { session } = await suggesting({
      sampleMusic: sampleMusicPorts({
        fetch: download.fetch,
        hasMusic: (id) => Promise.resolve(id === "sample-hold-the-frame"),
        musicBlob: () => Promise.resolve(new Blob(["device copy"])),
      }),
    });
    const opened = session.openMusicStep();
    await download.started;

    await session.addSampleTrack(track);
    download.failNetwork();
    await opened;

    expect(download.aborted()).toBe(true);
    expect(trackIds(session)).toEqual(["hold-the-frame"]);
    expect(choicesOf(session).repeatMusic).toBeUndefined();
  });

  it("adds no suggestion when a song is added while it is still being chosen", async () => {
    const { session } = await suggesting({ sampleMusic: holding(FIRST, "hold-the-frame") });

    const opened = session.openMusicStep();
    await session.addSampleTrack(track);
    await opened;

    expect(trackIds(session)).toEqual(["hold-the-frame"]);
    expect(choicesOf(session).suggesting).toBeUndefined();
  });

  it("repeats only while the suggestion is the only song", async () => {
    const { session } = await suggesting({ sampleMusic: holding(FIRST) });
    await session.openMusicStep();
    expect(choicesOf(session).repeatMusic).toBe(true);

    await session.addSongs([new File(["ID3 x"], "Mine.mp3", { type: "audio/mpeg" })]);

    expect(trackIds(session)).toEqual([FIRST, undefined]);
    expect(choicesOf(session).repeatMusic).toBeUndefined();
  });

  it("keeps the repeat switch as the user set it", async () => {
    const { session } = await suggesting({ sampleMusic: holding(FIRST) });
    await session.openMusicStep();

    session.setRepeatMusic(undefined);

    expect((await session.create("de")).repeatMusic).toBeUndefined();
  });

  it("suggests again after the selection was discarded", async () => {
    const { session } = await suggesting({ sampleMusic: holding(FIRST) });
    await session.openMusicStep();
    await session.discard();

    const chosen = waitForChosen(session, FIRST);
    await session.openMusicStep();
    await chosen;

    expect(trackIds(session)).toEqual([FIRST]);
  });
});
