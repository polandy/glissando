import type { StoredPicture, StoredSlideshow } from "../library/stored-slideshow";
import { GLISSANDO_FORMAT_VERSION, ownMusicFields } from "../glissando-file/glissando-manifest";
import { cardFromManifest, cardToManifest } from "../glissando-file/manifest-card";
import {
  DocumentFormatError,
  readObject,
  readText,
  type JsonObject,
} from "../glissando-file/document-values";
import {
  readPictures,
  readSlideshowFields,
  readSongs,
  type MusicFields,
  type PictureFields,
  type SlideshowFields,
} from "../glissando-file/slideshow-fields";
import { readMusicFields, readPictureFields } from "../glissando-file/slideshow-fields-media";
import {
  OLDEST_SERVER_DOCUMENT_FORMAT_VERSION,
  SERVER_DOCUMENT_FORMAT_VERSION,
  isReadableServerVersion,
  migrateServerSlideshow,
  serverKeys,
} from "./server-document-versions";
import { SLIDESHOW_KIND, type SlideshowKind } from "./slideshow-kind";

const SERVER_DOCUMENT_FORMAT_ID = "glissando-server";
export { OLDEST_SERVER_DOCUMENT_FORMAT_VERSION, SERVER_DOCUMENT_FORMAT_VERSION };
const CURRENT_KEYS = serverKeys(SERVER_DOCUMENT_FORMAT_VERSION);
/** Every key a current server document's slideshow, each picture and each song may carry. */
export const SERVER_SLIDESHOW_KEYS: readonly string[] = CURRENT_KEYS.slideshow;
export const SERVER_PICTURE_KEYS: readonly string[] = CURRENT_KEYS.picture;
export const SERVER_MUSIC_KEYS: readonly string[] = CURRENT_KEYS.music;

/** A server document's picture fields: no resolved `place` yet, the `focus` kept beside it. */
export type ServerPicture = Omit<PictureFields, "place" | "focus"> & PictureSource;

/** Where a picture's bytes are: an Immich asset, or a file the server stores itself (ADR-0070). */
type PictureSource =
  | { readonly immichAssetId: string; readonly storedPicture?: undefined }
  | { readonly storedPicture: { readonly sha256: string }; readonly immichAssetId?: undefined };

const SLIDESHOW_PATH = "slideshow";
const SHA256_HEX = /^[0-9a-f]{64}$/;
/** How the app names a stored picture: this, then its hash. */
const STORED_PICTURE_ID_PREFIX = "stored-";

export interface ServerMusic extends MusicFields {
  /** The server's id of the uploaded file. */
  readonly musicId: string;
}

/** A server document's slideshow fields: no trip chapters yet. */
export interface ServerSlideshow extends Omit<
  SlideshowFields,
  "automaticChaptersOff" | "chapterEdits" | "addedChapters"
> {
  readonly pictures: readonly ServerPicture[];
  /** The playlist, in play order; empty for no music (ADR-0023). */
  readonly songs: readonly ServerMusic[];
}

/** A slideshow on the Glissando server, shared by app and server (SERVER_DOCUMENT.md). */
export interface ServerDocument {
  readonly format: typeof SERVER_DOCUMENT_FORMAT_ID;
  readonly formatVersion: typeof SERVER_DOCUMENT_FORMAT_VERSION;
  readonly slideshow: ServerSlideshow;
}

