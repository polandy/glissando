import { describe, expect, it } from "vitest";
import { FakePictureChecker } from "../../culling/testing/fake-picture-checker";
import { setPictureCaption, takeOutPictures } from "../../library/slideshow-edits";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import type { ImportSession } from "./import-session";
import { RunningImports } from "./running-imports";
import { SetAsideHandover } from "./set-aside-handover";
import { SkippedFilesHandover } from "./skipped-files-handover";
import { CREATED_AT, pictureFile, sessionWith } from "./testing/import-session-fixtures";

const SCENES = [0x0f0f_0f0f_0f0f_0f0fn, 0xffff_0000_ffff_0000n, 0x00ff_ff00_00ff_ff00n] as const;

/** Resolves once `count` pictures are stored. */
const storedPictures = (session: ImportSession, count: number): Promise<void> =>
  new Promise((resolve) => {
    session.pictures.subscribe(({ pictures }) => {
      if (pictures.length >= count) resolve();
    });
  });

/** An import whose files named `held` wait to be decoded until released. */
function heldImport(held: readonly string[], checker = new FakePictureChecker()) {
  const store = new MemoryLibraryStore();
  const gates = new Map(held.map((name) => [name, Promise.withResolvers<undefined>()]));
  const { session } = sessionWith(store, {
    checker,
    decode: async (file) => {
      await gates.get(file.name)?.promise;
      const blob = (kind: string) => new Blob([`${kind} ${file.name}`]);
      return { width: 300, height: 200, display: blob("display"), thumbnail: blob("thumbnail") };
    },
  });
  const errors: unknown[] = [];
  const toasts: string[] = [];
  const log: string[] = [];
  const reportError = (error: unknown) => errors.push(error);
  const setAside = new SetAsideHandover({
    store,
    newId: () => "set-aside-claim",
    now: () => CREATED_AT,
    reportError,
  });
  const skippedFiles = new SkippedFilesHandover();
  const running = new RunningImports({
    store,
    setAside,
    skippedFiles,
    automaticTitle: (slideshow) => Promise.resolve(`${slideshow.pictures.length} automatic`),
    toaster: { show: ({ text }) => toasts.push(text) },
    readyText: (count) => `ready ${count}`,
    focusPass: { start: () => log.push("focus") },
    deleteAbandonedMedia: () => log.push("clean up"),
    reportError,
  });
  const release = (name: string) => gates.get(name)?.resolve(undefined);
  return { store, session, running, setAside, skippedFiles, errors, toasts, log, release };
}

const fileNames = (slideshow: StoredSlideshow) =>
  slideshow.pictures.map(({ fileName }) => fileName);

const idOf = (slideshow: StoredSlideshow, name: string) =>
  slideshow.pictures.find(({ fileName }) => fileName === name)?.id ?? "";

/** The id of the picture called `name`, once it joins the slideshow. */
const arrival = (running: RunningImports, created: StoredSlideshow, name: string) =>
  new Promise<string>((resolve) => {
    running.follow(created.id, (edit) => {
      const id = idOf(edit(created), name);
      if (id !== "") resolve(id);
    });
  });

/** A slideshow created from the first of three pictures, the last two still held. */
async function createdFromTheFirst() {
  const setup = heldImport(["early.jpg", "late.jpg"]);
  setup.session.addPictures([
    pictureFile("middle.jpg", "2025-07-02T10:00:00Z"),
    pictureFile("early.jpg", "2025-07-01T10:00:00Z"),
    pictureFile("late.jpg", "2025-07-03T10:00:00Z"),
  ]);
  await storedPictures(setup.session, 1);
  const created = await setup.session.create("en");
  const ended = setup.running.start(created, setup.session.intake);
  const read = () => setup.store.getSlideshow(created.id);
  return { ...setup, created, ended, read };
}

type Created = Awaited<ReturnType<typeof createdFromTheFirst>>;

async function finish({ release, ended }: Pick<Created, "release" | "ended">): Promise<void> {
  release("early.jpg");
  release("late.jpg");
  await ended;
}

