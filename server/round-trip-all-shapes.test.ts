import { describe, expect, it } from "vitest";
import { EVERY_FIELD_SLIDESHOW } from "../src/glissando-file/testing/every-field-fixture";
import type { StoredPicture, StoredSlideshow } from "../src/library/stored-slideshow";
import { parseSlideshow } from "../src/player/parse-slideshow";
import {
  SLIDESHOW_FORMAT_VERSION,
  type Card,
  type MusicTrack,
  type PictureSlide,
  type Slideshow,
  type SlideVideo,
} from "../src/player/slideshow";
import {
  readServerDocument,
  serverDocumentFor,
  storedSlideshowFrom,
  SERVER_MUSIC_KEYS,
  SERVER_PICTURE_KEYS,
  SERVER_SLIDESHOW_KEYS,
} from "../src/server-library/server-document";
import { shareDocumentOf } from "./share-document";

/** A new field fails to compile in a fixture below, and fails the key checks, until it is set. */
type Complete<T> = { readonly [K in keyof T]-?: Exclude<T[K], undefined> };

const FRAMING = { zoom: 1.5, centerX: 0.3, centerY: 0.7 };
const KEN_BURNS = {
  from: FRAMING,
  to: { zoom: 2, centerX: 0.6, centerY: 0.4 },
  easing: "ease-in-out",
} as const;

const PLAYER_CARD: Complete<Card> = {
  title: "Herbst",
  subtitle: "2025",
  style: "classic",
  position: "bottom-left",
  ink: "dark",
  entrance: "words",
  veil: { amount: 0.4, tint: "#102030" },
  enterAtMs: 500,
  revealAtMs: 12_000,
};

/** A ground card has no picture to veil or reveal. */
const GROUND_CARD: Complete<Omit<Card, "veil" | "revealAtMs">> = {
  title: "Ende",
  subtitle: "Danke",
  style: "quiet",
  position: "centre",
  ink: "light",
  entrance: "slow-fade",
  enterAtMs: 200,
};

const PLAYER_VIDEO: Complete<SlideVideo> = {
  src: "clip.mp4",
  startMs: 1000,
  endMs: 6000,
  volume: 0.6,
  duckMusic: false,
};

const PLAYER_TRACK: Complete<MusicTrack> = {
  src: "walzer.m4a",
  atMs: 2000,
  startMs: 12_000,
  endMs: 200_000,
  fadeInMs: 2000,
  fadeOutMs: 5000,
  gain: 0.7,
};

const PICTURE_SLIDE: Complete<Omit<PictureSlide, "video">> = {
  image: { src: "a.jpg", capturedAt: "2025-09-30T10:00:00Z" },
  durationMs: 20_000,
  kenBurns: KEN_BURNS,
  partner: { image: { src: "b.jpg", capturedAt: "2025-10-01T10:00:00Z" }, kenBurns: KEN_BURNS },
  caption: "Am Steg",
  fit: "cover",
  card: PLAYER_CARD,
  transitionToNext: { effect: "dissolve", durationMs: 800 },
};

const VIDEO_SLIDE: Complete<Pick<PictureSlide, "image" | "durationMs" | "kenBurns" | "video">> &
  Pick<PictureSlide, "transitionToNext"> = {
  image: { src: "poster.jpg", capturedAt: "2025-10-02T10:00:00Z" },
  durationMs: 5000,
  kenBurns: {
    from: { zoom: 1, centerX: 0.5, centerY: 0.5 },
    to: { zoom: 1, centerX: 0.5, centerY: 0.5 },
    easing: "linear",
  },
  video: PLAYER_VIDEO,
  transitionToNext: { effect: "zoom-in", durationMs: 500 },
};

const EVERY_FIELD_PLAYER_SHOW: Complete<Slideshow> = {
  formatVersion: SLIDESHOW_FORMAT_VERSION,
  title: "Alles drin",
  music: [PLAYER_TRACK],
  slides: [
    PICTURE_SLIDE,
    VIDEO_SLIDE,
    {
      ground: "#A1B2C3",
      durationMs: 4000,
      card: GROUND_CARD,
    },
  ],
  endFadeMs: 1500,
  look: "warm",
};

const json = <Value>(value: Value): unknown => JSON.parse(JSON.stringify(value));

/** The union of the keys every item carries, so an unset field shows up as a missing key. */
const keysOfAll = (items: readonly object[]): Set<string> =>
  new Set(items.flatMap((item) => Object.keys(item)));

describe("the player shape", () => {
  it("parses a slideshow with every field set into an equal slideshow", () => {
    expect(parseSlideshow(json(EVERY_FIELD_PLAYER_SHOW))).toEqual(EVERY_FIELD_PLAYER_SHOW);
  });

  it("sets every field of a picture slide, a video and a ground slide in the fixture", () => {
    const { slides } = EVERY_FIELD_PLAYER_SHOW;
    const picture = keysOfAll(slides.filter((slide) => "image" in slide));
    expect([...picture].sort()).toEqual(
      [
        "caption",
        "card",
        "durationMs",
        "fit",
        "image",
        "kenBurns",
        "partner",
        "transitionToNext",
        "video",
      ].sort(),
    );
  });
});

