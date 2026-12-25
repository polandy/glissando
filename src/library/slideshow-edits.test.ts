import { describe, expect, it } from "vitest";
import {
  addPictures,
  takeOutPictures,
  LastPictureError,
  MAX_TITLE_LENGTH,
  movePicture,
  removePicture,
  renameSlideshow,
  restorePictures,
  setPictureCaption,
  setPictureKenBurns,
} from "./slideshow-edits";
import { InvalidOwnKenBurnsError } from "./own-ken-burns";
import type { StoredPicture, StoredSlideshow } from "./stored-slideshow";

function picture(id: string): StoredPicture {
  return {
    id,
    capturedAt: "2025-07-01T10:00:00Z",
    width: 100,
    height: 100,
    fileName: `${id}.jpg`,
    colours: { veil: "#404040", accent: "#C0C0C0" },
  };
}

function slideshow(ids: readonly string[], overrides: Partial<StoredSlideshow> = {}) {
  const base: StoredSlideshow = {
    id: "show",
    title: "July 2025",
    createdAt: "2025-07-02T00:00:00Z",
    pictures: ids.map(picture),
    songs: [],
    secondsPerPicture: 5,
  };
  return { ...base, ...overrides };
}

const ids = (show: StoredSlideshow) => show.pictures.map((p) => p.id);

describe("removePicture", () => {
  it("drops the picture and remembers where it stood", () => {
    const { slideshow: edited, removed } = removePicture(slideshow(["a", "b", "c"]), "b");

    expect(ids(edited)).toEqual(["a", "c"]);
    expect(removed).toEqual({ picture: picture("b"), index: 1 });
  });

  it("refuses to remove the last picture: a slideshow keeps at least one", () => {
    expect(() => removePicture(slideshow(["a"]), "a")).toThrow(LastPictureError);
  });

  it("fails loud for a picture the slideshow does not hold", () => {
    expect(() => removePicture(slideshow(["a", "b"]), "z")).toThrow(/"z"/);
  });
});

describe("restorePictures", () => {
  it("puts a picture back at its date when earlier ones came in meanwhile", () => {
    const taken = (id: string, day: string) => ({
      ...picture(id),
      capturedAt: `2025-07-${day}T10:00:00Z`,
    });
    const before = slideshow([], { pictures: [taken("a", "02"), taken("b", "03")] });
    const { slideshow: without, removed } = removePicture(before, "a");
    const added = addPictures(without, [taken("early", "01")], "atEnd");

    expect(ids(restorePictures(added, [removed]))).toEqual(["early", "a", "b"]);
  });

  it("puts pictures removed one after another back at their former positions", () => {
    const original = slideshow(["a", "b", "c", "d", "e"]);
    const first = removePicture(original, "b");
    const second = removePicture(first.slideshow, "e");
    const third = removePicture(second.slideshow, "a");

    const restored = restorePictures(third.slideshow, [
      first.removed,
      second.removed,
      third.removed,
    ]);

    expect(ids(restored)).toEqual(["a", "b", "c", "d", "e"]);
  });
});

describe("movePicture", () => {
  it.each([
    { id: "a", to: 2, order: ["b", "c", "a"] },
    { id: "c", to: 0, order: ["c", "a", "b"] },
    { id: "b", to: 1, order: ["a", "b", "c"] },
  ])("moves $id to position $to", ({ id, to, order }) => {
    expect(ids(movePicture(slideshow(["a", "b", "c"]), id, to))).toEqual(order);
  });

  it("marks the order as the user's own once a picture moved", () => {
    expect(movePicture(slideshow(["a", "b"]), "a", 1).ownOrder).toBe(true);
  });

  it("leaves the slideshow as it is when the picture stays where it is", () => {
    const unchanged = slideshow(["a", "b"]);

    expect(movePicture(unchanged, "a", 0)).toBe(unchanged);
  });

  it("rejects a position outside the slideshow", () => {
    expect(() => movePicture(slideshow(["a", "b"]), "a", 2)).toThrow(RangeError);
    expect(() => movePicture(slideshow(["a", "b"]), "a", -1)).toThrow(RangeError);
  });
});

describe("renameSlideshow", () => {
  it("takes the typed title without surrounding spaces", () => {
    expect(renameSlideshow(slideshow(["a"]), "  Sommer am See ", "July 2025").title).toBe(
      "Sommer am See",
    );
  });

  it.each(["", "   "])("falls back to the automatic title for %j", (typed) => {
    expect(renameSlideshow(slideshow(["a"], { title: "Old" }), typed, "July 2025").title).toBe(
      "July 2025",
    );
  });

  it("cuts a title longer than 80 characters", () => {
    const renamed = renameSlideshow(slideshow(["a"]), "x".repeat(100), "July 2025");

    expect(renamed.title).toHaveLength(MAX_TITLE_LENGTH);
    expect(MAX_TITLE_LENGTH).toBe(80);
  });
});

const motion = {
  from: { zoom: 1, centerX: 0.4, centerY: 0.5 },
  to: { zoom: 2, centerX: 0.6, centerY: 0.5 },
};

