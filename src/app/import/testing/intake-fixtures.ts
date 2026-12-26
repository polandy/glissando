import type { PictureBlobs } from "../../../library/library-store";
import { MemoryLibraryStore } from "../../../library/testing/memory-store";
import type { ImmichPhoto } from "../../../immich/immich-client";
import type { PictureFocus } from "../../../library/picture-focus";
import { fakeRemovalPorts, fakeStoppedPickText } from "../../testing/picture-intake-ports";
import { FakePictureChecker } from "../../../culling/testing/fake-picture-checker";
import { PictureIntake, type PictureIntakePorts } from "../picture-intake";

export const CREATED_AT = new Date("2026-10-08T12:00:00Z");
export const FACE: PictureFocus = {
  kind: "subject",
  box: { x: 0.25, y: 0.1, width: 0.5, height: 0.4 },
  foundBy: "face",
};

export const pictureFile = (name: string, capturedAt: string): File =>
  Object.assign(new File([name], name, { type: "image/jpeg" }), { capturedAt });

/** Where no test plays a video: every clip is unplayable. */
export const noVideoClips: PictureIntakePorts["videoClips"] = {
  captureDate: () => Promise.resolve("2025-07-01T10:00:00Z"),
  openClip: () => Promise.resolve(null),
};

export function intakeWith(
  store = new MemoryLibraryStore(),
  overrides: Partial<PictureIntakePorts> = {},
) {
  let nextId = 0;
  const errors: unknown[] = [];
  const logged: unknown[] = [];
  const removal = fakeRemovalPorts();
  const ports: PictureIntakePorts = {
    store,
    ...removal,
    decode: (file) =>
      Promise.resolve({
        width: 300,
        height: 200,
        display: new Blob([`display ${file.name}`]),
        thumbnail: new Blob([`thumbnail ${file.name}`]),
      }),
    exif: (file) =>
      Promise.resolve({
        capturedAt: (file as File & { capturedAt: string }).capturedAt,
        gps: null,
      }),
    resolvePlace: () => Promise.resolve(null),
    immichSource: (photo: ImmichPhoto) => ({
      fileName: photo.fileName,
      mimeType: "image/jpeg",
      identify: () =>
        Promise.resolve({
          fileName: photo.fileName,
          capturedAt: photo.takenAt,
          immichAssetId: photo.id,
        }),
      read: () =>
        Promise.resolve({
          decoded: {
            width: 400,
            height: 300,
            display: new Blob([`display ${photo.id}`]),
            thumbnail: new Blob([`thumbnail ${photo.id}`]),
          },
          focus: FACE,
        }),
    }),
    videoClips: noVideoClips,
    checker: new FakePictureChecker(),
    pixels: () => Promise.resolve([]),
    immichColours: () => Promise.resolve({ veil: "#404040", accent: "#C0C0C0" }),
    newId: () => `id-${(nextId += 1)}`,
    now: () => CREATED_AT,
    onError: (error) => errors.push(error),
    log: (error) => logged.push(error),
    stoppedPickText: fakeStoppedPickText,
    claimLocks: null,
    ...overrides,
  };
  return {
    intake: new PictureIntake(ports),
    store,
    errors,
    logged,
    toaster: removal.toaster,
  };
}

/** Logs the calls that order media writes against the claims of the import in progress. */
export class LoggingStore extends MemoryLibraryStore {
  readonly log: string[] = [];
  override claimMedia(importId: string, startedAt: Date, mediaId: string): Promise<void> {
    this.log.push(`claim ${mediaId}`);
    return super.claimMedia(importId, startedAt, mediaId);
  }
  override putPicture(id: string, blobs: PictureBlobs): Promise<void> {
    this.log.push(`picture ${id}`);
    return super.putPicture(id, blobs);
  }
  override releaseClaim(importId: string): Promise<void> {
    this.log.push(`end ${importId}`);
    return super.releaseClaim(importId);
  }
}

export const immichPhoto = (id: string, takenAt: string): ImmichPhoto => ({
  id,
  fileName: `${id}.jpg`,
  takenAt,
  size: { width: 4000, height: 3000 },
});
