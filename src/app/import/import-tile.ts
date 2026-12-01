import type { StoredPicture } from "../../library/stored-slideshow";
import type { PictureTile } from "../screens/view-models";

/** Always alone and motionless: those choices belong to the picture editor. */
export function importPictureTile(picture: StoredPicture, thumbnailUrl: string): PictureTile {
  return {
    id: picture.id,
    thumbnailUrl,
    capturedAt: picture.capturedAt,
    ...(picture.video === undefined ? {} : { clipMs: picture.video.endMs - picture.video.startMs }),
    ownMotion: false,
    ownDurationMs: null,
    ownTransition: null,
    pairedWithNumber: null,
    rejoinsWithNumber: null,
    blurredFill: false,
    alone: picture.alone === true,
    colours: picture.colours,
  };
}