describe("setPictureKenBurns", () => {
  it("gives the picture its chosen motion and leaves the others automatic", () => {
    const edited = setPictureKenBurns(slideshow(["a", "b"]), "b", motion);

    expect(edited.pictures[1]?.kenBurns).toEqual(motion);
    expect(edited.pictures[0]).toEqual(picture("a"));
  });

  it("without a motion makes the picture automatic again: the field is gone", () => {
    const own = setPictureKenBurns(slideshow(["a"]), "a", motion);

    const automatic = setPictureKenBurns(own, "a", undefined);

    expect(automatic.pictures[0]?.id).toBe("a");
    expect(automatic.pictures[0]).not.toHaveProperty("kenBurns");
  });

  it("refuses a motion outside the zoom range, so no invalid record is stored", () => {
    const tooFar = { ...motion, to: { zoom: 4, centerX: 0.5, centerY: 0.5 } };

    expect(() => setPictureKenBurns(slideshow(["a"]), "a", tooFar)).toThrow(
      InvalidOwnKenBurnsError,
    );
  });

  it("keeps the chosen motion with its picture when the picture moves", () => {
    const own = setPictureKenBurns(slideshow(["a", "b", "c"]), "a", motion);

    const moved = movePicture(own, "a", 2);

    expect(ids(moved)).toEqual(["b", "c", "a"]);
    expect(moved.pictures[2]?.kenBurns).toEqual(motion);
  });

  it("keeps the chosen motion through a removal and its undo", () => {
    const own = setPictureKenBurns(slideshow(["a", "b"]), "b", motion);
    const { slideshow: without, removed } = removePicture(own, "b");

    const restored = restorePictures(without, [removed]);

    expect(restored.pictures[1]?.kenBurns).toEqual(motion);
  });
});

describe("setPictureCaption", () => {
  it("gives the picture the caption, normalised, and leaves the others without", () => {
    const edited = setPictureCaption(slideshow(["a", "b"]), "b", "  Evening\non the   jetty ");

    expect(edited.pictures[1]?.caption).toBe("Evening on the jetty");
    expect(edited.pictures[0]).toEqual(picture("a"));
  });

  it("with only whitespace removes the caption: the field is gone", () => {
    const captioned = setPictureCaption(slideshow(["a"]), "a", "Jetty");

    const cleared = setPictureCaption(captioned, "a", "  ");

    expect(cleared.pictures[0]?.id).toBe("a");
    expect(cleared.pictures[0]).not.toHaveProperty("caption");
  });

  it("keeps the picture's chosen motion", () => {
    const own = setPictureKenBurns(slideshow(["a"]), "a", motion);

    const captioned = setPictureCaption(own, "a", "Jetty");

    expect(captioned.pictures[0]?.kenBurns).toEqual(motion);
  });

  it("keeps the caption with its picture when the picture moves", () => {
    const captioned = setPictureCaption(slideshow(["a", "b", "c"]), "a", "Jetty");

    const moved = movePicture(captioned, "a", 2);

    expect(moved.pictures[2]?.caption).toBe("Jetty");
  });
});

describe("addPictures", () => {
  const at = (id: string, capturedAt: string): StoredPicture => ({
    ...picture(id),
    capturedAt,
  });
  const sorted = (): StoredSlideshow =>
    slideshow([], {
      pictures: [at("a", "2025-07-01T10:00:00Z"), at("c", "2025-07-03T10:00:00Z")],
    });

  it("sorts the new pictures into their places by capture date while the slideshow is sorted", () => {
    const added = addPictures(
      sorted(),
      [at("d", "2025-07-04T10:00:00Z"), at("b", "2025-07-02T10:00:00Z")],
      "byCaptureDate",
    );

    expect(ids(added)).toEqual(["a", "b", "c", "d"]);
    expect(added.ownOrder).toBeUndefined();
  });

  const own = (): StoredSlideshow => ({
    ...sorted(),
    pictures: [...sorted().pictures].reverse(),
    ownOrder: true,
  });

  it("puts the new pictures at the end in capture order and keeps an own order", () => {
    const added = addPictures(
      own(),
      [at("d", "2025-07-04T10:00:00Z"), at("b", "2025-07-02T10:00:00Z")],
      "atEnd",
    );

    expect(ids(added)).toEqual(["c", "a", "b", "d"]);
    expect(added.ownOrder).toBe(true);
  });

  it("sorts the new pictures into an own order by capture date and keeps it", () => {
    const added = addPictures(
      own(),
      [at("d", "2025-07-04T10:00:00Z"), at("b", "2025-07-02T10:00:00Z")],
      "byCaptureDate",
    );

    expect(ids(added)).toEqual(["c", "d", "a", "b"]);
    expect(added.ownOrder).toBe(true);
  });

  it("keeps a sorted slideshow sorted whatever the placement for an own order", () => {
    const added = addPictures(sorted(), [at("b", "2025-07-02T10:00:00Z")], "atEnd");

    expect(ids(added)).toEqual(["a", "b", "c"]);
  });

  it("skips a picture whose id is already in the slideshow, so adding twice adds once", () => {
    const once = addPictures(sorted(), [at("b", "2025-07-02T10:00:00Z")], "byCaptureDate");

    const twice = addPictures(
      once,
      [at("b", "2025-07-02T10:00:00Z"), at("d", "2025-07-04T10:00:00Z")],
      "byCaptureDate",
    );

    expect(ids(twice)).toEqual(["a", "b", "c", "d"]);
  });
});

describe("takeOutPictures", () => {
  it("takes out the given pictures still in the slideshow and leaves the rest in order", () => {
    const taken = takeOutPictures(slideshow(["a", "b", "c", "d"]), ["b", "d", "gone"]);

    expect(ids(taken)).toEqual(["a", "c"]);
  });

  it("refuses to take out every picture: a slideshow keeps at least one", () => {
    expect(() => takeOutPictures(slideshow(["a", "b"]), ["a", "b"])).toThrow(LastPictureError);
  });
});
