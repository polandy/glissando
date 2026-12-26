import "../../styles/tokens.css";
import "../../styles/base.css";
import { flushSync, tick } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { ShareLinkSession } from "../share-link/share-link-session";
import { FakeShareLinkApi } from "../share-link/testing/fake-share-link-api";
import { harness } from "../tv-remote/tv-session-fixtures";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { buttonNamed, details, mountScreen, unmountScreen } from "./slideshow-screen-harness";

afterEach(() => unmountScreen());

const storageRow = () => document.querySelector(".storage");

function openMenu(): HTMLElement[] {
  document.querySelector<HTMLButtonElement>('[aria-label="More"]')?.click();
  flushSync();
  return [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];
}

const itemNamed = (items: HTMLElement[], name: string): HTMLElement => {
  const found = items.find((item) => item.textContent.includes(name));
  if (found === undefined) throw new Error(`no menu item "${name}"`);
  return found;
};

const SERVER = { kind: "server", saving: false, missingCount: 0 } as const;

/** A server slideshow's share link and "Show on TV" sessions. */
function serverRows() {
  const shareLink = new ShareLinkSession("show", {
    api: new FakeShareLinkApi("show", null),
    origin: "https://photos.example.org",
    scheduler: new FakeScheduler(),
    now: () => 0,
    clipboard: null,
    shareSheet: null,
    openTab: () => {},
    onTurnedOff: () => {},
    log: () => {},
    onError: (error) => {
      throw error;
    },
  });
  return { shareLink, deviceCopy: null, tv: harness({ openedFrom: "show" }).session };
}

const buttons = () => [...document.querySelectorAll("button")];
const tvButton = () => buttons().find((button) => button.textContent.trim() === "Am Fernseher");
const playButton = () =>
  buttons().find((button) => button.getAttribute("aria-label") === "Abspielen");

function present<T>(found: T | null | undefined): T {
  if (found === null || found === undefined) throw new Error("expected an element");
  return found;
}

describe("SlideshowScreen, where the slideshow lives", () => {
  it("tells nothing about it while the server library is off", () => {
    mountScreen(details(["a", "b"]), { english: true });

    expect(document.body.textContent).toContain("Sommer am See");
    expect(storageRow()).toBeNull();
    expect(document.body.textContent).not.toContain("On this device");
  });

  it("says a server slideshow is on the server and saved", () => {
    mountScreen(details(["a", "b"]), { english: true, storage: SERVER });

    expect(storageRow()?.textContent).toContain("On your Glissando server");
    expect(storageRow()?.textContent).toContain(
      "Pictures linked from Immich · edits saved for everyone",
    );
    expect(storageRow()?.textContent).toContain("Saved");
  });

  it("says an edit is being saved on the server while it is in flight", () => {
    mountScreen(details(["a", "b"]), { english: true, storage: { ...SERVER, saving: true } });

    expect(storageRow()?.textContent).toContain("Saving\u00a0…");
    expect(storageRow()?.textContent).not.toContain("Saved");
  });

  it("offers a server slideshow on the TV", () => {
    mountScreen(details(["a", "b"]), { storage: SERVER, serverRows: serverRows() });

    expect(tvButton()).toBeDefined();
  });

  it("offers a device slideshow nothing to show on a TV", () => {
    const device = { kind: "device", fromImmich: 2, fromDevice: 0 } as const;
    mountScreen(details(["a", "b"]), { storage: device });

    expect(playButton()).toBeDefined();
    expect(tvButton()).toBeUndefined();
  });

  it.each([
    [{ fromImmich: 24, fromDevice: 0 }, "All 24 from Immich · plays offline"],
    [{ fromImmich: 20, fromDevice: 4 }, "20 from Immich, 4 from this device · plays offline"],
  ])("tells where a device slideshow's pictures came from: %o", (counts, line) => {
    mountScreen(details(["a"]), { english: true, storage: { kind: "device", ...counts } });

    expect(storageRow()?.textContent).toContain("On this device");
    expect(storageRow()?.textContent).toContain(line);
  });
});

const PHONES = [
  { width: 320, height: 640 },
  { width: 412, height: 915 },
] as const;
const HIT_MIN_PX = 44;
const LONG_SECONDS = 5999;

