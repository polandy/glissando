import { describe, expect, it } from "vitest";
import { jpeg, sha256 } from "../../server/testing/link-copy";
import type { StoredCard } from "../library/stored-slideshow";
import { MemoryLibraryStore } from "../library/testing/memory-store";
import {
  estimateLinkCopy,
  VIDEO_CLIP,
  publishLinkCopy,
  type LinkCopyPorts,
  type LinkCopyProgress,
} from "./link-copy";
import { LINK_COPY_FAILURE, LinkCopyError } from "./link-copy-error";
import { devicePicture, linkCopyHarness } from "./testing/link-copy-harness";
import { serverSlideshow } from "./testing/server-store-harness";

const COPY = "/api/library/slideshows/<id>";
const HEAD_ABSENT = `HEAD ${COPY}/pictures/<sha256> 404`;
const HEAD_THERE = `HEAD ${COPY}/pictures/<sha256> 200`;
const PUT_PICTURE = `PUT ${COPY}/pictures/<sha256> 201`;
const CREATE = "POST /api/library/slideshows 201";
const READ = `GET ${COPY} 200`;
const REPLACE = `PUT ${COPY} 200`;

const SONG = { id: "song", fileName: "Walzer.m4a", durationMs: 60000, mimeType: "audio/mp4" };
const TWO = serverSlideshow({ id: "show", pictures: [devicePicture("p1"), devicePicture("p2")] });
const WITH_SONG = { ...TWO, songs: [SONG] };
const LARGE = devicePicture("large", { width: 3840, height: 2160 });
const CLIP = devicePicture("clip", {
  video: { mediaId: "clip-file", sourceMs: 9000, startMs: 0, endMs: 5000 },
});
const ignore = () => undefined;

const rejection = (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    () => new Error("expected the upload to fail"),
    (error: unknown) => error,
  );

const cardOver = (pictureId: string): StoredCard => ({
  title: "Lake",
  style: "classic",
  position: "centre",
  entrance: "rise",
  background: { kind: "picture", pictureId, fade: 30, tint: "dark" },
  motion: false,
});