describe("RunningImports", () => {
  it("adds each later picture at its place by capture date", async () => {
    const setup = await createdFromTheFirst();
    expect(fileNames(await setup.read())).toEqual(["middle.jpg"]);

    await finish(setup);

    expect(fileNames(await setup.read())).toEqual(["early.jpg", "middle.jpg", "late.jpg"]);
    expect(setup.toasts).toEqual(["ready 3"]);
    expect(setup.errors).toEqual([]);
  });

  it("adds at the end once the order is the user's", async () => {
    const setup = await createdFromTheFirst();
    await setup.store.updateSlideshowWith(setup.created.id, (current) => ({
      ...current,
      ownOrder: true,
    }));

    await finish(setup);

    expect(fileNames(await setup.read())).toEqual(["middle.jpg", "early.jpg", "late.jpg"]);
  });

  it("keeps a picture out that the user removed meanwhile", async () => {
    const setup = await createdFromTheFirst();
    const early = arrival(setup.running, setup.created, "early.jpg");
    setup.release("early.jpg");
    const earlyId = await early;
    await setup.running.added(setup.created.id);
    await setup.store.updateSlideshowWith(setup.created.id, (current) =>
      takeOutPictures(current, [earlyId]),
    );

    await finish(setup);

    expect(fileNames(await setup.read())).toEqual(["middle.jpg", "late.jpg"]);
  });

  it("counts every chosen picture, a duplicate and an unreadable one included, up to the end", async () => {
    const setup = await createdFromTheFirst();
    const seen: (string | null)[] = [];
    setup.running.subscribe(() => {
      const progress = setup.running.stateOf(setup.created.id).progress;
      seen.push(progress === null ? null : `${progress.done}/${progress.count}`);
    });

    await finish(setup);

    expect(seen[0]).toBe("1/3");
    expect(seen).toContain("3/3");
    expect(seen.at(-1)).toBeNull();
  });

  it("sets pictures aside at the end, but never one the user touched", async () => {
    const checker = new FakePictureChecker(
      Object.fromEntries(
        SCENES.flatMap((hash, scene) => [
          [`thumbnail blurrier${scene}.jpg`, { sharpness: 200, hash }],
          [`thumbnail sharper${scene}.jpg`, { sharpness: 400, hash }],
        ]),
      ),
    );
    const setup = heldImport(["last.jpg"], checker);
    setup.session.addPictures([
      ...SCENES.flatMap((_, scene) => [
        pictureFile(`blurrier${scene}.jpg`, `2025-07-0${scene + 1}T14:02:10Z`),
        pictureFile(`sharper${scene}.jpg`, `2025-07-0${scene + 1}T14:02:11Z`),
      ]),
      pictureFile("last.jpg", "2025-07-09T10:00:00Z"),
    ]);
    await storedPictures(setup.session, SCENES.length * 2);
    const created = await setup.session.create("en");
    const ended = setup.running.start(created, setup.session.intake);
    await setup.store.updateSlideshowWith(created.id, (current) =>
      setPictureCaption(current, idOf(created, "blurrier0.jpg"), "Am See"),
    );
    setup.running.touched(created.id, [idOf(created, "blurrier1.jpg")]);

    setup.release("last.jpg");
    await ended;

    expect(fileNames(await setup.store.getSlideshow(created.id))).toEqual([
      "blurrier0.jpg",
      "sharper0.jpg",
      "blurrier1.jpg",
      "sharper1.jpg",
      "sharper2.jpg",
      "last.jpg",
    ]);
    const groups = setup.setAside.groupsOf(created.id);
    expect(groups.flatMap(({ pictures }) => pictures.map(({ fileName }) => fileName))).toEqual([
      "blurrier2.jpg",
    ]);
    expect(setup.toasts).toEqual(["ready 6"]);
  });

  it("sets nothing aside when that would leave the slideshow without a picture", async () => {
    const checker = new FakePictureChecker({
      "thumbnail blurred.jpg": { sharpness: 1, hash: SCENES[0] },
    });
    const setup = heldImport(["sharp.jpg"], checker);
    setup.session.addPictures([
      pictureFile("blurred.jpg", "2025-07-01T10:00:00Z"),
      ...["s1.jpg", "s2.jpg", "s3.jpg", "s4.jpg", "s5.jpg"].map((name, at) =>
        pictureFile(name, `2025-07-01T1${at + 1}:00:00Z`),
      ),
      pictureFile("sharp.jpg", "2025-07-02T10:00:00Z"),
    ]);
    await storedPictures(setup.session, 6);
    const created = await setup.session.create("en");
    const ended = setup.running.start(created, setup.session.intake);
    const others = created.pictures.filter(({ fileName }) => fileName !== "blurred.jpg");
    const sharp = arrival(setup.running, created, "sharp.jpg");
    checker.hold();
    setup.release("sharp.jpg");
    const sharpId = await sharp;
    await setup.running.added(created.id);
    await setup.store.updateSlideshowWith(created.id, (current) =>
      takeOutPictures(current, [...others.map(({ id }) => id), sharpId]),
    );
    checker.release();
    await ended;

    expect(fileNames(await setup.store.getSlideshow(created.id))).toEqual(["blurred.jpg"]);
    expect(setup.setAside.groupsOf(created.id)).toEqual([]);
  });

  it("replaces the automatic title at the end unless the user renamed it", async () => {
    const automatic = await createdFromTheFirst();
    await finish(automatic);
    expect((await automatic.read()).title).toBe("3 automatic");

    const renamed = await createdFromTheFirst();
    await renamed.store.updateSlideshowWith(renamed.created.id, (current) => ({
      ...current,
      title: "Am See",
    }));
    await finish(renamed);
    expect((await renamed.read()).title).toBe("Am See");
  });

  it("stops on request and keeps what is in", async () => {
    const setup = await createdFromTheFirst();
    setup.running.stop(setup.created.id);

    await finish(setup);

    expect(fileNames(await setup.read())).toEqual(["middle.jpg"]);
    expect(setup.toasts).toEqual(["ready 1"]);
    expect(setup.running.busy).toBe(false);
  });

  it("reports a full storage and keeps what is in", async () => {
    const setup = await createdFromTheFirst();
    setup.store.putPicture = () => Promise.reject(new DOMException("full", "QuotaExceededError"));

    await finish(setup);

    expect(fileNames(await setup.read())).toEqual(["middle.jpg"]);
    expect(setup.running.stateOf(setup.created.id)).toEqual({ progress: null, storageFull: 1 });
    expect(setup.toasts).toEqual(["ready 1"]);
    setup.running.dismissStorageFull(setup.created.id);
    expect(setup.running.stateOf(setup.created.id).storageFull).toBeNull();
  });

  it("stops when its slideshow is deleted", async () => {
    const setup = await createdFromTheFirst();
    await setup.store.deleteSlideshow(setup.created.id);
    await setup.running.forget(setup.created.id);

    await finish(setup);

    expect(setup.session.pictures.state.pictures).toEqual([]);
    expect(setup.running.busy).toBe(false);
    expect(setup.toasts).toEqual([]);
    expect(setup.errors).toEqual([]);
    expect(await setup.store.listSlideshows()).toEqual([]);
  });

  it("stops quietly when its slideshow was deleted in another tab", async () => {
    const setup = await createdFromTheFirst();
    await setup.store.deleteSlideshow(setup.created.id);

    await finish(setup);
    expect(setup.running.busy).toBe(false);
    expect(setup.toasts).toEqual([]);
    expect(setup.errors).toEqual([]);
  });

  it("spares the pictures from the clean-up until the slideshow uses them, then looks for their focus", async () => {
    const setup = await createdFromTheFirst();
    await setup.store.deleteUnreferencedMedia(CREATED_AT);

    await finish(setup);

    expect(setup.log).toContain("focus");
    expect(setup.log.at(-1)).toBe("clean up");
    for (const { id } of (await setup.read()).pictures) {
      expect((await setup.store.pictureBlob(id)).size).toBeGreaterThan(0);
    }
  });
});
