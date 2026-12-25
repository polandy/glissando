import { flushSync } from "svelte";
import { page } from "vitest/browser";
import type { PictureLength } from "../../library/picture-length";
import type { SlideshowMood } from "../../library/slideshow-mood";
import type { StoredMusic, StoredSlideshow } from "../../library/stored-slideshow";
import { setUp as setUpEditor } from "../editing/editor-test-harness";
import { slideshowDetails } from "../library-views/library-views";
import { previewPorts, setUp, text } from "../screens/slideshow/mood-sheet-browser-harness";

// A generated 1×1 pixel: no real picture is used in this test (CLAUDE.md).
const PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

export const song = (durationMs: number): StoredMusic => ({
  id: "m1",
  fileName: "Sommer.mp3",
  durationMs,
  mimeType: "audio/mpeg",
});

export const section = () => page.getByRole("region", { name: "Bilddauer" });
/** What the section says, without the unseen wordings that reserve its height. */
export function sectionText(): string {
  const shown = section().element().cloneNode(true) as Element; // cast: a clone of an element
  shown.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
  return text(shown);
}
export const slider = () =>
  page.getByRole("slider", { name: "Bilddauer" }).element() as HTMLInputElement;
export const radio = (name: string | RegExp) =>
  section().getByRole("radio", { name }).element() as HTMLButtonElement;
export const radios = () => section().getByRole("radio").elements();
export const repeatButton = () =>
  section().getByRole("button", { name: "Musik wiederholen" }).element() as HTMLButtonElement;

export function drag(seconds: number): void {
  const input = slider();
  input.value = String(seconds);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  flushSync();
}

export function release(): void {
  slider().dispatchEvent(new Event("change", { bubbles: true }));
  flushSync();
}

const shownDetails = (stored: StoredSlideshow) => slideshowDetails(stored, () => PIXEL, "de-DE");

/** The sheet over a real editor of four pictures, with `music` or without. */
export async function edited(mood: SlideshowMood | undefined, music: StoredMusic | null = null) {
  const context = await setUpEditor(["a", "b", "c", "d"], music);
  context.editor.mood.set(mood);
  const stored = () => context.editor.slideshow;
  const sheet = setUp(shownDetails(stored()), previewPorts(stored(), context.store));
  const show = () => {
    sheet.props.slideshow = shownDetails(stored());
    sheet.props.previewPorts = previewPorts(stored(), context.store);
    flushSync();
  };
  sheet.props.onMood = (chosen: SlideshowMood | undefined) => {
    context.editor.mood.set(chosen);
    show();
  };
  sheet.props.onSeconds = (seconds: number) => {
    context.editor.mood.setSeconds(seconds);
    show();
  };
  sheet.props.onPictureLength = (length: PictureLength | undefined) => {
    context.editor.mood.setPictureLength(length);
    show();
  };
  sheet.props.onRepeatMusic = () => {
    context.editor.repeatMusicToTheEnd();
    show();
  };
  show();
  const undo = () => {
    context.toaster.act();
    show();
  };
  return { ...context, sheet, stored, show, undo };
}