describe("publishLinkCopy", () => {
  it("creates the copy, uploads each picture once and then the document", async () => {
    const { ports, requests, documentOf, service } = await linkCopyHarness(WITH_SONG);

    const { copyId, leftOut } = await publishLinkCopy(WITH_SONG, ports, ignore);

    const picture = [HEAD_ABSENT, PUT_PICTURE];
    const song = "POST /api/library/music 201";
    expect(requests()).toEqual([CREATE, ...picture, ...picture, song, REPLACE]);
    expect(leftOut).toEqual([]);
    expect(documentOf(copyId)).toMatchObject({
      pictures: [1, 2].map((fill) => ({ storedPicture: { sha256: sha256(jpeg(fill)) } })),
      songs: [{ fileName: SONG.fileName }],
    });
    const madeAt = new Date(service.now()).toISOString();
    expect(ports.copies.get("show")).toEqual({ copyId, madeAt, finished: true });
  });

  it("scales a picture over the sharp size down to at most 1920 px", async () => {
    const shown = { ...TWO, pictures: [LARGE] };
    const { ports, service } = await linkCopyHarness(shown);

    const { copyId } = await publishLinkCopy(shown, ports, ignore);

    const scaled = new Uint8Array([...jpeg(1), ...new TextEncoder().encode("1920x1080@0.85")]);
    expect(service.repository.listPictures(copyId)).toMatchObject([{ sha256: sha256(scaled) }]);
  });

  it("sends a stored PNG that fits the sharp size as a JPEG of its own size", async () => {
    const { ports, service, store } = await linkCopyHarness(TWO);
    const png = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" });
    await store.putPicture("p2", { display: png, thumbnail: png });
    const encoded = new Uint8Array([...jpeg(9), ...new TextEncoder().encode("1600x900@0.85")]);
    const scaler: LinkCopyPorts["scaler"] = {
      scale: (_picture, { width, height }, quality) =>
        Promise.resolve(new Blob([jpeg(9), `${width}x${height}@${quality}`])),
    };

    const { copyId } = await publishLinkCopy(TWO, { ...ports, scaler }, ignore);

    const stored = service.repository.listPictures(copyId).map((picture) => picture.sha256);
    expect(stored.toSorted()).toEqual([sha256(jpeg(1)), sha256(encoded)].toSorted());
  });

  it("keeps the slideshow's settings and drops the chapters and the Immich origin", async () => {
    const settings = { ownOrder: true, mood: "calm", repeatMusic: true } as const;
    const own = { durationMs: 8000, transition: "cut", alone: true } as const;
    const shown = {
      ...TWO,
      ...settings,
      automaticChaptersOff: true as const,
      pictures: [
        devicePicture("p1", { caption: "Pier", immichAssetId: "asset-1" }),
        devicePicture("p2", own),
      ],
      openingCard: cardOver("p2"),
    };
    const { ports, documentOf } = await linkCopyHarness(shown);

    const { copyId } = await publishLinkCopy(shown, ports, ignore);

    const document = documentOf(copyId);
    expect(document).toMatchObject({
      title: shown.title,
      ...settings,
      pictures: [{ caption: "Pier" }, own],
      openingCard: { title: "Lake", background: { pictureIndex: 1 } },
    });
    expect(document.pictures[0]).not.toHaveProperty("immichAssetId");
    expect(document).not.toHaveProperty("automaticChaptersOff");
  });

  it("skips a picture the server already has", async () => {
    const { ports, requests } = await linkCopyHarness(TWO);
    const first = await publishLinkCopy(TWO, ports, ignore);
    requests();

    const again = await publishLinkCopy(TWO, ports, ignore);

    expect(again.copyId).toBe(first.copyId);
    expect(requests()).toEqual([READ, HEAD_THERE, HEAD_THERE, REPLACE]);
  });

  it("reports progress after each picture", async () => {
    const { ports } = await linkCopyHarness(WITH_SONG);
    const reported: LinkCopyProgress[] = [];

    await publishLinkCopy(WITH_SONG, ports, (progress) => reported.push(progress));

    expect(reported).toEqual([
      { done: 1, count: 2, bytesDone: 4 },
      { done: 2, count: 2, bytesDone: 8 },
      { done: 2, count: 2, bytesDone: 12 },
    ]);
  });

  it("leaves video clips out and says so", async () => {
    const shown = { ...TWO, pictures: [CLIP, ...TWO.pictures], openingCard: cardOver("clip") };
    const { ports, documentOf } = await linkCopyHarness(shown);

    const { copyId, leftOut } = await publishLinkCopy(shown, ports, ignore);

    expect(leftOut).toEqual([{ pictureId: "clip", reason: VIDEO_CLIP }]);
    const { pictures, openingCard } = documentOf(copyId);
    expect(pictures.map(({ fileName }) => fileName)).toEqual(["p1.jpg", "p2.jpg"]);
    expect(openingCard?.background).toMatchObject({ pictureIndex: 0 });
  });

  it("stops on abort and resumes without sending again", async () => {
    const { ports, requests, service } = await linkCopyHarness(TWO);
    const abort = new AbortController();

    const stopped = publishLinkCopy(TWO, ports, () => abort.abort(), abort.signal);

    expect(await rejection(stopped)).toBe(abort.signal.reason);
    expect(requests()).toEqual([CREATE, HEAD_ABSENT, PUT_PICTURE]);
    const entry = ports.copies.get("show");
    expect(entry).toMatchObject({ finished: false });

    service.advanceClock(1000);
    const { copyId } = await publishLinkCopy(TWO, ports, ignore);

    expect(copyId).toBe(entry?.copyId);
    expect(requests()).toEqual([READ, HEAD_THERE, HEAD_ABSENT, PUT_PICTURE, REPLACE]);
    const madeAt = new Date(service.now()).toISOString();
    expect(ports.copies.get("show")).toEqual({ copyId, madeAt, finished: true });
  });

  it("sends nothing more once aborted while a picture or a song is prepared", async () => {
    const { ports, requests } = await linkCopyHarness(WITH_SONG);
    const { store } = ports;
    const abort = new AbortController();
    const hash = (picture: Blob) => (abort.abort(), ports.hash(picture));
    const abortLater = new AbortController();
    const musicBlob = (id: string) => (abortLater.abort(), store.musicBlob(id));
    const slowSong = { pictureBlob: (id: string) => store.pictureBlob(id), musicBlob };

    await rejection(publishLinkCopy(WITH_SONG, { ...ports, hash }, ignore, abort.signal));
    expect(requests()).toEqual([CREATE, HEAD_ABSENT]);

    const later = { ...ports, store: slowSong };
    await rejection(publishLinkCopy(WITH_SONG, later, ignore, abortLater.signal));
    const picture = [HEAD_ABSENT, PUT_PICTURE];
    expect(requests()).toEqual([READ, ...picture, ...picture]);
  });

  it("does not replace the document once aborted during the last upload", async () => {
    const { ports, requests } = await linkCopyHarness(TWO);
    const abort = new AbortController();
    const onProgress = ({ done, count }: LinkCopyProgress) => {
      if (done === count) abort.abort();
    };

    const stopped = publishLinkCopy(TWO, ports, onProgress, abort.signal);

    expect(await rejection(stopped)).toBe(abort.signal.reason);
    expect(requests()).toEqual([CREATE, HEAD_ABSENT, PUT_PICTURE, HEAD_ABSENT, PUT_PICTURE]);
    expect(ports.copies.get("show")).toMatchObject({ finished: false });
  });

  it("makes a new copy once the server no longer has the remembered one", async () => {
    const { ports, requests } = await linkCopyHarness(TWO);
    ports.copies.set("show", { copyId: "gone", madeAt: "2026-01-01T00:00:00Z", finished: true });

    const { copyId } = await publishLinkCopy(TWO, ports, ignore);

    expect(requests().slice(0, 2)).toEqual(["GET /api/library/slideshows/gone 404", CREATE]);
    expect(ports.copies.get("show")).toMatchObject({ copyId, finished: true });
  });
});

