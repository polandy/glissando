import type { ChosenSongMarks } from "../sample-music/chosen-song-marks";
import type { LibraryStore } from "../../library/library-store";
import { SlideshowNotFoundError } from "../../library/library-store";
import type { Navigator } from "../navigation/navigator";
import type { Toaster } from "../toast/toaster";

/** The editor closes first, so no undo stores it again; one deleted elsewhere counts as deleted. */
export async function deleteShownSlideshow(
  store: Pick<LibraryStore, "deleteSlideshow">,
  slideshowId: string,
  editor: { dispose(): void } | null,
  chosenSongMarks: Pick<ChosenSongMarks, "remove">,
  /** What else is kept for the slideshow, such as its running import. */
  ...kept: readonly { forget(slideshowId: string): Promise<void> | void }[]
): Promise<void> {
  editor?.dispose();
  try {
    await store.deleteSlideshow(slideshowId);
  } catch (error) {
    if (!(error instanceof SlideshowNotFoundError)) {
      throw error;
    }
  }
  chosenSongMarks.remove(slideshowId);
  for (const held of kept) await held.forget(slideshowId);
}

/** Leaves the slideshow screen for the library, then says why in a toast shown there. */
export function leaveWithToast(
  ports: { readonly navigator: Pick<Navigator, "back">; readonly toaster: Pick<Toaster, "show"> },
  text: string,
): void {
  ports.navigator.back();
  ports.toaster.show({ text, tone: "info" });
}
