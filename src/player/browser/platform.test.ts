import { afterEach, describe, expect, it, vi } from "vitest";
import { AudioElementMusic } from "./platform";
import { SOURCE_ATTRIBUTE } from "./release-audio";

/** What the teardown touches, recording the calls. */
class FakeAudioElement extends EventTarget {
  readyState = 0;
  seeking = false;
  error: MediaError | null = null;
  preload = "";
  readonly calls: string[] = [];
  pause = () => void this.calls.push("pause");
  removeAttribute = (name: string) => void this.calls.push(`removeAttribute ${name}`);
  load = () => void this.calls.push("load");
}

describe("AudioElementMusic dispose", () => {
  afterEach(() => vi.unstubAllGlobals());

  const RELEASED = ["pause", `removeAttribute ${SOURCE_ATTRIBUTE}`, "load"];

  function disposedWhile(readyState: number, seeking = false): FakeAudioElement {
    const audio = new FakeAudioElement();
    audio.readyState = readyState;
    audio.seeking = seeking;
    vi.stubGlobal("Audio", function () {
      return audio;
    });
    new AudioElementMusic("blob:song").dispose();
    return audio;
  }

  it("takes the source off a song whose metadata has arrived", () => {
    expect(disposedWhile(1).calls).toEqual([
      "pause",
      `removeAttribute ${SOURCE_ATTRIBUTE}`,
      "load",
    ]);
  });

  it.each(["loadedmetadata", "error"])(
    "keeps the source of a song still loading until its %s event",
    (event) => {
      const audio = disposedWhile(0);
      expect(audio.calls).toEqual(["pause"]);

      audio.dispatchEvent(new Event(event));

      expect(audio.calls).toEqual(["pause", `removeAttribute ${SOURCE_ATTRIBUTE}`, "load"]);
    },
  );

  // A song played again after its end loads anew, with its metadata still there.
  it.each(["seeked", "error"])("keeps the source of a seeking song until its %s event", (event) => {
    const audio = disposedWhile(4, true);
    expect(audio.calls).toEqual(["pause"]);

    audio.seeking = false;
    audio.dispatchEvent(new Event(event));

    expect(audio.calls).toEqual(RELEASED);
  });

  it("keeps the source while a seek made during loading is still under way", () => {
    const audio = disposedWhile(0);
    audio.readyState = 1;
    audio.seeking = true;
    audio.dispatchEvent(new Event("loadedmetadata"));
    expect(audio.calls).toEqual(["pause"]);

    audio.seeking = false;
    audio.dispatchEvent(new Event("seeked"));

    expect(audio.calls).toEqual(RELEASED);
  });
});