describe("SlideshowScreen, the cover of a server slideshow", () => {
  afterEach(() => document.documentElement.removeAttribute("data-theme"));

  const mountCover = () => {
    const rows = serverRows();
    mountScreen(details(["a", "b"], { durationSeconds: LONG_SECONDS }), {
      storage: SERVER,
      serverRows: rows,
    });
    return { rows, play: present(playButton()), tv: present(tvButton()) };
  };

  it("keeps Play and Am Fernseher apart on the cover at 320 px", async () => {
    await page.viewport(PHONES[0].width, PHONES[0].height);
    const { play, tv } = mountCover();

    const cover = present(play.parentElement).getBoundingClientRect();
    const [a, b] = [play.getBoundingClientRect(), tv.getBoundingClientRect()];
    const apart = a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
    expect(apart).toBe(true);
    for (const [button, box] of [
      [play, a],
      [tv, b],
    ] as const) {
      expect(box.height).toBeGreaterThanOrEqual(HIT_MIN_PX);
      expect(box.left).toBeGreaterThanOrEqual(cover.left);
      expect(box.right).toBeLessThanOrEqual(cover.right);
      expect(box.top).toBeGreaterThanOrEqual(cover.top);
      expect(box.bottom).toBeLessThanOrEqual(cover.bottom);
      expect(button.scrollWidth).toBeLessThanOrEqual(button.clientWidth);
    }
  });

  it.each(PHONES.flatMap((size) => ["light", "dark"].map((theme) => ({ ...size, theme }))))(
    "scrolls nowhere sideways at $width px in $theme",
    async ({ width, height, theme }) => {
      await page.viewport(width, height);
      document.documentElement.dataset["theme"] = theme;
      const { tv } = mountCover();

      expect(tv.getBoundingClientRect().right).toBeLessThanOrEqual(width);
      const root = document.documentElement;
      expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
    },
  );

  it("plays on a tap anywhere on the picture beside the pills", async () => {
    await page.viewport(PHONES[1].width, PHONES[1].height);
    const { play } = mountCover();

    const cover = present(play.parentElement);
    expect(cover.querySelector("img")).not.toBeNull();
    const box = cover.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 4);

    expect(hit).toBe(play);
  });

  it("opens the TV sheet from the button and gives focus back to it", async () => {
    const { rows, tv } = mountCover();

    tv.click();
    flushSync();
    expect(document.querySelector("dialog")?.textContent).toContain(
      "Öffne photos.example.org/tv im Browser",
    );
    rows.tv.close();
    flushSync();
    await tick();

    expect(document.querySelector("dialog")).toBeNull();
    expect(document.activeElement).toBe(tv);
  });
});

describe("SlideshowScreen, the TV in the Share sheet", () => {
  it("opens the TV sheet from the Share sheet and returns focus to Teilen when it closes", async () => {
    const rows = serverRows();
    mountScreen(details(["a", "b"]), { storage: SERVER, serverRows: rows });
    const share = present(buttons().find((button) => button.textContent.trim() === "Teilen"));

    share.click();
    flushSync();
    present(buttons().find((button) => button.textContent.includes("Auf einem Fernseher"))).click();
    flushSync();
    const dialogs = document.querySelectorAll("dialog");
    expect(dialogs).toHaveLength(1);
    expect(dialogs[0]?.textContent).toContain("Öffne photos.example.org/tv im Browser");
    rows.tv.close();
    flushSync();
    await tick();

    expect(document.querySelector("dialog")).toBeNull();
    expect(document.activeElement).toBe(share);
  });

  it("gives focus back to the cover's button after the TV was last opened from the Share sheet", async () => {
    const rows = serverRows();
    mountScreen(details(["a", "b"]), { storage: SERVER, serverRows: rows });
    present(buttons().find((button) => button.textContent.trim() === "Teilen")).click();
    flushSync();
    present(buttons().find((button) => button.textContent.includes("Auf einem Fernseher"))).click();
    flushSync();
    rows.tv.close();
    flushSync();
    await tick();
    const cover = present(tvButton());

    cover.click();
    flushSync();
    rows.tv.close();
    flushSync();
    await tick();

    expect(document.activeElement).toBe(cover);
  });
});

describe("SlideshowScreen, pictures no longer in Immich", () => {
  it("shows a missing picture as a dashed tile and offers to remove it", () => {
    const shown = details(["a", "b"]);
    const pictures = shown.pictures.map((tile, index) =>
      index === 1 ? { ...tile, missing: true as const } : tile,
    );
    const { calls } = mountScreen(
      { ...shown, pictures },
      { english: true, storage: { ...SERVER, missingCount: 1 } },
    );

    expect(document.querySelectorAll(".missing")).toHaveLength(1);
    expect(document.querySelector(".missing")?.textContent).toContain("No longer in Immich");
    expect(document.body.textContent).toContain(
      "1 picture is no longer in Immich. It is skipped when playing.",
    );
    buttonNamed("Remove it").click();
    expect(calls.storageActions).toEqual(["removeMissing"]);
  });
});

describe("SlideshowScreen, the ⋯ menu of a server slideshow", () => {
  it("offers to keep a copy on this device, telling how many pictures it downloads", () => {
    const { calls } = mountScreen(details(["a", "b", "c"]), { english: true, storage: SERVER });

    const items = openMenu();
    const keep = itemNamed(items, "Keep a copy on this device");
    expect(keep.textContent).toContain("Downloads 3 pictures. Plays offline.");
    expect(itemNamed(items, "Delete slideshow").textContent).toContain("For every device");
    keep.click();
    expect(calls.storageActions).toEqual(["keepCopy"]);
  });

  it("says in the delete confirmation that it goes for every device", () => {
    mountScreen(details(["a", "b", "c"]), { english: true, storage: SERVER });

    itemNamed(openMenu(), "Delete slideshow").click();
    flushSync();

    expect(document.querySelector("dialog")?.textContent).toContain(
      "The slideshow is removed from your Glissando server, for every device.",
    );
  });

  it("offers a device slideshow to be saved on the server only while the library is on", () => {
    const { calls } = mountScreen(details(["a"]), {
      english: true,
      storage: { kind: "device", fromImmich: 1, fromDevice: 0 },
    });

    const save = itemNamed(openMenu(), "Save on the server");
    expect(save.textContent).toContain("A copy for every device at home");
    save.click();
    expect(calls.storageActions).toEqual(["saveOnServer"]);
  });

  it("offers neither while the server library is off", () => {
    mountScreen(details(["a"]), { english: true });

    const items = openMenu();
    expect(itemNamed(items, "Delete slideshow")).toBeDefined();
    expect(items.map((item) => item.textContent).join()).not.toContain("server");
    expect(items.map((item) => item.textContent).join()).not.toContain("Keep a copy");
  });
});
