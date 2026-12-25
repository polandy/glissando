import { expect, it } from "vitest";
import { pictureFile, sessionWith } from "./testing/import-session-fixtures";

it("creates with the pictures stored so far while the import runs", async () => {
  const gate = Promise.withResolvers<undefined>();
  const { session, store } = sessionWith(undefined, {
    decode: async (file) => {
      if (file.name === "second.jpg") await gate.promise;
      const blob = new Blob([file.name]);
      return { width: 300, height: 200, display: blob, thumbnail: blob };
    },
  });
  const firstStored = new Promise<void>((resolve) => {
    session.pictures.subscribe(({ pictures }) => {
      if (pictures.length === 1) resolve();
    });
  });
  session.addPictures([
    pictureFile("first.jpg", "2025-07-01T10:00:00Z"),
    pictureFile("second.jpg", "2025-07-02T10:00:00Z"),
  ]);
  await firstStored;

  const created = await session.create("en");

  expect(session.running).toBe(session.intake);
  expect((await store.getSlideshow(created.id)).pictures.map(({ fileName }) => fileName)).toEqual([
    "first.jpg",
  ]);
  gate.resolve(undefined);
  await session.intake.settled();
  expect(session.pictures.state.pictures).toHaveLength(2);
});
