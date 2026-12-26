import { PAGE_JPEG_QUALITY, pageSizeById, type PageSizeId } from "../html-export/plan";
import type { PictureScaler } from "../html-export/ports";
import { fitsWithin, fitWithin, type Size } from "../import/downscale";
import { MediaNotFoundError, type SlideshowStore } from "../library/library-store";
import { withPicturesAfterCardRemoval } from "../library/slideshow-edits-cards";
import type { StoredMusic, StoredPicture, StoredSlideshow } from "../library/stored-slideshow";
import type { HttpLinkCopyClient } from "./http-link-copy-client";
import type { LinkCopies } from "./link-copies";
import {
  asLinkCopyError,
  LINK_COPY_FAILURE,
  LinkCopyError,
  type LinkCopyFailure,
} from "./link-copy-error";
import { serverDocumentFor, type ServerDocument } from "./server-document";
import { ServerLibraryNotFoundError, type ServerLibraryClient } from "./server-library-client";

/** The web page export's Full HD size, enough for the screen a link is watched on. */
const LINK_COPY_SIZE = "sharp" as const satisfies PageSizeId;
const NEW_COPY_REVISION = 1;
/** What the server takes for a JPEG (server_library/PICTURE_FILES.md, The files). */
const JPEG_START: readonly number[] = [0xff, 0xd8, 0xff];

type DeviceMedia = Pick<SlideshowStore, "pictureBlob" | "musicBlob">;

export interface LinkCopyPorts {
  readonly client: Pick<HttpLinkCopyClient, keyof HttpLinkCopyClient>;
  readonly music: Pick<ServerLibraryClient, "uploadMusic">;
  readonly scaler: PictureScaler;
  /** The SHA-256 of the bytes as 64 lower-case hex digits. */
  hash(picture: Blob): Promise<string>;
  readonly store: DeviceMedia;
  readonly copies: LinkCopies;
  now(): Date;
}

export interface LinkCopyProgress {
  /** Pictures now on the server, also those it already had. */
  readonly done: number;
  readonly count: number;
  /** The bytes of those pictures and of the songs sent, to compare with `estimateLinkCopy`. */
  readonly bytesDone: number;
}

/** Why a picture is left out: the server keeps no clip (ADR-0034). */
export const VIDEO_CLIP = "video" as const;

export interface PublishedLinkCopy {
  readonly copyId: string;
  readonly leftOut: readonly { readonly pictureId: string; readonly reason: typeof VIDEO_CLIP }[];
}

/** Makes or renews the copy (share_link/DEVICE_COPY.md); a failure is a `LinkCopyError`. */
export async function publishLinkCopy(
  slideshow: StoredSlideshow,
  ports: LinkCopyPorts,
  onProgress: (progress: LinkCopyProgress) => void,
  signal?: AbortSignal,
): Promise<PublishedLinkCopy> {
  const stills = slideshow.pictures.filter(isStill);
  if (stills.length === 0) throw new LinkCopyError(LINK_COPY_FAILURE.noPictures);
  try {
    signal?.throwIfAborted();
    const { copyId, revision } = await openCopy(slideshow, ports);
    let bytesDone = 0;
    const sha256ByPicture = new Map<string, string>();
    for (const picture of stills) {
      signal?.throwIfAborted();
      const jpeg = await linkCopyJpeg(picture, ports);
      const sha256 = await ports.hash(jpeg);
      if (!(await ports.client.hasPicture(copyId, sha256))) {
        signal?.throwIfAborted();
        await ports.client.putPicture(copyId, sha256, jpeg);
      }
      sha256ByPicture.set(picture.id, sha256);
      bytesDone += jpeg.size;
      onProgress({ done: sha256ByPicture.size, count: stills.length, bytesDone });
    }
    const songs: StoredMusic[] = [];
    for (const song of slideshow.songs) {
      const audio = await songAudio(song, ports.store);
      signal?.throwIfAborted();
      songs.push({ ...song, id: await ports.music.uploadMusic(audio, song.mimeType) });
      bytesDone += audio.size;
      onProgress({ done: stills.length, count: stills.length, bytesDone });
    }
    signal?.throwIfAborted();
    const document = linkCopyDocument(slideshow, sha256ByPicture, songs);
    await ports.client.replace(copyId, revision, document);
    // A Cancel during the replace leaves the copy unfinished, to be renewed by the next try.
    signal?.throwIfAborted();
    ports.copies.set(slideshow.id, { copyId, madeAt: ports.now().toISOString(), finished: true });
    const clips = slideshow.pictures.filter((picture) => !isStill(picture));
    return { copyId, leftOut: clips.map(({ id }) => ({ pictureId: id, reason: VIDEO_CLIP })) };
  } catch (error) {
    throw asLinkCopyError(error);
  }
}

