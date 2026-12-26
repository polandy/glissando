import { CAPTION_RULE, isCaption } from "../player/caption";
import { checkOwnKenBurns, InvalidOwnKenBurnsError, motionPath } from "../library/own-ken-burns";
import { checkOwnDurationMs, checkTransitionChoice } from "../library/own-timing";
import { isHexColour, type PictureColours } from "../library/picture-colours";
import {
  checkMusicFadeMs,
  checkMusicTrim,
  checkMusicVolumeDb,
  checkPictureChanges,
  checkSampleTrack,
  InvalidOwnMusicError,
} from "../library/own-music";
import type { StoredFocus } from "../library/picture-focus";
import { readStoredFocus } from "../library/read-stored-focus";
import type { Place } from "../places/nearest-place";
import {
  CAPTION_FROM_VERSION,
  FOCUS_FROM_VERSION,
  SHARPNESS_FROM_VERSION,
  MUSIC_TRIM_FROM_VERSION,
  MUSIC_VOLUME_FROM_VERSION,
  OWN_KEN_BURNS_FROM_VERSION,
  OWN_TIMING_FROM_VERSION,
  PICTURE_CHANGES_FROM_VERSION,
  PLACE_FROM_VERSION,
  PORTRAIT_PICTURES_FROM_VERSION,
  SAMPLE_TRACK_FROM_VERSION,
} from "./glissando-manifest";
import {
  DocumentFormatError,
  readDateTime,
  readObject,
  readPositiveInteger,
  readSongMediaType,
  readText,
  type JsonObject,
} from "./document-values";
import { readOwnTiming, type MusicFields, type PictureFields } from "./slideshow-fields";

/** A picture's and a track's own fields, split out of `slideshow-fields.ts` for its size. */

/** The picture keys a `.glissando` file carries and a server document refuses. */
export const PLACE_KEY = "place";
export const FOCUS_KEY = "focus";

export function pictureKeys(version: number): string[] {
  return [
    "capturedAt",
    "width",
    "height",
    "fileName",
    "colours",
    ...(version >= OWN_KEN_BURNS_FROM_VERSION ? ["kenBurns"] : []),
    ...(version >= CAPTION_FROM_VERSION ? ["caption"] : []),
    ...(version >= OWN_TIMING_FROM_VERSION ? ["durationMs", "transition"] : []),
    ...(version >= PORTRAIT_PICTURES_FROM_VERSION ? ["alone"] : []),
    ...(version >= PLACE_FROM_VERSION ? [PLACE_KEY] : []),
    ...(version >= FOCUS_FROM_VERSION ? [FOCUS_KEY] : []),
  ];
}

export function readPictureFields(
  picture: JsonObject,
  path: string,
  version: number,
): PictureFields {
  const { kenBurns, caption, durationMs, transition, alone, place, focus } = picture;
  if (alone !== undefined && alone !== true) {
    throw new DocumentFormatError(`${path}.alone`, "true or absent", alone);
  }
  return {
    capturedAt: readDateTime(picture["capturedAt"], `${path}.capturedAt`),
    width: readPositiveInteger(picture["width"], `${path}.width`),
    height: readPositiveInteger(picture["height"], `${path}.height`),
    fileName: readText(picture["fileName"], `${path}.fileName`),
    colours: readPictureColours(picture["colours"], `${path}.colours`),
    ...(kenBurns === undefined ? {} : { kenBurns: readOwnKenBurns(kenBurns, path) }),
    ...(caption === undefined ? {} : { caption: readCaption(caption, `${path}.caption`) }),
    ...(durationMs === undefined
      ? {}
      : { durationMs: readOwnTiming(checkOwnDurationMs, durationMs, path) }),
    ...(transition === undefined
      ? {}
      : { transition: readOwnTiming(checkTransitionChoice, transition, path) }),
    ...(alone === true ? { alone: true } : {}),
    ...(place === undefined ? {} : { place: readPlace(place, `${path}.place`) }),
    ...(focus === undefined ? {} : { focus: readFocusOf(focus, `${path}.focus`, version) }),
  };
}

export function musicKeys(version: number): string[] {
  return [
    "fileName",
    "durationMs",
    "mimeType",
    ...(version >= MUSIC_TRIM_FROM_VERSION ? ["trim", "fadeInMs", "fadeOutMs"] : []),
    ...(version >= PICTURE_CHANGES_FROM_VERSION ? ["pictureChanges"] : []),
    ...(version >= MUSIC_VOLUME_FROM_VERSION ? ["volumeDb"] : []),
    ...(version >= SAMPLE_TRACK_FROM_VERSION ? ["sampleTrack"] : []),
  ];
}

