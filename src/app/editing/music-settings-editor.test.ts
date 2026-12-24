import { describe, expect, it } from "vitest";
import type { StoredMusic } from "../../library/stored-slideshow";
import { setUp } from "./editor-test-harness";

const SUGGESTED: StoredMusic = {
  id: "m1",
  fileName: "m1.mp3",
  durationMs: 60_000,
  mimeType: "audio/mpeg",
  sampleTrack: "before-the-world-awakens",
};

async function marked() {
  const harness = await setUp(["a"], [SUGGESTED]);
  harness.chosenSongMarks.add("show");
  return harness;
}

type Edit = (editor: Awaited<ReturnType<typeof marked>>["editor"]) => void;

const MUSIC_EDITS: readonly [string, Edit][] = [
  ["adding a song", (editor) => editor.addSongs([{ ...SUGGESTED, id: "m2" }])],
  ["removing a song", (editor) => editor.removeSong("m1")],
  ["moving a song", (editor) => editor.moveSong("m1", 0)],
  ["the excerpt", (editor) => editor.setMusicTrim("m1", { startMs: 1000, endMs: 9000 })],
  ["the fade in", (editor) => editor.setMusicFadeIn("m1", 2000)],
  ["the fade out", (editor) => editor.setMusicFadeOut("m1", 2000)],
  ["the volume", (editor) => editor.setMusicVolume("m1", -3)],
  ["repeat", (editor) => editor.setRepeatMusic(true)],
];

describe("SlideshowEditor, the mark on a suggested song", () => {
  it.each(MUSIC_EDITS)("drops the mark on %s", async (_name, edit) => {
    const { editor, chosenSongMarks } = await marked();

    edit(editor);

    expect(chosenSongMarks.has("show")).toBe(false);
  });

  it("drops the mark on the first music edit and leaves it dropped after undo", async () => {
    const { editor, toaster, chosenSongMarks } = await marked();

    editor.removeSong("m1");
    toaster.current?.action?.run();
    await editor.settled();

    expect(editor.slideshow.songs.map(({ id }) => id)).toEqual(["m1"]);
    expect(chosenSongMarks.has("show")).toBe(false);
  });
});
