import { describe, expect, it } from "vitest";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { ServerLibraryUnavailableError } from "../../server-library/server-library-client";
import { automaticTitleAmong, existingSlideshowsOf } from "./existing-slideshows";

const slideshow = (title: string, capturedAt: string): StoredSlideshow =>
  ({ title, pictures: [{ capturedAt }] }) as unknown as StoredSlideshow;

const listing = (...slideshows: StoredSlideshow[]) => ({
  listSlideshows: () => Promise.resolve(slideshows),
});

const device = listing(slideshow("July 2025", "2025-07-01T10:00:00Z"));
const server = listing(slideshow("June 2025", "2025-06-01T10:00:00Z"));

describe("existingSlideshowsOf", () => {
  it("lists the device's and the server's slideshows with their capture dates", async () => {
    expect(await existingSlideshowsOf({ device, server })).toEqual([
      { title: "July 2025", capturedAt: ["2025-07-01T10:00:00Z"] },
      { title: "June 2025", capturedAt: ["2025-06-01T10:00:00Z"] },
    ]);
  });

  it("keeps to the device's slideshows while the server is out of reach", async () => {
    const away = {
      listSlideshows: () => Promise.reject(new ServerLibraryUnavailableError("away")),
    };

    const titles = (await existingSlideshowsOf({ device, server: away })).map((s) => s.title);

    expect(titles).toEqual(["July 2025"]);
  });

  it("passes on any other failure", async () => {
    const broken = { listSlideshows: () => Promise.reject(new Error("broken")) };

    await expect(existingSlideshowsOf({ device, server: broken })).rejects.toThrow("broken");
  });
});

describe("automaticTitleAmong", () => {
  const JULY = "2025-07-01T10:00:00Z";
  const own = { ...slideshow("July 2025", JULY), id: "own" };

  it("does not avoid the title the slideshow itself has", async () => {
    expect(await automaticTitleAmong(listing(own), own, "en")).toBe("July 2025");
  });

  it("differs from the title of another slideshow of the same day", async () => {
    const other = { ...own, id: "other" };

    expect(await automaticTitleAmong(listing(own, other), own, "en")).not.toBe("July 2025");
  });
});
