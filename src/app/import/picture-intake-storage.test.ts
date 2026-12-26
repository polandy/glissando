import { describe, expect, it } from "vitest";
import { storedFocus } from "../../library/focus-pass-fixtures";
import { MediaNotFoundError } from "../../library/library-store";
import {
  CREATED_AT,
  FACE,
  intakeWith,
  LoggingStore,
  pictureFile,
} from "./testing/intake-fixtures";

async function withTwoPictures() {
  const setup = intakeWith();
  setup.intake.addPictures([
    pictureFile("late.jpg", "2025-08-02T10:00:00Z"),
    pictureFile("early.jpg", "2025-07-01T10:00:00Z"),
  ]);
  await setup.intake.settled();
  return setup;
}

describe("PictureIntake, how it claims and stores its media", () => {
  it("claims files and Immich photos for one import before writing them, with their focus", async () => {
    const store = new LoggingStore();
    const { intake } = intakeWith(store);
    intake.addPictures([pictureFile("a.jpg", "2025-07-01T10:00:00Z")]);
    intake.addImmichPhotos([
      { id: "asset-1", fileName: "IMG_0001.HEIC", takenAt: "2025-06-01T10:00:00Z", size: null },
    ]);
    await intake.settled();

    expect(intake.pictures.state.pictures.map((picture) => picture.fileName)).toEqual([
      "IMG_0001.HEIC",
      "a.jpg",
    ]);
    expect(store.log).toEqual(["claim id-2", "picture id-2", "claim id-3", "picture id-3"]);
    expect(await store.pictureFocus(["id-3"])).toEqual(new Map([["id-3", storedFocus(FACE)]]));
  });

  it("spares the pictures of the running import from a clean-up", async () => {
    const { intake, store } = await withTwoPictures();
    const [first] = intake.pictures.state.pictures;

    await store.deleteUnreferencedMedia(CREATED_AT);

    expect(await (await store.pictureBlob(first?.id ?? "")).text()).toMatch(/display/);
  });

  it("discarding ends the import, so the next clean-up deletes its pictures", async () => {
    const { intake, store } = await withTwoPictures();
    const [first] = intake.pictures.state.pictures;

    await intake.discard();
    await store.deleteUnreferencedMedia(CREATED_AT);

    expect(
      await store.pictureBlob(first?.id ?? "").catch((error: unknown) => error),
    ).toBeInstanceOf(MediaNotFoundError);
  });

  it("starts a new import after a discard", async () => {
    const store = new LoggingStore();
    const { intake } = intakeWith(store);
    await intake.discard();
    intake.addPictures([pictureFile("a.jpg", "2025-07-01T10:00:00Z")]);
    await intake.settled();

    await intake.discard();

    expect(store.log.filter((entry) => entry.startsWith("end"))).toEqual(["end id-1", "end id-2"]);
  });
});