export function readMusicFields(music: JsonObject, path: string): MusicFields {
  const durationMs = music["durationMs"];
  if (typeof durationMs !== "number" || !Number.isInteger(durationMs) || durationMs <= 0) {
    throw new DocumentFormatError(
      `${path}.durationMs`,
      "a positive whole number of milliseconds",
      durationMs,
    );
  }
  const { trim, fadeInMs, fadeOutMs, pictureChanges, volumeDb, sampleTrack } = music;
  return {
    fileName: readText(music["fileName"], `${path}.fileName`),
    durationMs,
    mimeType: readSongMediaType(music["mimeType"], `${path}.mimeType`),
    ...readOwnMusic(path, () => ({
      ...(trim === undefined ? {} : { trim: checkMusicTrim(trim, durationMs, path) }),
      ...(fadeInMs === undefined ? {} : { fadeInMs: checkMusicFadeMs(fadeInMs, "fadeInMs", path) }),
      ...(fadeOutMs === undefined
        ? {}
        : { fadeOutMs: checkMusicFadeMs(fadeOutMs, "fadeOutMs", path) }),
      ...(pictureChanges === undefined
        ? {}
        : { pictureChanges: checkPictureChanges(pictureChanges, path) }),
      ...(volumeDb === undefined ? {} : { volumeDb: checkMusicVolumeDb(volumeDb, path) }),
      ...(sampleTrack === undefined ? {} : { sampleTrack: checkSampleTrack(sampleTrack, path) }),
    })),
  };
}

/** `value` as a picture's stored colours; throws `DocumentFormatError` naming the bad field. */
function readPictureColours(value: unknown, path: string): PictureColours {
  const colours = readObject(value, path, ["veil", "accent"]);
  const veil = colours["veil"];
  const accent = colours["accent"];
  if (!isHexColour(veil)) {
    throw new DocumentFormatError(`${path}.veil`, "a #RRGGBB colour", veil);
  }
  if (!isHexColour(accent)) {
    throw new DocumentFormatError(`${path}.accent`, "a #RRGGBB colour", accent);
  }
  return { veil, accent };
}

/** `value` as a picture's resolved place; throws `DocumentFormatError` naming the bad field. */
function readPlace(value: unknown, path: string): Place {
  const place = readObject(value, path, ["name", "latitude", "longitude"]);
  const { latitude, longitude } = place;
  if (typeof latitude !== "number" || latitude < -90 || latitude > 90) {
    throw new DocumentFormatError(`${path}.latitude`, "a number from -90 to 90", latitude);
  }
  if (typeof longitude !== "number" || longitude < -180 || longitude > 180) {
    throw new DocumentFormatError(`${path}.longitude`, "a number from -180 to 180", longitude);
  }
  return { name: readText(place["name"], `${path}.name`), latitude, longitude };
}

function readCaption(value: unknown, path: string): string {
  if (!isCaption(value)) {
    throw new DocumentFormatError(path, CAPTION_RULE, value);
  }
  return value;
}

function readOwnKenBurns(value: unknown, path: string) {
  try {
    return checkOwnKenBurns(value, path);
  } catch (error) {
    if (error instanceof InvalidOwnKenBurnsError) {
      throw new DocumentFormatError(
        motionPath(`${path}.kenBurns`, error.path),
        error.expected,
        error.actual,
      );
    }
    throw error;
  }
}

export function readOwnMusic<Fields>(path: string, read: () => Fields): Fields {
  try {
    return read();
  } catch (error) {
    if (error instanceof InvalidOwnMusicError) {
      throw new DocumentFormatError(`${path}.${error.field}`, error.expected, error.actual);
    }
    throw error;
  }
}

function readFocusOf(value: unknown, path: string, version: number): StoredFocus {
  const stored = readStoredFocus(value, path);
  if (version < SHARPNESS_FROM_VERSION && stored.focus.sharpness !== undefined) {
    throw new DocumentFormatError(
      `${path}.focus.sharpness`,
      `absent before format version ${SHARPNESS_FROM_VERSION}`,
      stored.focus.sharpness,
    );
  }
  return stored;
}
