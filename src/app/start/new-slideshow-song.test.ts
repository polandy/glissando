import { describe, expect, it } from "vitest";
import { buildStoredSlideshow } from "../../compose";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import {
  heldDownload,
  holding,
  ONLINE,
  sampleMusicPorts,
} from "../import/testing/sample-music-ports";
import { SERVER_HOME } from "../import/import-session-types";
import { deviceSongStorage } from "../music-editor/song-intake";
import { createStorageChosenSongMarks } from "../sample-music/chosen-song-marks";
import type { SampleSongPickPorts } from "../sample-music/sample-song-pick";
import { createMemoryStorage } from "../testing/memory-storage";
import { NewSlideshowSongs } from "./new-slideshow-song";

const ID = "show";
const FIRST = "before-the-world-awakens";
const SONG_ID = `sample-${FIRST}`;

const PICTURE = {
  id: "a",
  capturedAt: "2026-07-01T10:00:00Z",
  width: 3,
  height: 2,
  fileName: "a.jpg",
  colours: { veil: "#404040", accent: "#C0C0C0" },
};

const NEW_SLIDESHOW = buildStoredSlideshow({
  id: ID,
  createdAt: "2026-12-25T10:00:00Z",
  pictures: [PICTURE],
  songs: [],
  locale: "en",
});

async function setUp(sampleMusic: SampleSongPickPorts | undefined) {
  const store = new MemoryLibraryStore();
  await store.saveSlideshow(NEW_SLIDESHOW);
  const server = new MemoryLibraryStore();
  const uploads: string[] = [];
  let serverAnalyses = 0;
  const marks = createStorageChosenSongMarks(createMemoryStorage(), () => {});
  const logged: unknown[] = [];
  let analyses = 0;
  let claims = 0;
  const songs = new NewSlideshowSongs({
    store,
    ...(sampleMusic === undefined ? {} : { sampleMusic }),
    network: ONLINE,
    storage: deviceSongStorage({
      store,
      newId: () => `claim-${(claims += 1)}`,
      now: () => new Date("2026-12-25T10:00:00Z"),
    }),
    marks,
    added: () => (analyses += 1),
    server: {
      store: server,
      storage: {
        storeSample: (audio) => {
          uploads.push(audio.name);
          return Promise.resolve({ id: "uploaded", release: () => Promise.resolve() });
        },
      },
      added: () => (serverAnalyses += 1),
    },
    log: (error) => void logged.push(error),
  });
  const coming: boolean[] = [];
  songs.subscribe(() => coming.push(songs.isComing(ID)));
  return {
    songs,
    store,
    server,
    uploads,
    marks,
    logged,
    coming,
    analyses: () => analyses,
    serverAnalyses: () => serverAnalyses,
  };
}

/** A device holding the rule's first song, whose audio is read once released. */
function heldSong() {
  const asked = Promise.withResolvers<undefined>();
  const read = Promise.withResolvers<Blob>();
  const sampleMusic = sampleMusicPorts({
    ...holding(FIRST),
    musicBlob: () => {
      asked.resolve(undefined);
      return read.promise;
    },
  });
  return {
    sampleMusic,
    asked: asked.promise,
    release: () => read.resolve(new Blob(["device copy"], { type: "audio/mpeg" })),
  };
}

const songIds = async (store: MemoryLibraryStore) =>
  (await store.getSlideshow(ID)).songs.map((song) => song.id);