describe("publishLinkCopy, failures", () => {
  it("refuses a slideshow of clips only before anything is sent", async () => {
    const clips = { ...TWO, pictures: [CLIP] };
    const { ports, requests } = await linkCopyHarness(clips);

    const error = await rejection(publishLinkCopy(clips, ports, ignore));

    expect(error).toMatchObject({ reason: LINK_COPY_FAILURE.noPictures });
    expect(requests()).toEqual([]);
  });

  it("reports a quota error as such", async () => {
    const { ports, pictureUploads } = await linkCopyHarness(TWO);
    pictureUploads.answer = () => Response.json({ error: "quotaExceeded" }, { status: 507 });

    const error = await rejection(publishLinkCopy(TWO, ports, ignore));

    expect(error).toBeInstanceOf(LinkCopyError);
    expect(error).toMatchObject({ reason: LINK_COPY_FAILURE.quotaExceeded });
    expect(ports.copies.get("show")).toMatchObject({ finished: false });
  });

  it.each([
    { status: 507, reason: LINK_COPY_FAILURE.serverStorageFull },
    { status: 404, reason: LINK_COPY_FAILURE.copyGone },
    { status: 413, reason: LINK_COPY_FAILURE.refused },
    { status: 502, reason: LINK_COPY_FAILURE.serverUnavailable },
  ])("reports a picture answered $status as $reason", async ({ status, reason }) => {
    const { ports, pictureUploads } = await linkCopyHarness(TWO);
    pictureUploads.answer = () => new Response("", { status });

    expect(await rejection(publishLinkCopy(TWO, ports, ignore))).toMatchObject({ reason });
  });

  it("reports a server that does not answer", async () => {
    const { ports, control } = await linkCopyHarness(TWO);
    control.down = true;

    const error = await rejection(publishLinkCopy(TWO, ports, ignore));

    expect(error).toMatchObject({ reason: LINK_COPY_FAILURE.serverUnavailable });
    expect(ports.copies.get("show")).toBeUndefined();
  });

  it("reports what this device misses or cannot scale, naming nothing private", async () => {
    const shown = { ...WITH_SONG, pictures: [LARGE] };
    const { ports } = await linkCopyHarness(shown);
    const empty = new MemoryLibraryStore();
    const pictureBlob = (id: string) => ports.store.pictureBlob(id);
    const musicBlob = (id: string) => empty.musicBlob(id);
    const scaler = { scale: () => Promise.reject(new Error("no decoder")) };

    for (const [broken, reason] of [
      [{ store: empty }, LINK_COPY_FAILURE.pictureMissing],
      [{ store: { pictureBlob, musicBlob } }, LINK_COPY_FAILURE.songMissing],
      [{ scaler }, LINK_COPY_FAILURE.pictureUnreadable],
    ] as const) {
      const error = await rejection(publishLinkCopy(shown, { ...ports, ...broken }, ignore));
      expect(error).toMatchObject({ reason, message: `the link copy failed: ${reason}` });
    }
  });
});

describe("estimateLinkCopy", () => {
  it("estimates the bytes before sending", async () => {
    const shown = { ...WITH_SONG, pictures: [devicePicture("p1"), LARGE, CLIP] };
    const { ports, requests } = await linkCopyHarness(shown);

    // 4 bytes as they are, 4 at a quarter of the pixels, 4 of the song; the clip counts nothing.
    expect(await estimateLinkCopy(shown, ports.store)).toBe(9);
    expect(requests()).toEqual([]);
  });
});