/** Untrusted JSON, else a `DocumentFormatError`; only a link copy may have no picture. */
export function readServerDocument(
  json: unknown,
  kind: SlideshowKind = SLIDESHOW_KIND.slideshow,
): ServerDocument {
  const root = readObject(json, "", ["format", "formatVersion", SLIDESHOW_PATH]);
  if (root["format"] !== SERVER_DOCUMENT_FORMAT_ID) {
    throw new DocumentFormatError("format", `"${SERVER_DOCUMENT_FORMAT_ID}"`, root["format"]);
  }
  const version = root["formatVersion"];
  if (!isReadableServerVersion(version)) {
    throw new DocumentFormatError(
      "formatVersion",
      `a whole number from ${OLDEST_SERVER_DOCUMENT_FORMAT_VERSION} to ${SERVER_DOCUMENT_FORMAT_VERSION}`,
      version,
    );
  }
  const path = SLIDESHOW_PATH;
  const keys = serverKeys(version);
  const show = readObject(
    migrateServerSlideshow(root["slideshow"], version, path),
    path,
    keys.slideshow,
  );
  const { pictures: listed } = show;
  const pictures =
    kind === SLIDESHOW_KIND.linkCopy && Array.isArray(listed) && listed.length === 0
      ? []
      : readPictures(show, path, (picture, picturePath) =>
          readPicture(picture, picturePath, keys.picture),
        );
  refuseRepeatedAssets(pictures, path);
  const songs = readSongs(show, path, (song, songPath) => readMusic(song, songPath, keys.music));
  refuseRepeatedMusicIds(songs, path);
  return {
    format: SERVER_DOCUMENT_FORMAT_ID,
    formatVersion: SERVER_DOCUMENT_FORMAT_VERSION,
    slideshow: {
      ...readSlideshowFields(show, path, pictures.length),
      pictures,
      songs,
    },
  };
}

function refuseRepeatedMusicIds(songs: readonly ServerMusic[], path: string): void {
  const seen = new Set<string>();
  for (const [index, { musicId }] of songs.entries()) {
    if (seen.has(musicId)) {
      throw new DocumentFormatError(
        `${path}.songs[${index}].musicId`,
        "a music no other song has",
        musicId,
      );
    }
    seen.add(musicId);
  }
}

function readPicture(value: unknown, path: string, keys: readonly string[]): ServerPicture {
  const picture = readObject(value, path, keys);
  return {
    ...readPictureFields(picture, path, GLISSANDO_FORMAT_VERSION),
    ...readPictureSource(picture, path),
  };
}

function readPictureSource(picture: JsonObject, path: string): PictureSource {
  const { immichAssetId, storedPicture } = picture;
  if (storedPicture === undefined) {
    return { immichAssetId: readText(immichAssetId, `${path}.immichAssetId`) };
  }
  if (immichAssetId !== undefined) {
    const both = { immichAssetId, storedPicture };
    throw new DocumentFormatError(path, "immichAssetId or storedPicture, not both", both);
  }
  const { sha256 } = readObject(storedPicture, `${path}.storedPicture`, ["sha256"]);
  if (typeof sha256 !== "string" || !SHA256_HEX.test(sha256)) {
    throw new DocumentFormatError(
      `${path}.storedPicture.sha256`,
      "64 lower-case hex digits",
      sha256,
    );
  }
  return { storedPicture: { sha256 } };
}

/** A stored picture may repeat: two pictures of a device slideshow can be the same file. */
function refuseRepeatedAssets(pictures: readonly ServerPicture[], path: string): void {
  const seen = new Set<string>();
  for (const [index, { immichAssetId }] of pictures.entries()) {
    if (immichAssetId === undefined) continue;
    if (seen.has(immichAssetId)) {
      throw new DocumentFormatError(
        `${path}.pictures[${index}].immichAssetId`,
        "an asset no other picture has",
        immichAssetId,
      );
    }
    seen.add(immichAssetId);
  }
}

function readMusic(value: unknown, path: string, keys: readonly string[]): ServerMusic {
  const music = readObject(value, path, keys);
  return {
    ...readMusicFields(music, path),
    musicId: readText(music["musicId"], `${path}.musicId`),
  };
}