describe("the song of a new slideshow", () => {
  it("adds the fetched song with repeat and the mark to a new slideshow", async () => {
    const { songs, store, marks, coming, analyses } = await setUp(holding(FIRST));

    await songs.choose(ID);

    const slideshow = await store.getSlideshow(ID);
    expect(slideshow.songs).toEqual([
      {
        id: SONG_ID,
        fileName: "Before the World Awakens.mp3",
        durationMs: expect.any(Number),
        mimeType: "audio/mpeg",
        sampleTrack: FIRST,
      },
    ]);
    expect(slideshow.repeatMusic).toBe(true);
    expect(marks.has(ID)).toBe(true);
    expect(coming).toEqual([false, true, false]);
    expect(analyses()).toBe(1);
  });

  it("gives a slideshow on the Glissando server its song there, with the mark", async () => {
    const { songs, store, server, uploads, marks, analyses, serverAnalyses } = await setUp(
      holding(FIRST),
    );
    await server.saveSlideshow(NEW_SLIDESHOW);

    await songs.choose(ID, SERVER_HOME);

    expect(uploads).toEqual(["Before the World Awakens.mp3"]);
    expect((await server.getSlideshow(ID)).songs.map((song) => song.id)).toEqual(["uploaded"]);
    expect((await server.getSlideshow(ID)).repeatMusic).toBe(true);
    expect(marks.has(ID)).toBe(true);
    expect(serverAnalyses()).toBe(1);
    expect(await songIds(store)).toEqual([]);
    expect(analyses()).toBe(0);
  });

  it("hands the song to an open screen as an edit of what it shows", async () => {
    const { songs, store } = await setUp(holding(FIRST));
    const shown = await store.getSlideshow(ID);
    const edited: StoredSlideshow[] = [];
    songs.follow(ID, (edit) => edited.push(edit(shown)));

    await songs.choose(ID);

    expect(edited.map((slideshow) => slideshow.songs.map((song) => song.id))).toEqual([[SONG_ID]]);
  });

  it("tells the edit to a screen that opens while the song is being stored", async () => {
    const { songs, store } = await setUp(holding(FIRST));
    const shown = await store.getSlideshow(ID);
    const edited: StoredSlideshow[] = [];
    const asked = Promise.withResolvers<undefined>();
    const release = Promise.withResolvers<undefined>();
    const update = store.updateSlideshowWith.bind(store);
    store.updateSlideshowWith = async (id, edit) => {
      asked.resolve(undefined);
      await release.promise;
      return update(id, edit);
    };
    const chosen = songs.choose(ID);
    await asked.promise;

    songs.follow(ID, (edit) => edited.push(edit(shown)));
    release.resolve(undefined);
    await chosen;

    expect(edited.map((slideshow) => slideshow.songs.map((song) => song.id))).toEqual([[SONG_ID]]);
  });

  it("drops the song when the user touched the music meanwhile", async () => {
    const held = heldSong();
    const { songs, store, marks, coming } = await setUp(held.sampleMusic);
    const chosen = songs.choose(ID);
    await held.asked;

    marks.remove(ID);
    expect(songs.isComing(ID)).toBe(false);
    held.release();
    await chosen;

    expect(await songIds(store)).toEqual([]);
    expect(marks.has(ID)).toBe(false);
    expect(coming.at(-1)).toBe(false);
  });

  it("cancels the download when the user touched the music meanwhile", async () => {
    const download = heldDownload();
    const { songs, marks, store } = await setUp(sampleMusicPorts({ fetch: download.fetch }));
    const chosen = songs.choose(ID);
    await download.started;

    marks.remove(ID);
    download.failNetwork();
    await chosen;

    expect(download.aborted()).toBe(true);
    expect(await songIds(store)).toEqual([]);
  });

  it("adds nothing and says nothing when the fetch fails", async () => {
    const { songs, store, marks, logged, coming } = await setUp(
      sampleMusicPorts({ fetch: () => Promise.reject(new Error("network down")) }),
    );

    await songs.choose(ID);

    expect(await songIds(store)).toEqual([]);
    expect(marks.has(ID)).toBe(false);
    expect(coming).toEqual([false, true, false]);
    expect(logged).toHaveLength(1);
  });

  it("does nothing without sample music", async () => {
    const { songs, store, marks, coming } = await setUp(undefined);

    await songs.choose(ID);

    expect(await songIds(store)).toEqual([]);
    expect(marks.has(ID)).toBe(false);
    expect(coming).toEqual([false]);
  });

  it("adds nothing and leaves no mark when another window gave it music", async () => {
    const held = heldSong();
    const { songs, store, marks } = await setUp(held.sampleMusic);
    const chosen = songs.choose(ID);
    await held.asked;

    const theirs = { id: "own", fileName: "own.mp3", durationMs: 1000, mimeType: "audio/mpeg" };
    await store.updateSlideshowWith(ID, (slideshow) => ({ ...slideshow, songs: [theirs] }));
    held.release();
    await chosen;

    expect(await songIds(store)).toEqual(["own"]);
    expect(marks.has(ID)).toBe(false);
  });

  it("leaves no mark on a slideshow deleted meanwhile", async () => {
    const held = heldSong();
    const { songs, store, marks, logged } = await setUp(held.sampleMusic);
    const chosen = songs.choose(ID);
    await held.asked;

    await store.deleteSlideshow(ID);
    held.release();
    await chosen;

    expect(marks.has(ID)).toBe(false);
    expect(logged).toEqual([]);
  });
});
