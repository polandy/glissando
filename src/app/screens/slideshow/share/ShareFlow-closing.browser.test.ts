import "../../../../styles/tokens.css";
import "../../../../styles/base.css";
import { flushSync, tick } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { destroyShare, mountShare } from "./testing/mount-share";

afterEach(destroyShare);

describe("Closing the Share sheets", () => {
  it("closes everything with Schließen and gives the focus back to the Share button", async () => {
    const { dialog, option, labelled, press, calls, shareButton } = await mountShare();
    await press(option("Video schicken"));

    await press(labelled("Schließen"));

    expect(dialog()).toBeNull();
    expect(calls.closed).toBe(1);
    expect(document.activeElement).toBe(shareButton());
  });

  it("goes back to the chooser with Esc in a nested sheet, and closes with the next Esc", async () => {
    const { dialog, option, heading, press, calls } = await mountShare();
    await press(option("Video schicken"));
    expect(heading()).not.toBe("Teilen");

    dialog()?.dispatchEvent(new Event("cancel", { cancelable: true }));
    await tick();
    flushSync();

    expect(heading()).toBe("Teilen");
    expect(option("Video schicken")).toBeDefined();
    expect(calls.closed).toBe(0);

    dialog()?.dispatchEvent(new Event("cancel", { cancelable: true }));
    await tick();
    flushSync();

    expect(dialog()).toBeNull();
    expect(calls.closed).toBe(1);
  });

  it("goes back to the chooser with Esc in the file sheet", async () => {
    const { dialog, option, heading, press } = await mountShare();
    await press(option("Ganze Diashow speichern"));
    expect(heading()).toBe("Ganze Diashow speichern");

    dialog()?.dispatchEvent(new Event("cancel", { cancelable: true }));
    await tick();
    flushSync();

    expect(heading()).toBe("Teilen");
  });

  it("closes everything with a tap on the scrim in a nested sheet", async () => {
    const { dialog, option, press, calls } = await mountShare();
    await press(option("Ganze Diashow speichern"));

    dialog()?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await tick();
    flushSync();

    expect(dialog()).toBeNull();
    expect(calls.closed).toBe(1);
  });
});