/** The bytes a copy is expected to take: each picture's in proportion to the pixels it keeps. */
export async function estimateLinkCopy(
  slideshow: Pick<StoredSlideshow, "pictures" | "songs">,
  store: DeviceMedia,
): Promise<number> {
  const sizes = await Promise.all([
    ...slideshow.pictures.filter(isStill).map(async (picture) => {
      const { size } = await pictureBytes(picture, store);
      const scaled = scaledSizeOf(picture);
      return scaled === undefined
        ? size
        : (size * scaled.width * scaled.height) / (picture.width * picture.height);
    }),
    ...slideshow.songs.map(async (song) => (await songAudio(song, store)).size),
  ]);
  return Math.round(sizes.reduce((total, size) => total + size, 0));
}

/** The copy's document with the uploaded pictures and songs; a card on another picture moves. */
function linkCopyDocument(
  slideshow: StoredSlideshow,
  sha256ByPicture: ReadonlyMap<string, string>,
  songs: readonly StoredMusic[],
): ServerDocument {
  const kept = slideshow.pictures.filter(({ id }) => sha256ByPicture.has(id));
  const others = slideshow.pictures.filter(({ id }) => !sha256ByPicture.has(id));
  const otherIds = new Set(others.map(({ id }) => id));
  const shown = withPicturesAfterCardRemoval(slideshow, kept, otherIds);
  return serverDocumentFor({ ...shown, songs }, sha256ByPicture);
}

function isStill(picture: StoredPicture): boolean {
  return picture.video === undefined;
}

/** The remembered copy while the server still has it, else a new, empty one. */
async function openCopy(
  slideshow: StoredSlideshow,
  ports: LinkCopyPorts,
): Promise<{ readonly copyId: string; readonly revision: number }> {
  const remembered = ports.copies.get(slideshow.id);
  if (remembered !== undefined) {
    const { copyId } = remembered;
    try {
      return { copyId, revision: await ports.client.revisionOf(copyId) };
    } catch (error) {
      if (!(error instanceof ServerLibraryNotFoundError)) throw error;
    }
  }
  const copyId = await ports.client.create(linkCopyDocument(slideshow, new Map(), []));
  ports.copies.set(slideshow.id, { copyId, madeAt: ports.now().toISOString(), finished: false });
  return { copyId, revision: NEW_COPY_REVISION };
}

/** The size the picture is scaled down to; `undefined` when it already fits. */
function scaledSizeOf(picture: StoredPicture): Size | undefined {
  const { bound } = pageSizeById(LINK_COPY_SIZE);
  return fitsWithin(picture, bound) ? undefined : fitWithin(picture, bound);
}

/** The picture as the copy holds it: its stored JPEG, or one made of the stored picture. */
async function linkCopyJpeg(
  picture: StoredPicture,
  { store, scaler }: LinkCopyPorts,
): Promise<Blob> {
  const stored = await pictureBytes(picture, store);
  const scaled = scaledSizeOf(picture);
  if (scaled === undefined && (await isJpeg(stored))) return stored;
  try {
    return await scaler.scale(stored, scaled ?? picture, PAGE_JPEG_QUALITY);
  } catch (error) {
    throw new LinkCopyError(LINK_COPY_FAILURE.pictureUnreadable, { cause: error });
  }
}

/** A picture from a .glissando file may be PNG or WebP, and storage may lose the blob's type. */
async function isJpeg(picture: Blob): Promise<boolean> {
  const start = new Uint8Array(await picture.slice(0, JPEG_START.length).arrayBuffer());
  return JPEG_START.every((byte, index) => start[index] === byte);
}

function pictureBytes({ id }: StoredPicture, store: DeviceMedia): Promise<Blob> {
  return onDevice(store.pictureBlob(id), LINK_COPY_FAILURE.pictureMissing);
}

function songAudio({ id }: StoredMusic, store: DeviceMedia): Promise<Blob> {
  return onDevice(store.musicBlob(id), LINK_COPY_FAILURE.songMissing);
}

async function onDevice(media: Promise<Blob>, missing: LinkCopyFailure): Promise<Blob> {
  try {
    return await media;
  } catch (error) {
    if (error instanceof MediaNotFoundError) throw new LinkCopyError(missing, { cause: error });
    throw error;
  }
}
