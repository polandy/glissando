import type { MusicBeats } from "../src/beats/music-beats";
import type { MusicLoudness } from "../src/loudness/measure-loudness";
import type { StoredFocus } from "../src/library/picture-focus";
import { SLIDESHOW_KIND } from "../src/server-library/slideshow-kind";
import type {
  LibraryRepository,
  MusicRecord,
  PictureRecord,
  ShareLink,
  SlideshowRecord,
} from "./library-repository";

interface PictureFocusEntry {
  readonly stored: StoredFocus;
  readonly foundAt: number;
}

/** A `LibraryRepository` in memory, for the handler's tests; `recordedSince` as in the schema step. */
export function createMemoryRepository(recordedSince = 0): LibraryRepository {
  // Insertion order is the tiebreak of equal creation times.
  let slideshows = new Map<string, SlideshowRecord>();
  let music = new Map<string, MusicRecord>();
  let musicBeats = new Map<string, MusicBeats>();
  let musicLoudness = new Map<string, MusicLoudness>();
  let shareLinks = new Map<string, ShareLink>();
  let pictureFocus = new Map<string, PictureFocusEntry>();
  let pictures: PictureRecord[] = [];
  const isPicture = (slideshowId: string, sha256: string) => (record: PictureRecord) =>
    record.slideshowId === slideshowId && record.sha256 === sha256;
  const picturesOf = (slideshowId: string) =>
    pictures
      .filter((record) => record.slideshowId === slideshowId)
      .sort((a, b) => a.sha256.localeCompare(b.sha256));

  const pictureBytesOf = (slideshowId: string) =>
    picturesOf(slideshowId).reduce((total, record) => total + record.bytes, 0);

  const isMusicReferenced = (id: string): boolean =>
    [...slideshows.values()].some(({ document }) =>
      document.slideshow.songs.some((song) => song.musicId === id),
    );

  const isPictureReferenced = (id: string): boolean =>
    [...slideshows.values()].some(({ document }) =>
      document.slideshow.pictures.some((picture) => picture.immichAssetId === id),
    );

  return {
    inTransaction(work) {
      const before = {
        slideshows: new Map(slideshows),
        music: new Map(music),
        musicBeats: new Map(musicBeats),
        musicLoudness: new Map(musicLoudness),
        shareLinks: new Map(shareLinks),
        pictureFocus: new Map(pictureFocus),
        pictures: [...pictures],
      };
      try {
        return work();
      } catch (error) {
        slideshows = before.slideshows;
        music = before.music;
        musicBeats = before.musicBeats;
        musicLoudness = before.musicLoudness;
        shareLinks = before.shareLinks;
        pictureFocus = before.pictureFocus;
        pictures = before.pictures;
        throw error;
      }
    },
    listSlideshows: () =>
      [...slideshows.values()]
        .filter(({ kind }) => kind === SLIDESHOW_KIND.slideshow)
        .reverse()
        .sort((a, b) => b.createdAt - a.createdAt),
    findSlideshow: (id) => slideshows.get(id),
    insertSlideshow(record) {
      slideshows.set(record.id, record);
    },
    updateSlideshow(id, revision, document) {
      const record = slideshows.get(id);
      if (record === undefined) {
        throw new Error(`no slideshow ${id} to update`);
      }
      slideshows.set(id, { ...record, revision, document });
    },
    deleteSlideshow(id) {
      slideshows.delete(id);
      shareLinks.delete(id);
      pictures = pictures.filter((record) => record.slideshowId !== id);
    },
    share(id, link) {
      shareLinks.set(id, link);
    },
    changeShareExpiry(id, expiresAt) {
      const link = shareLinks.get(id);
      if (link === undefined) throw new Error(`slideshow "${id}" has no share link to change`);
      const { token, createdAt, lastOpenedDay } = link;
      shareLinks.set(id, {
        token,
        createdAt,
        ...(expiresAt !== undefined && { expiresAt }),
        ...(lastOpenedDay !== undefined && { lastOpenedDay }),
      });
    },
    unshare(id) {
      shareLinks.delete(id);
    },
    shareOf: (id) => shareLinks.get(id),
    noteShareOpened(id, day) {
      const link = shareLinks.get(id);
      if (link === undefined || link.lastOpenedDay === day) return false;
      shareLinks.set(id, { ...link, lastOpenedDay: day });
      return true;
    },
    opensRecordedSince: () => recordedSince,
    slideshowByShareToken(token) {
      const shared = [...shareLinks].find(([, link]) => link.token === token);
      return shared === undefined ? undefined : slideshows.get(shared[0]);
    },
    findMusic: (id) => music.get(id),
    insertMusic(record) {
      music.set(record.id, record);
    },
    countMusicWithHash: (hash) =>
      [...music.values()].filter((record) => record.hash === hash).length,
    deleteMusic(id) {
      music.delete(id);
      musicBeats.delete(id);
      musicLoudness.delete(id);
    },
    findMusicBeats: (id) => musicBeats.get(id),
    putMusicBeats(id, beats) {
      musicBeats.set(id, beats);
    },
    findMusicLoudness: (id) => musicLoudness.get(id),
    putMusicLoudness(id, loudness) {
      musicLoudness.set(id, loudness);
    },
    restartMusicGrace(id, time) {
      const record = music.get(id);
      if (record !== undefined) {
        music.set(id, { ...record, uploadedAt: time });
      }
    },
    isMusicReferenced,
    unreferencedMusicUploadedBefore: (time) =>
      [...music.values()]
        .filter(({ id, uploadedAt }) => uploadedAt < time && !isMusicReferenced(id))
        .map(({ id }) => id),
    findPictureFocus(assetIds) {
      const found = new Map<string, StoredFocus>();
      for (const id of assetIds) {
        const entry = pictureFocus.get(id);
        if (entry !== undefined) {
          found.set(id, entry.stored);
        }
      }
      return found;
    },
    putPictureFocus(id, stored, foundAt) {
      const current = pictureFocus.get(id);
      if (current !== undefined && current.stored.detector > stored.detector) {
        return "newerKept";
      }
      pictureFocus.set(id, { stored, foundAt });
      return "stored";
    },
    isPictureReferenced,
    deletePictureFocus(id) {
      pictureFocus.delete(id);
    },
    outdatedLinkCopies: ({ createdBefore, expiredBefore }) =>
      [...slideshows.values()]
        .filter(({ id, kind, createdAt }) => {
          if (kind !== SLIDESHOW_KIND.linkCopy) return false;
          const link = shareLinks.get(id);
          return link === undefined
            ? createdAt < createdBefore
            : link.expiresAt !== undefined && link.expiresAt < expiredBefore;
        })
        .map(({ id }) => id),
    linkCopiesWithLink: () =>
      [...shareLinks]
        .reverse()
        .sort(([, a], [, b]) => b.createdAt - a.createdAt)
        .flatMap(([id, share]) => {
          const copy = slideshows.get(id);
          return copy?.kind === SLIDESHOW_KIND.linkCopy
            ? [{ id, document: copy.document, pictureBytes: pictureBytesOf(id), share }]
            : [];
        }),
    listPictures: picturesOf,
    findPicture: (slideshowId, sha256) => pictures.find(isPicture(slideshowId, sha256)),
    insertPicture(record) {
      pictures.push(record);
    },
    deletePicture(slideshowId, sha256) {
      const matches = isPicture(slideshowId, sha256);
      pictures = pictures.filter((record) => !matches(record));
    },
    pictureBytesOf,
  };
}
