import "../../../../styles/tokens.css";
import "../../../../styles/base.css";
import { flushSync } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ServerLibraryUnavailableError } from "../../../../server-library/server-library-client";
import { DEVICE, destroyShare, LINK, mountShare } from "./testing/mount-share";

const NEEDS_SERVER = "Braucht eine Verbindung zu deinem Glissando-Server.";
const disabled = (row: HTMLElement) => row.getAttribute("aria-disabled") === "true";

afterEach(destroyShare);

describe("a device slideshow's link without the Glissando server", () => {
  it("disables the link row and moves Empfohlen to the video row", async () => {
    const { option } = await mountShare({ storage: DEVICE, reachable: false });

    expect(disabled(option("Link schicken"))).toBe(true);
    expect(option("Link schicken").querySelector("small")?.textContent).toBe(NEEDS_SERVER);
    expect(option("Video schicken").textContent).toContain("Empfohlen");
  });

  it("reads the link once the server answers again", async () => {
    const { option, reachability } = await mountShare({
      storage: DEVICE,
      shared: LINK,
      reachable: false,
    });
    expect(disabled(option("Link schicken"))).toBe(true);

    reachability.set(true);
    flushSync();

    await vi.waitFor(() => expect(disabled(option("Link ist an"))).toBe(false));
  });
});

describe("an open link sheet while the server goes away and comes back", () => {
  it("keeps offering to try an unanswered link again", async () => {
    const { option, press, reachability, api, dialog } = await mountShare();
    api.share = () => Promise.reject(new ServerLibraryUnavailableError("POST share"));
    const tryAgain = () =>
      [...(dialog()?.querySelectorAll("button") ?? [])].find(
        (button) => button.textContent.trim() === "Erneut versuchen",
      );
    await press(option("Link schicken"));
    await vi.waitFor(() => expect(tryAgain()).toBeDefined());

    reachability.set(false);
    flushSync();
    reachability.set(true);
    flushSync();

    expect(tryAgain()).toBeDefined();
  });
});
