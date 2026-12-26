import { describe, expect, it } from "vitest";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { immichPhoto, intakeWith } from "./testing/intake-fixtures";
import { deferredColours } from "./testing/deferred-colours";

const PHOTO = immichPhoto("asset-1", "2025-07-01T10:00:00Z");

function linkingIntake() {
  const deferred = deferredColours();
  const setup = intakeWith(new MemoryLibraryStore(), { immichColours: deferred.colours });
  const link = (photo = PHOTO) => void setup.intake.linkImmichPhotos([photo]);
  return { ...setup, link, deferred };
}

const ids = (intake: ReturnType<typeof linkingIntake>["intake"]) =>
  intake.pictures.state.pictures.map(({ id }) => id);

describe("PictureIntake, linking Immich photos for a server slideshow", () => {
  it("has the photos once the link landed", async () => {
    const { intake, link, deferred } = linkingIntake();

    link();
    (await deferred.asked(PHOTO.id)).resolve();
    await intake.linked();

    expect(ids(intake)).toEqual(["asset-1"]);
  });

  it("links a photo whose thumbnail cannot be read, logs the failure and does not report it", async () => {
    const { intake, link, deferred, errors, logged } = linkingIntake();
    const failure = new Error("thumbnail unreadable");

    link();
    (await deferred.asked(PHOTO.id)).reject(failure);
    await intake.linked();
    await intake.reported();

    expect(ids(intake)).toEqual(["asset-1"]);
    expect(logged).toEqual([failure]);
    expect(errors).toEqual([]);
  });

  it("takes a photo picked twice in overlapping links once", async () => {
    const { intake, link, deferred } = linkingIntake();

    link();
    link();
    // Every read is answered, so a second link reading at the same time would land its photo too.
    deferred.answerAll();
    await intake.linked();

    expect(ids(intake)).toEqual(["asset-1"]);
    expect(intake.pictures.state.skipped).toEqual([
      { fileName: "asset-1.jpg", reason: "chosenTwice" },
    ]);
  });

  it("drops a link's late result when the import is discarded", async () => {
    const { intake, link, deferred } = linkingIntake();

    link();
    const read = await deferred.asked(PHOTO.id);
    const discarded = intake.discard();
    read.resolve();
    await intake.linked();
    await discarded;

    expect(ids(intake)).toEqual([]);
  });

  it("links the next pick although the one before it had an unreadable thumbnail", async () => {
    const { intake, link, deferred } = linkingIntake();
    const other = immichPhoto("asset-2", "2025-07-02T10:00:00Z");

    link();
    link(other);
    (await deferred.asked(PHOTO.id)).reject(new Error("unreadable"));
    (await deferred.asked(other.id)).resolve();
    await intake.linked();

    expect(ids(intake)).toEqual(["asset-1", "asset-2"]);
  });
});
