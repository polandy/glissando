import type { StoredPicture, StoredSlideshow } from "../../../library/stored-slideshow";
import { createStorageLinkCopies } from "../../../server-library/link-copies";
import type { LinkCopyProgress, PublishedLinkCopy } from "../../../server-library/link-copy";
import { LinkCopyError, type LinkCopyFailure } from "../../../server-library/link-copy-error";
import type { ShareLink } from "../../../server-library/server-library-client";
import { FakeScheduler } from "../../../ui-kit/testing/fake-scheduler";
import { createMemoryStorage } from "../../testing/memory-storage";
import { copyShareLinkApi } from "../copy-share-link-api";
import { DeviceCopySession } from "../device-copy-session";
import { ShareLinkSession } from "../share-link-session";
import { FakeShareLinkApi } from "./fake-share-link-api";

const COPY_ID = "copy-1";
/** When the fake copy was published: the sheet's "as it was on" date. */
const COPIED_AT = "2026-10-11T09:30:00.000Z";
const TWELVE_MB = 12_000_000;

function still(id: string): StoredPicture {
  return {
    id,
    capturedAt: "2025-07-01T10:00:00Z",
    width: 1600,
    height: 900,
    fileName: `${id}.jpg`,
    colours: { veil: "#404040", accent: "#C0C0C0" },
  };
}

/** A device slideshow of `stills` pictures and `clips` video clips. */
export function deviceSlideshow(stills: number, clips = 0): StoredSlideshow {
  const clip = (index: number): StoredPicture => ({
    ...still(`clip-${String(index)}`),
    video: { mediaId: `clip-${String(index)}`, sourceMs: 9000, startMs: 0, endMs: 5000 },
  });
  return {
    id: "show",
    title: "Sommer am See",
    createdAt: "2025-07-02T08:00:00Z",
    pictures: [
      ...Array.from({ length: stills }, (_, index) => still(`p${String(index)}`)),
      ...Array.from({ length: clips }, (_, index) => clip(index)),
    ],
    songs: [],
    secondsPerPicture: 5,
  };
}

/** A device slideshow's session whose publish runs in memory, held or failed on demand. */
export function fakeDeviceCopySession({
  slideshow = deviceSlideshow(3),
  shared = null as ShareLink | null,
  errors = [] as unknown[],
} = {}) {
  const copies = createStorageLinkCopies(createMemoryStorage(), () => undefined);
  if (shared !== null) {
    copies.set(slideshow.id, { copyId: COPY_ID, madeAt: COPIED_AT, finished: true });
  }
  const api = new FakeShareLinkApi(COPY_ID, shared);
  const link = new ShareLinkSession(slideshow.id, {
    api: copyShareLinkApi(api, copies),
    origin: "https://photos.example.org",
    scheduler: new FakeScheduler(),
    now: () => 0,
    clipboard: null,
    shareSheet: null,
    openTab: () => {},
    onTurnedOff: () => {},
    log: () => {},
    onError: (error) => errors.push(error),
  });
  const server = {
    failWith: null as LinkCopyFailure | null,
    /** Awaited after the first picture while set. */
    gate: null as Promise<void> | null,
    published: 0,
    /** The last publish, settled once it has ended either way. */
    running: null as Promise<PublishedLinkCopy> | null,
  };
  const publishing = async (
    stored: StoredSlideshow,
    onProgress: (progress: LinkCopyProgress) => void,
    signal?: AbortSignal,
  ): Promise<PublishedLinkCopy> => {
    if (server.failWith !== null) throw new LinkCopyError(server.failWith);
    const count = stored.pictures.filter(({ video }) => video === undefined).length;
    for (let done = 1; done <= count; done += 1) {
      onProgress({ done, count, bytesDone: 0 });
      if (done === 1 && server.gate !== null) await server.gate;
      signal?.throwIfAborted();
    }
    server.published += 1;
    copies.set(stored.id, { copyId: COPY_ID, madeAt: COPIED_AT, finished: true });
    return { copyId: COPY_ID, leftOut: [] };
  };
  const publish: typeof publishing = (...args) => (server.running = publishing(...args));
  const session = new DeviceCopySession(slideshow.id, link, {
    slideshow: () => Promise.resolve(slideshow),
    publish,
    estimate: () => Promise.resolve(TWELVE_MB),
    copies,
    onError: (error) => errors.push(error),
  });
  /** Holds the publish after its first picture until `release`. */
  const hold = () => {
    const gate = Promise.withResolvers<undefined>();
    server.gate = gate.promise;
    return () => {
      server.gate = null;
      gate.resolve(undefined);
    };
  };
  return { session, link, api, copies, server, hold, errors };
}
