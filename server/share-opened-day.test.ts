import { describe, expect, it } from "vitest";
import { libraryHarness } from "./testing/library-harness";
import { shareOf, sharedLibrary } from "./testing/shared-library";
import { tvHarness } from "./tv/testing/tv-routes-harness";

const HOUR_MS = 3_600_000;
const HOUR_SECONDS = 3600;
const FIRST_DAY = Date.UTC(2026, 9, 1);
const NEXT_DAY = Date.UTC(2026, 9, 2);

describe("the day a share link was last opened", () => {
  it("is the UTC day of the last answered document, without the time", () => {
    const { library, id, token } = sharedLibrary();
    const openAfter = (milliseconds: number) => {
      library.advanceClock(milliseconds);
      expect(library.send("GET", `/api/share/${token}`).status).toBe(200);
      return library.repository.shareOf(id)?.lastOpenedDay;
    };
    expect(library.repository.shareOf(id)?.lastOpenedDay).toBeUndefined();

    expect(openAfter(5 * HOUR_MS)).toBe(FIRST_DAY);
    expect(openAfter(19 * HOUR_MS - 1)).toBe(FIRST_DAY);
    expect(openAfter(1)).toBe(NEXT_DAY);
  });

  it("stays as it was when the link is unknown or has expired", () => {
    const library = libraryHarness();
    const id = library.create();
    const shared = library.send("POST", shareOf(id), { body: { expiresInSeconds: HOUR_SECONDS } });
    const token = String(shared.json["token"]);
    expect(library.send("GET", `/api/share/${token}`).status).toBe(200);
    library.advanceClock(48 * HOUR_MS);

    expect(library.send("GET", `/api/share/${token}`).json["error"]).toBe("expired");
    expect(library.send("GET", `/api/share/${"A".repeat(22)}`).json["error"]).toBe("notShared");

    expect(library.repository.shareOf(id)?.lastOpenedDay).toBe(FIRST_DAY);
  });

  it("is not touched by a song, a picture or a TV's pairing", async () => {
    const tv = tvHarness();
    const { library } = tv;
    const id = library.create();
    const token = String(library.send("POST", shareOf(id), { body: {} }).json["token"]);

    expect(library.send("GET", `/internal/share-picture/${token}/0`).status).toBe(200);
    expect((await library.sendLater("GET", `/api/share/${token}/songs/0`)).status).toBe(404);
    expect(tv.send("POST", `/api/share/${token}/tv`).status).toBe(201);
    expect(library.repository.shareOf(id)?.lastOpenedDay).toBeUndefined();

    expect(library.send("GET", `/api/share/${token}`).status).toBe(200);
    expect(library.repository.shareOf(id)?.lastOpenedDay).toBe(FIRST_DAY);
  });

  it("does not keep a recipient from watching when it cannot be written, which is logged", () => {
    const { library, token } = sharedLibrary();
    library.logged.length = 0;
    library.repository.noteShareOpened = () => {
      throw new Error("database or disk is full");
    };

    const answer = library.send("GET", `/api/share/${token}`);

    expect(answer.status).toBe(200);
    expect(answer.json["slideshow"]).toMatchObject({ title: "Herbst in Wien" });
    expect(library.logged).toEqual([
      "the day a link was opened was not noted: Error: database or disk is full",
      "GET /api/share/… 200",
    ]);
  });
});