const withoutKeys = (item: object, names: readonly string[]): object =>
  Object.fromEntries(Object.entries(item).filter(([key]) => !names.includes(key)));

/** The picture ids the server knows are the Immich asset ids; the fixture's second has none yet. */
const SERVER_ASSET_IDS = new Map([
  ["full-p1", "asset-a1"],
  ["full-p2", "asset-a2"],
]);

const SERVER_FIXTURE: StoredSlideshow = {
  ...EVERY_FIELD_SLIDESHOW,
  pictures: EVERY_FIELD_SLIDESHOW.pictures.map((picture: StoredPicture) => {
    return {
      ...withoutKeys(picture, ["fileBytes"]),
      immichAssetId: SERVER_ASSET_IDS.get(picture.id),
    };
  }) as StoredPicture[],
};

/** What a server document does not carry, by design (SERVER_DOCUMENT.md); every other field must survive. */
const SERVER_WITHHELD = {
  slideshow: ["id", "automaticChaptersOff", "chapterEdits", "addedChapters"],
  picture: ["place", "video", "fileBytes"],
};

/** The stored slideshow with ids swapped to the server's and the withheld fields removed. */
function carriedByServer(show: StoredSlideshow): unknown {
  const ids = SERVER_ASSET_IDS;
  const swapped = JSON.parse(JSON.stringify(show), (_key, value: unknown) =>
    typeof value === "string" ? (ids.get(value) ?? value) : value,
  ) as StoredSlideshow;
  return {
    ...withoutKeys(swapped, SERVER_WITHHELD.slideshow),
    pictures: swapped.pictures.map((picture) => ({
      ...withoutKeys(picture, SERVER_WITHHELD.picture),
      id: picture.immichAssetId,
    })),
  };
}

describe("the server shape", () => {
  const document = serverDocumentFor(SERVER_FIXTURE);

  it("returns every field the server document carries, as an equal slideshow", () => {
    const read = readServerDocument(json(document));
    const stored = storedSlideshowFrom("server-id", read);
    expect(withoutKeys(stored, ["id"])).toEqual(carriedByServer(SERVER_FIXTURE));
  });

  it("returns every field of a link copy, whose pictures are stored on the server", () => {
    const copy: StoredSlideshow = {
      ...SERVER_FIXTURE,
      pictures: SERVER_FIXTURE.pictures.map((picture, index) => ({
        ...withoutKeys(picture, [...SERVER_WITHHELD.picture, "focus", "immichAssetId"]),
        id: `stored-${String(index).repeat(64)}`,
      })) as StoredPicture[],
    };
    const cards = { openingCard: copy.openingCard, closingCard: copy.closingCard };
    const swapped = JSON.parse(
      JSON.stringify(cards)
        .replaceAll("full-p1", `stored-${"0".repeat(64)}`)
        .replaceAll("full-p2", `stored-${"1".repeat(64)}`),
    ) as Partial<StoredSlideshow>;
    const show = { ...copy, ...swapped };

    const read = readServerDocument(json(serverDocumentFor(show)));

    expect(storedSlideshowFrom(show.id, read)).toEqual(
      withoutKeys(show, ["automaticChaptersOff", "chapterEdits", "addedChapters"]),
    );
  });

  it("names every key of the stored slideshow, pictures and songs as carried or withheld", () => {
    const stored = EVERY_FIELD_SLIDESHOW;
    const knownSlideshowKeys = new Set([
      ...SERVER_SLIDESHOW_KEYS,
      ...SERVER_WITHHELD.slideshow,
      "pictures",
      "songs",
    ]);
    expect(Object.keys(stored).filter((key) => !knownSlideshowKeys.has(key))).toEqual([]);
    const pictureKeys = keysOfAll(stored.pictures);
    const knownPictureKeys = new Set([
      ...SERVER_PICTURE_KEYS,
      ...SERVER_WITHHELD.picture,
      "id",
      "immichAssetId",
    ]);
    expect([...pictureKeys].filter((key) => !knownPictureKeys.has(key))).toEqual([]);
    const songKeys = keysOfAll(stored.songs);
    const knownSongKeys = new Set([...SERVER_MUSIC_KEYS, "id"]);
    expect([...songKeys].filter((key) => !knownSongKeys.has(key))).toEqual([]);
  });
});

/** What a share document leaves out of a server document, by design (ADR-0018). */
const SHARE_WITHHELD = {
  slideshow: [] as readonly string[],
  picture: ["fileName", "immichAssetId", "storedPicture"],
  song: ["musicId", "fileName"],
};

describe("the share shape", () => {
  const server = serverDocumentFor(SERVER_FIXTURE).slideshow;
  const shared = shareDocumentOf(server);

  it("keeps every server field but the withheld ones, its dates cut to the month", () => {
    expect(shared).toEqual({
      ...withoutKeys(server, SHARE_WITHHELD.slideshow),
      createdAt: "2025-10-01T00:00:00.000Z",
      pictures: server.pictures.map((picture) => ({
        ...withoutKeys(picture, SHARE_WITHHELD.picture),
        capturedAt: `${picture.capturedAt.slice(0, 7)}-01T00:00:00.000Z`,
      })),
      songs: server.songs.map((song) => withoutKeys(song, SHARE_WITHHELD.song)),
    });
  });
});
