import type { LibraryStore } from "../../library/library-store";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { PictureMissingFromImmichError } from "../../server-library/server-slideshow-store";
import type { PlayerFailure } from "../player/player-failure";
import type { PrepareRendition } from "../player/prepare/prepared-pictures";
import type { PlaybackQuality } from "../settings/playback-quality";
import type { SlideshowHome } from "./slideshow-storage";

/** The slideshow as played: the pictures Immich no longer has are skipped. */
export function playedPictures(
  stored: StoredSlideshow,
  missing: ReadonlySet<string>,
): StoredSlideshow {
  if (!stored.pictures.some(({ id }) => missing.has(id))) return stored;
  return { ...stored, pictures: stored.pictures.filter(({ id }) => !missing.has(id)) };
}

/** A server rendition may be made from a large original, so more load ahead; one on phones. */
const PICTURES_AHEAD: Readonly<Record<SlideshowHome, number>> = { server: 3, device: 1 };

/** How many slides playing loads beyond the last one on screen. */
export function picturesAheadFor(home: SlideshowHome): number {
  return PICTURES_AHEAD[home];
}

export type PictureFailure =
  | { readonly kind: "skip"; readonly pictureId: string }
  | { readonly kind: "stop"; readonly failure: PlayerFailure };

/** A server picture Immich lacks is skipped; any other server failure means Immich is silent. */
export function pictureFailureFor(home: SlideshowHome, cause: unknown): PictureFailure {
  if (home === "device") return { kind: "stop", failure: "picture" };
  return cause instanceof PictureMissingFromImmichError
    ? { kind: "skip", pictureId: cause.pictureId }
    : { kind: "stop", failure: "immich" };
}

/** 1440 is Immich's preview, 4K a rendition made on the device from the original (ADR-0027). */
export function serverRenditionFor(
  store: Pick<LibraryStore, "pictureBlob" | "playbackPictureBlob">,
  quality: PlaybackQuality,
): PrepareRendition {
  return quality === "4k"
    ? (id, signal) => store.pictureBlob(id, signal)
    : (id, signal) => store.playbackPictureBlob(id, signal);
}
