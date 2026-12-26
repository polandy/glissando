import { describe, expect, it } from "vitest";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { appleLossless, intakeWith, mp3 } from "./testing/song-intake-fixtures";
import { deviceSongStorage, serverSongStorage } from "./song-intake";

describe("SongIntake", () => {
  it("stores every picked song and appends them to the playlist in the order picked", async () => {
    const { intake, editor } = intakeWith();

    await intake.add([mp3("Morning Drive.mp3"), mp3("Low Tide.mp3")]);

    expect(editor.added).toEqual([
      [
        {
          id: "song-1",
          fileName: "Morning Drive.mp3",
          durationMs: 180_000,
          mimeType: "audio/mpeg",
        },
      ],
      [{ id: "song-2", fileName: "Low Tide.mp3", durationMs: 180_000, mimeType: "audio/mpeg" }],
    ]);
  });

  it("shows every picked song as pending until it is in the playlist", async () => {
    const { intake, shown } = intakeWith();

    await intake.add([mp3("Morning Drive.mp3"), mp3("Low Tide.mp3")]);

    expect(shown[0]?.map(({ pickedName, kind }) => `${pickedName} ${kind}`)).toEqual([
      "Morning Drive.mp3 reading",
      "Low Tide.mp3 reading",
    ]);
    expect(shown.at(-1)).toEqual([]);
  });

  it("shows how far a song's FLAC copy is, and adds the copy", async () => {
    const { intake, editor, shown } = intakeWith();
    const alac = appleLossless();

    await intake.add([alac]);

    expect(shown.flat()).toContainEqual(
      expect.objectContaining({ kind: "converting", pickedName: "Lanterns.m4a", progress: 0.5 }),
    );
    expect(editor.added[0]?.[0]?.fileName).toBe("Lanterns.flac");
  });

  it("keeps an unusable file as a pending row naming it, adding nothing, until dismissed", async () => {
    const { intake, editor, shown } = intakeWith();

    await intake.add([new File(["ID3 x"], "Concert.broken")]);

    const row = shown.at(-1)?.[0];
    expect(row).toEqual(
      expect.objectContaining({
        kind: "unusable",
        pickedName: "Concert.broken",
        reason: "unreadable",
      }),
    );
    expect(editor.added).toEqual([]);
    intake.dismiss(row?.key ?? -1);
    expect(shown.at(-1)).toEqual([]);
  });

  it("refuses a text file without asking the browser, which may never answer", async () => {
    const { intake, shown } = intakeWith({ probeMusic: () => new Promise(() => {}) });

    await intake.add([new File(["not a picture\n"], "Concert.mp3")]);

    expect(shown.at(-1)).toEqual([
      expect.objectContaining({ kind: "unusable", reason: "unreadable" }),
    ]);
  });

  it("spares a song's media until the editor has stored the playlist with it", async () => {
    const { intake, editor, log } = intakeWith({}, { holding: true });

    const adding = intake.add([mp3("Morning Drive.mp3")]);
    await editor.whenAdded;
    expect(log).not.toContain("release song-1");
    editor.store();
    await adding;

    expect(log).toEqual([
      "store Morning Drive.mp3 as song-1",
      "add song-1",
      "stored",
      "release song-1",
    ]);
  });

  it("releases a stored song's media when the editor fails to add it, and reports the failure", async () => {
    const failure = new Error("editor gone");
    const { intake, log, errors } = intakeWith({
      editor: {
        addSongs: () => {
          throw failure;
        },
        settled: () => Promise.resolve(),
      },
    });

    await intake.add([mp3("Morning Drive.mp3")]);

    expect(errors).toEqual([failure]);
    expect(log).toEqual(["store Morning Drive.mp3 as song-1", "release song-1"]);
  });

  it("reports a song that could not be stored and drops its pending row", async () => {
    const failure = new Error("disk full");
    const { intake, editor, errors, shown } = intakeWith({
      storage: {
        store: () => Promise.reject(failure),
        storeSample: () => Promise.reject(failure),
      },
    });

    await intake.add([mp3("Morning Drive.mp3")]);

    expect(errors).toEqual([failure]);
    expect(editor.added).toEqual([]);
    expect(shown.at(-1)).toEqual([]);
  });

  it("cancels a conversion when disposed, adding nothing", async () => {
    const { intake, editor, errors } = intakeWith({
      convertMusic: (_file, _onProgress, signal) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener("abort", () => reject(signal.reason)),
        ),
    });
    const alac = appleLossless();

    const adding = intake.add([alac, mp3("Low Tide.mp3")]);
    intake.dispose();
    await adding;

    expect(editor.added).toEqual([]);
    expect(errors).toEqual([]);
  });

  it("adds no song whose upload finishes after leaving, and releases its media", async () => {
    const log: string[] = [];
    let finishUpload = (): void => undefined;
    const uploaded = new Promise<void>((resolve) => {
      finishUpload = resolve;
    });
    let uploading = (): void => undefined;
    const started = new Promise<void>((resolve) => {
      uploading = resolve;
    });
    const { intake, editor, errors } = intakeWith({
      storage: {
        store: async () => {
          uploading();
          await uploaded;
          return { id: "song-1", release: () => Promise.resolve(void log.push("release song-1")) };
        },
        storeSample: () => Promise.reject(new Error("no sample in this case")),
      },
    });

    const adding = intake.add([mp3("Morning Drive.mp3")]);
    await started;
    intake.dispose();
    finishUpload();
    await adding;

    expect(log).toEqual(["release song-1"]);
    expect(editor.added).toEqual([]);
    expect(errors).toEqual([]);
  });
});

describe("deviceSongStorage", () => {
  it("claims the song's media before storing its audio, and releases the claim", async () => {
    const store = new MemoryLibraryStore();
    const claims: string[] = [];
    let ids = 0;
    const storage = deviceSongStorage({
      store: {
        claimMedia: (claimId, _at, mediaId) => {
          claims.push(`claim ${claimId} ${mediaId}`);
          return Promise.resolve();
        },
        releaseClaim: (claimId) => {
          claims.push(`release ${claimId}`);
          return Promise.resolve();
        },
        putMusic: (id, blob) => store.putMusic(id, blob),
      },
      newId: () => `id-${(ids += 1)}`,
      now: () => new Date("2026-10-11T12:00:00Z"),
    });

    const stored = await storage.store(mp3("Morning Drive.mp3"));
    await stored.release();

    expect(stored.id).toBe("id-1");
    expect(await (await store.musicBlob("id-1")).text()).toBe("ID3 tune");
    expect(claims).toEqual(["claim id-2 id-1", "release id-2"]);
  });
});

describe("serverSongStorage", () => {
  it("uploads the song's audio and takes the server's id for it", async () => {
    const uploads: string[] = [];
    const storage = serverSongStorage({
      uploadMusic: async (audio, mimeType) => {
        uploads.push(`${await audio.text()} ${mimeType}`);
        return "music-7";
      },
    });

    const stored = await storage.store(mp3("Morning Drive.mp3"));
    await stored.release();

    expect(stored.id).toBe("music-7");
    expect(uploads).toEqual(["ID3 tune audio/mpeg"]);
  });
});
