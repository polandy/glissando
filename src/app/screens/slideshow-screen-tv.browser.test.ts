import "../../styles/tokens.css";
import "../../styles/base.css";
import { flushSync, tick } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { CODE, HIKE, OTHER_SECRET, SECRET } from "../tv-remote/tv-session-fixtures";
import { details, mountScreen, unmountScreen } from "./slideshow-screen-harness";
import { serverRows } from "./slideshow-server-rows-harness";

afterEach(() => {
  unmountScreen();
  document.documentElement.removeAttribute("data-theme");
});

const SERVER = { kind: "server", saving: false, missingCount: 0 } as const;
const NEEDS_SERVER = "Braucht eine Verbindung zu deinem Glissando-Server.";
const RUNNING = "Am Fernseher · läuft";
const SHOWING = `Läuft auf Fernseher ${CODE}`;

const buttons = () => [...document.querySelectorAll("button")];
const named = (name: string) => buttons().find((button) => button.textContent.trim() === name);
const containing = (text: string) => buttons().find((button) => button.textContent.includes(text));
const dialog = () => document.querySelector("dialog");

function present<T>(found: T | null | undefined): T {
  if (found === null || found === undefined) throw new Error("expected an element");
  return found;
}

function press(button: HTMLElement | undefined): void {
  present(button).click();
  flushSync();
}

/** The screen of `openedFrom` while the TV `CODE` shows `shown`. */
function mountHeld({ openedFrom = HIKE.id, shown = HIKE.id, secret = SECRET } = {}) {
  const rows = serverRows({ openedFrom });
  rows.remote.holder.hold({ secret, tvCode: CODE, slideshowId: shown });
  mountScreen(details(["a", "b"], { title: HIKE.title, durationSeconds: 5999 }), {
    storage: SERVER,
    serverRows: rows,
  });
  flushSync();
  return rows;
}

/** The connected step with its list answered. */
async function openConnected() {
  const rows = mountHeld({ shown: "july" });
  press(named("Am Fernseher"));
  await rows.remote.api.settled();
  await tick();
  flushSync();
  return rows;
}

const showThis = () => containing(`„${HIKE.title}“ auf dem Fernseher zeigen`);

describe("SlideshowScreen while its slideshow runs on a TV", () => {
  it("the cover's button says Am Fernseher · läuft and opens the remote", () => {
    const rows = mountHeld();

    press(named(RUNNING));

    expect(rows.remote.opened).toEqual([HIKE.id]);
    expect(dialog()).toBeNull();
  });

  it("returns the button to normal once the holder forgot the remote", () => {
    const rows = mountHeld();
    expect(named(RUNNING)).toBeDefined();

    rows.remote.holder.forget(SECRET);
    flushSync();

    expect(named("Am Fernseher")).toBeDefined();
    expect(named(RUNNING)).toBeUndefined();
  });

  it("the Share sheet's row says where it is showing", () => {
    const rows = mountHeld();

    press(named("Teilen"));
    const row = present(containing("Auf einem Fernseher zeigen"));
    expect(row.querySelector("small")?.textContent).toBe(SHOWING);
    press(row);

    expect(rows.remote.opened).toEqual([HIKE.id]);
  });

  it("another slideshow's button offers that slideshow on the connected TV", async () => {
    const rows = await openConnected();

    expect(dialog()?.textContent).toContain(`Mit Fernseher ${CODE} verbunden`);
    press(showThis());
    await rows.remote.api.settled();
    await tick();

    expect(rows.remote.api.shown).toEqual([{ remoteSecret: SECRET, slideshowId: HIKE.id }]);
    expect(rows.remote.opened).toEqual([HIKE.id]);
    expect(rows.remote.holder.heldFor(HIKE.id)).not.toBeNull();
  });

  it("closing the sheet keeps a held remote's TV session", async () => {
    const rows = await openConnected();
    expect(dialog()?.textContent).toContain(`Mit Fernseher ${CODE} verbunden`);

    rows.tv.close();
    await rows.remote.api.settled();
    flushSync();

    expect(dialog()).toBeNull();
    expect(rows.remote.api.disconnected).toEqual([]);
    expect(rows.remote.holder.heldFor("july")?.secret).toBe(SECRET);
  });

  it("Trennen in the sheet ends the held TV's session", async () => {
    const rows = await openConnected();

    press(named("Trennen"));
    await rows.remote.api.settled();

    expect(dialog()).toBeNull();
    expect(rows.remote.api.disconnected).toEqual([SECRET]);
    expect(rows.remote.holder.held).toBeNull();
  });

  it("falls back to the code step when the held TV is gone", async () => {
    const rows = await openConnected();
    rows.remote.api.ended.add(SECRET);

    press(showThis());
    await rows.remote.api.settled();
    await tick();
    flushSync();

    expect(dialog()?.textContent).toContain("Öffne photos.example.org/tv im Browser");
    expect(rows.remote.holder.held).toBeNull();
    expect(rows.remote.opened).toEqual([]);
  });

  it("disables the running forms while the server is out of reach and brings them back", () => {
    const rows = mountHeld({ secret: OTHER_SECRET });

    rows.reachability.set(false);
    flushSync();
    const cover = present(named(RUNNING));
    expect(cover.getAttribute("aria-disabled")).toBe("true");
    const description = document.getElementById(cover.getAttribute("aria-describedby") ?? "");
    expect(description?.textContent).toBe(NEEDS_SERVER);
    press(cover);
    press(named("Teilen"));
    const row = present(containing("Auf einem Fernseher zeigen"));
    expect(row.getAttribute("aria-disabled")).toBe("true");
    expect(row.querySelector("small")?.textContent).toBe(NEEDS_SERVER);
    press(row);
    expect(rows.remote.opened).toEqual([]);

    rows.reachability.set(true);
    flushSync();

    expect(cover.getAttribute("aria-disabled")).toBe("false");
    expect(row.getAttribute("aria-disabled")).toBe("false");
    expect(row.querySelector("small")?.textContent).toBe(SHOWING);
  });

  it.each(
    [
      { width: 320, height: 640 },
      { width: 412, height: 915 },
    ].flatMap((size) => ["light", "dark"].map((theme) => ({ ...size, theme }))),
  )("keeps the running label on the cover at $width px in $theme", async (at) => {
    await page.viewport(at.width, at.height);
    document.documentElement.dataset["theme"] = at.theme;
    mountHeld();

    const tv = present(named(RUNNING)).getBoundingClientRect();
    const play = present(
      buttons().find((button) => button.getAttribute("aria-label") === "Abspielen"),
    ).firstElementChild;
    const pill = present(play).getBoundingClientRect();
    const cover = present(document.querySelector(".cover")).getBoundingClientRect();
    for (const box of [tv, pill]) {
      expect(box.left).toBeGreaterThanOrEqual(cover.left);
      expect(box.right).toBeLessThanOrEqual(cover.right);
      expect(box.top).toBeGreaterThanOrEqual(cover.top);
      expect(box.bottom).toBeLessThanOrEqual(cover.bottom);
    }
    const root = document.documentElement;
    expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
  });
});
