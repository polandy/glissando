import { describe, expect, it } from "vitest";
import { createMemoryStorage } from "../app/testing/memory-storage";
import { createStorageLinkCopies, slideshowOfCopy } from "./link-copies";

const KEY = "glissando.linkCopies";
const UPLOADING = { copyId: "copy-1", madeAt: "2026-12-26T10:00:00.000Z", finished: false };
const FINISHED = { copyId: "copy-2", madeAt: "2026-12-26T11:00:00.000Z", finished: true };

describe("the memory of link copies on this device", () => {
  it("remembers each slideshow's copy across app starts, and forgets one alone", () => {
    const storage = createMemoryStorage();
    const first = createStorageLinkCopies(storage, () => undefined);
    first.set("show-1", UPLOADING);
    first.set("show-2", FINISHED);

    const later = createStorageLinkCopies(storage, () => undefined);
    expect(later.get("show-1")).toEqual(UPLOADING);
    later.remove("show-1");

    expect(later.get("show-2")).toEqual(FINISHED);
    expect(later.get("show-1")).toBeUndefined();
  });

  it("finds the slideshow a copy was made of, and none for a copy made elsewhere", () => {
    const copies = createStorageLinkCopies(createMemoryStorage(), () => undefined);
    copies.set("show-1", UPLOADING);
    copies.set("show-2", FINISHED);

    expect(slideshowOfCopy(copies, "copy-2")).toBe("show-2");
    expect(slideshowOfCopy(copies, "copy-9")).toBeUndefined();
  });

  it.each(["{", "null", "[]", '"text"', '{"show-1":{"copyId":3}}'])(
    "reads the broken value %j as empty",
    (broken) => {
      const storage = createMemoryStorage({ [KEY]: broken });
      const copies = createStorageLinkCopies(storage, () => undefined);

      expect(copies.get("show-1")).toBeUndefined();
      copies.set("show-1", UPLOADING);
      expect(copies.get("show-1")).toEqual(UPLOADING);
    },
  );

  it("logs where the device's storage refuses", () => {
    const refuse = () => {
      throw new Error("storage is blocked");
    };
    const logged: unknown[] = [];
    const storage = { getItem: refuse, setItem: refuse };
    const copies = createStorageLinkCopies(storage, (error) => logged.push(error));

    copies.set("show-1", UPLOADING);

    expect(copies.get("show-1")).toBeUndefined();
    expect(logged).toHaveLength(3);
  });
});
