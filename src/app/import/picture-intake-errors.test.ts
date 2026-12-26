import { describe, expect, it } from "vitest";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { PictureImportFailedError } from "../../import/picture-import";
import { intakeWith, pictureFile } from "./testing/intake-fixtures";

describe("PictureIntake, reporting a failed import", () => {
  it("logs a failed import without reporting it again, as the screen shows it", async () => {
    const store = new MemoryLibraryStore();
    const failure = new Error("disk on fire");
    store.putPicture = () => Promise.reject(failure);
    const { intake, errors, logged } = intakeWith(store);

    intake.addPictures([pictureFile("a.jpg", "2025-07-01T10:00:00Z")]);
    await intake.settled().catch(() => undefined);
    await intake.reported();

    expect(intake.pictures.state.failed).toBe(true);
    expect(logged).toEqual([new PictureImportFailedError(failure)]);
    expect(errors).toEqual([]);
  });

  it("logs a failed import once, however often pictures were added", async () => {
    const store = new MemoryLibraryStore();
    store.putPicture = () => Promise.reject(new Error("disk on fire"));
    const { intake, logged } = intakeWith(store);

    intake.addPictures([pictureFile("a.jpg", "2025-07-01T10:00:00Z")]);
    intake.addPictures([pictureFile("b.jpg", "2025-07-01T10:00:00Z")]);
    intake.addPictures([pictureFile("c.jpg", "2025-07-01T10:00:00Z")]);
    await intake.settled().catch(() => undefined);
    await intake.reported();

    expect(intake.pictures.state.failed).toBe(true);
    expect(logged).toHaveLength(1);
  });

  it("reports an unexpected error that no screen shows: one of a picture cancelled in flight", async () => {
    const failure = new Error("disk on fire");
    let failing = true;
    const store = new MemoryLibraryStore();
    const putPicture = store.putPicture.bind(store);
    store.putPicture = (id, blobs) => (failing ? Promise.reject(failure) : putPicture(id, blobs));
    const held = Promise.withResolvers<undefined>();
    const { intake, errors, logged } = intakeWith(store, {
      decode: async (file) => {
        await held.promise;
        return { width: 300, height: 200, display: new Blob([file.name]), thumbnail: new Blob([]) };
      },
    });

    intake.addPictures([pictureFile("a.jpg", "2025-07-01T10:00:00Z")]);
    intake.pictures.cancel();
    held.resolve(undefined);
    await intake.settled().catch(() => undefined);
    failing = false;
    await intake.reported();

    expect(intake.pictures.state.failed).toBe(false);
    expect(errors).toEqual([failure]);
    expect(logged).toEqual([]);
  });
});
