import { afterEach, describe, expect, it, vi } from "vitest";
import { probeMusic } from "./music-probe";

class FakeAudioElement extends EventTarget {
  readyState = 0;
  error: MediaError | null = null;
  readonly calls: string[] = [];
  removeAttribute = (name: string) => void this.calls.push(`removeAttribute ${name}`);
  load = () => void this.calls.push("load");
}

describe("probeMusic aborted while the file loads", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the source until the element's metadata arrives", async () => {
    const audio = new FakeAudioElement();
    vi.stubGlobal("document", { createElement: () => audio });
    const controller = new AbortController();

    const probing = probeMusic(new File(["x"], "song.mp3"), controller.signal);
    controller.abort(new DOMException("cancelled", "AbortError"));
    await expect(probing).rejects.toMatchObject({ name: "AbortError" });
    expect(audio.calls).toEqual([]);

    audio.dispatchEvent(new Event("loadedmetadata"));

    expect(audio.calls).toEqual(["removeAttribute src", "load"]);
  });
});
