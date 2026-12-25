import "../../styles/tokens.css";
import "../../styles/base.css";
import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { previewWith } from "../sample-music/testing/sample-preview-fixtures";
import { buttonNamed } from "../testing/by-role";
import { mountEditor, slideshowOfSongs, text, unmountEditor } from "./music-editor-harness";

afterEach(() => {
  unmountEditor();
  delete document.documentElement.dataset["theme"];
});

const USUAL_WHY = "Füge einen Song hinzu oder mehrere";
const OFFLINE_WHY =
  "Glissandos Songs brauchen beim ersten Mal eine Verbindung. " +
  "Füge eine eigene Datei hinzu oder komm wieder, wenn du online bist.";

/** The empty editor with sample music on; `lookedUp` settles once the card knows the device. */
function mountEmpty({
  online,
  onDevice = false,
  failure,
}: {
  online: boolean;
  onDevice?: boolean;
  failure?: Error;
}) {
  const lookups: Promise<boolean>[] = [];
  const { preview, network } = previewWith({
    hasMusic: () => {
      const lookup = failure === undefined ? Promise.resolve(onDevice) : Promise.reject(failure);
      lookups.push(lookup);
      return lookup;
    },
  });
  network.go(online);
  const { calls } = mountEditor(slideshowOfSongs([]), undefined, undefined, preview);
  const lookedUp = async (): Promise<void> => {
    flushSync();
    expect(lookups.length).toBeGreaterThan(0);
    await Promise.allSettled(lookups);
    // A new task runs after every pending reaction to the lookups.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    flushSync();
  };
  return { calls, network, lookedUp };
}

describe("MusicEditorScreen without music", () => {
  it("says there is no music yet and offers to add a song", () => {
    const { calls } = mountEditor(slideshowOfSongs([]));

    expect(text(".empty")).toContain("Noch keine Musik");
    expect(document.querySelector(".wave")).toBeNull();
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    const picked = new DataTransfer();
    picked.items.add(new File(["x"], "Low Tide.mp3"));
    if (input !== null) {
      input.files = picked.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }

    expect(buttonNamed(document, "Song hinzufügen")).toBeDefined();
    expect(calls.added).toEqual(["Low Tide.mp3"]);
  });

  it("says Glissando's songs need a connection when offline with no song on the device", async () => {
    const { lookedUp } = mountEmpty({ online: false });
    await lookedUp();

    expect(text(".empty")).toContain("Noch keine Musik");
    expect(text(".empty")).toContain(OFFLINE_WHY);
    expect(text(".empty")).not.toContain(USUAL_WHY);
  });

  it("goes back to the usual text when the connection returns", async () => {
    const { network, lookedUp } = mountEmpty({ online: false });
    await lookedUp();
    expect(text(".empty")).toContain(OFFLINE_WHY);

    network.go(true);
    flushSync();

    expect(text(".empty")).toContain(USUAL_WHY);
  });

  it("keeps the usual text offline when a sample song is on the device", async () => {
    const { lookedUp } = mountEmpty({ online: false, onDevice: true });
    await lookedUp();

    expect(text(".empty")).toContain(USUAL_WHY);
  });

  it("keeps the usual text and reports the error when the device's songs cannot be read", async () => {
    const failure = new Error("storage unreadable");
    const { calls, lookedUp } = mountEmpty({ online: false, failure });
    await lookedUp();

    expect(calls.errors).toEqual([failure]);
    expect(text(".empty")).toContain(USUAL_WHY);
  });

  it("keeps the usual text when sample music is turned off", () => {
    mountEditor(slideshowOfSongs([]));
    flushSync();

    expect(text(".empty")).toContain(USUAL_WHY);
  });

  it.each([
    { width: 320, height: 640, theme: "light" },
    { width: 320, height: 640, theme: "dark" },
    { width: 412, height: 915, theme: "light" },
    { width: 412, height: 915, theme: "dark" },
  ])(
    "shows the offline text without sideways scrolling at $width px, $theme",
    async ({ width, height, theme }) => {
      await page.viewport(width, height);
      document.documentElement.dataset["theme"] = theme;
      const { lookedUp } = mountEmpty({ online: false });
      await lookedUp();

      expect(text(".empty")).toContain(OFFLINE_WHY);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        document.documentElement.clientWidth,
      );
    },
  );
});