/** Throws if a picture is neither an Immich asset nor stored on the server; each song is named by its `musicId`. */
export function serverDocumentFor(
  slideshow: StoredSlideshow,
  /** The hash of each picture that is a stored file whatever its origin, by the picture's id. */
  sha256ByPicture: ReadonlyMap<string, string> = new Map(),
): ServerDocument {
  const pictureIds = slideshow.pictures.map((picture) => picture.id);
  const openingCard = cardToManifest(slideshow.openingCard, pictureIds);
  const closingCard = cardToManifest(slideshow.closingCard, pictureIds);
  return {
    format: SERVER_DOCUMENT_FORMAT_ID,
    formatVersion: SERVER_DOCUMENT_FORMAT_VERSION,
    slideshow: {
      title: slideshow.title,
      createdAt: slideshow.createdAt,
      secondsPerPicture: slideshow.secondsPerPicture,
      ...(slideshow.pictureLength === undefined ? {} : { pictureLength: slideshow.pictureLength }),
      ...(slideshow.ownOrder ? { ownOrder: true } : {}),
      ...(slideshow.transition === undefined ? {} : { transition: slideshow.transition }),
      ...(slideshow.portraitPictures === undefined
        ? {}
        : { portraitPictures: slideshow.portraitPictures }),
      ...(slideshow.look === undefined ? {} : { look: slideshow.look }),
      ...(slideshow.mood === undefined ? {} : { mood: slideshow.mood }),
      ...(slideshow.motion === undefined ? {} : { motion: slideshow.motion }),
      ...(slideshow.energyPacing ? { energyPacing: true } : {}),
      ...(slideshow.repeatMusic ? { repeatMusic: true } : {}),
      pictures: slideshow.pictures.map((picture) =>
        serverPictureFor(picture, sha256ByPicture.get(picture.id)),
      ),
      songs: slideshow.songs.map((song) => ({
        musicId: song.id,
        fileName: song.fileName,
        durationMs: song.durationMs,
        mimeType: song.mimeType,
        ...ownMusicFields(song),
      })),
      ...(slideshow.betweenSongs === undefined ? {} : { betweenSongs: slideshow.betweenSongs }),
      ...(openingCard === undefined ? {} : { openingCard }),
      ...(closingCard === undefined ? {} : { closingCard }),
    },
  };
}

function serverPictureFor(picture: StoredPicture, sha256: string | undefined): ServerPicture {
  const source = sha256 === undefined ? pictureSourceOf(picture) : { storedPicture: { sha256 } };
  return { ...pictureFieldsOf(picture), ...source };
}

function pictureSourceOf({ id, immichAssetId, fileName }: StoredPicture): PictureSource {
  if (immichAssetId !== undefined) {
    return { immichAssetId };
  }
  const sha256 = id.slice(STORED_PICTURE_ID_PREFIX.length);
  if (id.startsWith(STORED_PICTURE_ID_PREFIX) && SHA256_HEX.test(sha256)) {
    return { storedPicture: { sha256 } };
  }
  throw new Error(
    `picture "${fileName}" (${id}) has no immichAssetId and is not stored on the server: a server slideshow holds no other picture`,
  );
}

function pictureFieldsOf(picture: PictureFields): PictureFields {
  return {
    capturedAt: picture.capturedAt,
    width: picture.width,
    height: picture.height,
    fileName: picture.fileName,
    colours: picture.colours,
    ...(picture.kenBurns === undefined ? {} : { kenBurns: picture.kenBurns }),
    ...(picture.caption === undefined ? {} : { caption: picture.caption }),
    ...(picture.durationMs === undefined ? {} : { durationMs: picture.durationMs }),
    ...(picture.transition === undefined ? {} : { transition: picture.transition }),
    ...(picture.alone ? { alone: true } : {}),
  };
}

/** The server slideshow `id` as the app keeps it; a picture's id names its source. */
export function storedSlideshowFrom(id: string, document: ServerDocument): StoredSlideshow {
  const {
    pictures,
    songs,
    openingCard: manifestOpeningCard,
    closingCard: manifestClosingCard,
    ...settings
  } = document.slideshow;
  const storedPictures = pictures.map((picture) => ({
    ...pictureFieldsOf(picture),
    ...(picture.storedPicture === undefined
      ? { id: picture.immichAssetId, immichAssetId: picture.immichAssetId }
      : { id: `${STORED_PICTURE_ID_PREFIX}${picture.storedPicture.sha256}` }),
  }));
  const pictureIds = storedPictures.map((picture) => picture.id);
  const openingCard = cardFromManifest(manifestOpeningCard, pictureIds);
  const closingCard = cardFromManifest(manifestClosingCard, pictureIds);
  return {
    id,
    ...settings,
    pictures: storedPictures,
    songs: songs.map((song) => ({
      id: song.musicId,
      fileName: song.fileName,
      durationMs: song.durationMs,
      mimeType: song.mimeType,
      ...ownMusicFields(song),
    })),
    ...(openingCard === undefined ? {} : { openingCard }),
    ...(closingCard === undefined ? {} : { closingCard }),
  };
}
