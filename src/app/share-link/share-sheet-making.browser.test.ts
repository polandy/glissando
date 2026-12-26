import { flushSync, tick } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { ServerLibraryUnavailableError } from "../../server-library/server-library-client";
// ShareFlow imports this sheet lazily; loading it here makes that import a cache hit, not a cold compile.
import "../screens/slideshow/VideoExportSheet.svelte";
import { mountControl, unmountShareSheet, LINK, errors } from "./testing/share-sheet-harness";

afterEach(() => {
  unmountShareSheet();
  const reported = errors.splice(0);
  expect(reported).toEqual([]);
});

describe("Making the link from its sheet (share_link/IN_THE_APP.md)", () => {
  it("offers a server slideshow that is not shared to be shared, making nothing yet", async () => {
    const { row, api } = await mountControl();

    expect(row()?.tagName).toBe("BUTTON");
    expect(row()?.textContent).toContain("Link schicken");
    expect(row()?.textContent).toContain("Antippen und im Browser ansehen.");
    expect(api.expiries).toEqual([]);
  });

  it("shows Der Link wird erstellt … and then the link", async () => {
    const { row, api, settle, text, address, dialog } = await mountControl();
    const release = api.hold();

    row()?.click();
    await tick();
    flushSync();
    const status = dialog()?.querySelector('[role="status"]');
    expect(status?.textContent.trim()).toBe("Der Link wird erstellt …");
    release();
    await settle();

    expect(address()).toBe(`https://photos.example.org/s/${api.shared?.token ?? ""}`);
    expect(text()).not.toContain("Der Link wird erstellt …");
    expect(text()).toContain(
      "Alle mit dem Link können „Sommer 2025“ im Browser ansehen, mit Musik. Sonst sehen sie nichts von dir.",
    );
    expect(text()).toContain(
      "Gilt, bis du ihn ausschaltest. Deine Änderungen erscheinen auch hinter dem Link.",
    );
  });

  it("offers Erneut versuchen and a video instead when making it fails", async () => {
    const { openSheet, click, api, alert, address, dialog, hasButton } = await mountControl();
    const make = api.share.bind(api);
    api.share = () => Promise.reject(new ServerLibraryUnavailableError("POST share"));

    await openSheet();
    expect(alert()?.textContent).toContain(
      "Der Link konnte nicht erstellt werden. Dein Glissando-Server antwortet nicht.",
    );
    expect(hasButton("Stattdessen ein Video schicken")).toBe(true);
    api.share = make;
    await click("Erneut versuchen");
    expect(alert()).toBeNull();
    expect(address()).not.toBeNull();
    expect(dialog()?.textContent).not.toContain("Stattdessen ein Video schicken");
  });

  it("opens the video sheet with Stattdessen ein Video schicken", async () => {
    const { openSheet, click, api, dialog } = await mountControl();
    api.share = () => Promise.reject(new ServerLibraryUnavailableError("POST share"));
    await openSheet();

    await click("Stattdessen ein Video schicken");

    await expect.poll(() => dialog()?.querySelector("h2")?.textContent).toBe("Video schicken");
  });

  it("ends the spinner with the general error on an unexpected failure", async () => {
    const { openSheet, click, api, alert, address, text } = await mountControl();
    const make = api.share.bind(api);
    api.share = () => Promise.reject(new Error("boom"));

    await openSheet();
    expect(alert()?.textContent).toContain("Etwas ist schiefgegangen.");
    expect(text()).not.toContain("Der Link wird erstellt …");
    expect(errors.splice(0)).toEqual([new Error("boom")]);
    api.share = make;
    await click("Erneut versuchen");

    expect(alert()).toBeNull();
    expect(address()).not.toBeNull();
  });

  it("makes no new link after the link was turned off", async () => {
    const { openSheet, click, dialog, toasts, row, api } = await mountControl({ shared: LINK });
    await openSheet();

    await click("Link ausschalten");
    expect(dialog()?.querySelector("h2")?.textContent).toBe("Link ausschalten?");
    expect(dialog()?.textContent).toContain("„Sommer 2025“");
    await click("Link ausschalten");

    expect(toasts).toEqual(["Link ausgeschaltet"]);
    expect(row()?.textContent).toContain("Link schicken");
    expect(dialog()?.querySelector("h2")?.textContent).toBe("Teilen");
    expect(api.shared).toBeNull();
    expect(api.expiries).toEqual([]);
  });
});
