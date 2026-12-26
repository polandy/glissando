import { describe, expect, it } from "vitest";
import { FakePictureChecker } from "../../culling/testing/fake-picture-checker";
import { MAX_VIDEO_EXCERPT_MS } from "../../library/own-video";
import { setPictureCaption, takeOutPictures } from "../../library/slideshow-edits";
import {
  arrival,
  createdFromTheFirst,
  fileNames,
  finish,
  heldImport,
  idOf,
  storedPictures,
  createSlideshow,
} from "./testing/held-import";
import { CREATED_AT, pictureFile } from "./testing/intake-fixtures";

const SCENES = [0x0f0f_0f0f_0f0f_0f0fn, 0xffff_0000_ffff_0000n, 0x00ff_ff00_00ff_ff00n] as const;

describe("RunningImports", () => {
  it("adds each later picture at its place by capture date", async () => {
    const setup = await createdFromTheFirst();
    expect(fileNames(await setup.read())).toEqual(["middle.jpg"]);

    await finish(setup);

    expect(fileNames(await setup.read())).toEqual(["early.jpg", "middle.jpg", "late.jpg"]);
    expect(setup.toasts).toEqual(["ready 3"]);
    expect(setup.errors).toEqual([]);
  });

  it("hands over the refused videos with their reasons and counts the clips cut", async () => {
    const setup = await createdFromTheFirst();
    setup.intake.addPictures([new File(["clip"], "clip.mp4", { type: "video/mp4" })]);
    const video = { mediaId: "v", startMs: 0, endMs: 1000, sourceMs: MAX_VIDEO_EXCERPT_MS + 1 };
    await setup.store.updateSlideshowWith(setup.created.id, (slideshow) => ({
      ...slideshow,
      pictures: slideshow.pictures.map((picture) => ({ ...picture, video })),
    }));

    await finish(setup);

    expect(setup.skippedFiles.videosOf(setup.created.id)).toEqual({
      refused: [{ fileName: "clip.mp4", reason: "videoUnplayable" }],
      longCount: 1,
      maxVideoBytes: setup.intake.maxVideoBytes,
    });
  });

  it("tells nobody the slideshow is ready where that is said already", async () => {
    const setup = heldImport([]);
    setup.intake.addPictures([pictureFile("only.jpg", "2025-07-02T10:00:00Z")]);
    await storedPictures(setup.intake, 1);
    const created = await createSlideshow(setup.store, setup.intake);

    await setup.running.start(created, setup.intake, () => true);

    expect(setup.log).toContain("clean up");
    expect(setup.toasts).toEqual([]);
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
    setup.intake.addPictures([
      ...SCENES.flatMap((_, scene) => [
        pictureFile(`blurrier${scene}.jpg`, `2025-07-0${scene + 1}T14:02:10Z`),
        pictureFile(`sharper${scene}.jpg`, `2025-07-0${scene + 1}T14:02:11Z`),
      ]),
      pictureFile("last.jpg", "2025-07-09T10:00:00Z"),
    ]);
    await storedPictures(setup.intake, SCENES.length * 2);
    const created = await createSlideshow(setup.store, setup.intake);
    const ended = setup.running.start(created, setup.intake);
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
    setup.intake.addPictures([
      pictureFile("blurred.jpg", "2025-07-01T10:00:00Z"),
      ...["s1.jpg", "s2.jpg", "s3.jpg", "s4.jpg", "s5.jpg"].map((name, at) =>
        pictureFile(name, `2025-07-01T1${at + 1}:00:00Z`),
      ),
      pictureFile("sharp.jpg", "2025-07-02T10:00:00Z"),
    ]);
    await storedPictures(setup.intake, 6);
    const created = await createSlideshow(setup.store, setup.intake);
    const ended = setup.running.start(created, setup.intake);
    const others = created.pictures.filter(({ fileName }) => fileName !== "blurred.jpg");
    const sharp = arrival(setup.running, created, "sharp.jpg");
    checker.hold();
    setup.release("sharp.jpg");
    const sharpId = await sharp;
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

    expect(setup.intake.pictures.state.pictures).toEqual([]);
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
