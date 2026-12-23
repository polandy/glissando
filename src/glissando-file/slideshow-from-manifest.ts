import type { StoredMusic, StoredPicture, StoredSlideshow } from "../library/stored-slideshow";
import { ownMusicFields, type ManifestSlideshow } from "./glissando-manifest";
import { cardFromManifest } from "./manifest-card";
import { addedChaptersFromManifest, chapterEditsFromManifest } from "./manifest-chapters";
import { storedVideo } from "./manifest-video";

/** One entry per picture and song in play order; clips keyed by container path. */
export interface ManifestMediaIds {
  readonly pictureIds: readonly string[];
  readonly songIds: readonly string[];
  readonly clipIds: ReadonlyMap<string, string>;
}

/** Identity differs between a library write (fresh ids) and `index.html` (entry paths as ids). */
export type MappedSlideshow = Omit<StoredSlideshow, "id" | "title" | "createdAt">;

/** Shared by `writeGlissandoFile` and `index.html` playing straight from the unpacked folder. */
export function slideshowFromManifest(
  slideshow: ManifestSlideshow,
  ids: ManifestMediaIds,
): MappedSlideshow {
  const pictures = slideshow.pictures.map((picture, index): StoredPicture => {
    const id = ids.pictureIds[index];
    if (id === undefined) {
      throw new Error(`picture ${index} has no id: pass one id per picture`);
    }
    return {
      id,
      capturedAt: picture.capturedAt,
      width: picture.width,
      height: picture.height,
      fileName: picture.fileName,
      colours: picture.colours,
      ...(picture.kenBurns === undefined ? {} : { kenBurns: picture.kenBurns }),
      ...(picture.caption === undefined ? {} : { caption: picture.caption }),
      ...(picture.durationMs === undefined ? {} : { durationMs: picture.durationMs }),
      ...(picture.transition === undefined ? {} : { transition: picture.transition }),
      ...(picture.immichAssetId === undefined ? {} : { immichAssetId: picture.immichAssetId }),
      ...(picture.fileBytes === undefined ? {} : { fileBytes: picture.fileBytes }),
      ...(picture.alone === true ? { alone: true } : {}),
      ...(picture.video === undefined ? {} : { video: storedVideo(picture.video, ids.clipIds) }),
      ...(picture.place === undefined ? {} : { place: picture.place }),
    };
  });
  const songs = slideshow.songs.map((song, index): StoredMusic => {
    const id = ids.songIds[index];
    if (id === undefined) {
      throw new Error(`song ${index} has no id: pass one id per song`);
    }
    return {
      id,
      fileName: song.fileName,
      durationMs: song.durationMs,
      mimeType: song.mimeType,
      ...ownMusicFields(song),
    };
  });
  const pictureIds = pictures.map((picture) => picture.id);
  const openingCard = cardFromManifest(slideshow.openingCard, pictureIds);
  const closingCard = cardFromManifest(slideshow.closingCard, pictureIds);
  const chapterEdits = chapterEditsFromManifest(slideshow.chapterEdits, pictureIds);
  const addedChapters = addedChaptersFromManifest(slideshow.addedChapters, pictureIds);
  return {
    pictures,
    ...(slideshow.ownOrder ? { ownOrder: true } : {}),
    ...(slideshow.pictureLength === undefined ? {} : { pictureLength: slideshow.pictureLength }),
    ...(slideshow.portraitPictures === undefined
      ? {}
      : { portraitPictures: slideshow.portraitPictures }),
    ...(slideshow.transition === undefined ? {} : { transition: slideshow.transition }),
    ...(slideshow.look === undefined ? {} : { look: slideshow.look }),
    ...(slideshow.mood === undefined ? {} : { mood: slideshow.mood }),
    ...(slideshow.motion === undefined ? {} : { motion: slideshow.motion }),
    ...(slideshow.energyPacing ? { energyPacing: true } : {}),
    songs,
    ...(slideshow.betweenSongs === undefined ? {} : { betweenSongs: slideshow.betweenSongs }),
    ...(slideshow.repeatMusic ? { repeatMusic: true } : {}),
    secondsPerPicture: slideshow.secondsPerPicture,
    ...(openingCard === undefined ? {} : { openingCard }),
    ...(closingCard === undefined ? {} : { closingCard }),
    ...(slideshow.automaticChaptersOff ? { automaticChaptersOff: true } : {}),
    ...(chapterEdits === undefined ? {} : { chapterEdits }),
    ...(addedChapters === undefined ? {} : { addedChapters }),
  };
}
