import { afterEach, describe, expect, it, vi } from "vitest";
import { AudioElementMusic } from "./platform";
import { FAILED_EVENT, SEEK_ABANDONED_MS, SOURCE_ATTRIBUTE } from "./release-audio";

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
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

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

  it.each(["loadedmetadata", FAILED_EVENT])(
    "keeps the source of a song still loading until its %s event",
    (event) => {
      const audio = disposedWhile(0);
      expect(audio.calls).toEqual(["pause"]);

      audio.dispatchEvent(new Event(event));

      expect(audio.calls).toEqual(["pause", `removeAttribute ${SOURCE_ATTRIBUTE}`, "load"]);
    },
  );

  // A song played again after its end loads anew, with its metadata still there.
  it.each(["seeked", FAILED_EVENT])(
    "keeps the source of a seeking song until its %s event",
    (event) => {
      const audio = disposedWhile(4, true);
      expect(audio.calls).toEqual(["pause"]);

      audio.seeking = false;
      audio.dispatchEvent(new Event(event));

      expect(audio.calls).toEqual(RELEASED);
    },
  );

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

  // WebKit can leave a seek on a paused song unfinished, with no event ever.
  it.each([
    ["at dispose", 4],
    ["made during loading", 0],
  ])("releases a song whose seek %s never ends, only after the deadline", (_name, readyState) => {
    vi.useFakeTimers();
    const audio = disposedWhile(readyState, true);
    if (readyState === 0) {
      audio.readyState = 1;
      audio.dispatchEvent(new Event("loadedmetadata"));
    }

    vi.advanceTimersByTime(SEEK_ABANDONED_MS - 1);
    expect(audio.calls).toEqual(["pause"]);
    vi.advanceTimersByTime(1);

    expect(audio.calls).toEqual(RELEASED);
  });

  it("releases only once when the seek ends before the deadline", () => {
    vi.useFakeTimers();
    const audio = disposedWhile(4, true);

    audio.seeking = false;
    audio.dispatchEvent(new Event("seeked"));
    vi.advanceTimersByTime(SEEK_ABANDONED_MS);

    expect(audio.calls).toEqual(RELEASED);
  });

  it("never gives up on a song that is still loading", () => {
    vi.useFakeTimers();
    const audio = disposedWhile(0);

    vi.advanceTimersByTime(SEEK_ABANDONED_MS * 2);

    expect(audio.calls).toEqual(["pause"]);
  });
});
