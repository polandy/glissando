import type { ImmichPhoto } from "../../immich/immich-client";
import type { ExifGps } from "../../import/exif-gps";
import { localPictureSource, type LocalPictureReaders } from "../../import/local-picture-source";
import {
  PictureImport,
  PictureImportFailedError,
  type DuplicateReason,
  type ImportPick,
  type PickInput,
} from "../../import/picture-import";
import type { PictureSource } from "../../import/picture-source";
import { localVideoSource, type LocalVideoReaders } from "../../import/local-video-source";
import type { PictureColours, RgbPixel } from "../../library/picture-colours";
import type { PictureIdentity } from "../../library/picture-identity";
import type { ImportNote, LibraryStore } from "../../library/library-store";
import type { Place } from "../../places/nearest-place";
import { linkImmichPhotos } from "../../server-library/link-immich-photos";
import type { PictureChecker } from "../../culling/picture-checker";
import { IntakeClaim, type IntakeClaimPorts } from "./intake-claim";
import { PictureCulling } from "./picture-culling";
import { MAX_VIDEO_BYTES } from "../../library/own-video";
import { PictureRemovals, type PictureRemovalsPorts } from "./picture-removals";

export interface PictureIntakePorts
  extends LocalPictureReaders, Omit<PictureRemovalsPorts, "pictures"> {
  readonly store: Pick<
    LibraryStore,
    "putPicture" | "putPictureFocus" | "putVideo" | "claimMedia" | "noteImport" | "releaseClaim"
  >;
  readonly claimLocks: IntakeClaimPorts["claimLocks"];
  /** What a video file is opened and dated with; its poster is decoded by `decode`. */
  readonly videoClips: Pick<LocalVideoReaders, "openClip" | "captureDate" | "maxBytes">;
  /** Measures each stored picture's thumbnail for culling (ADR-0024). */
  readonly checker: PictureChecker;
  /** A photo picked in the Immich browser, read through the composition root's client. */
  immichSource(photo: ImmichPhoto): PictureSource;
  /** The decoded display rendition's pixels, sampled for `pictureColours` (ADR-0033). */
  pixels(blob: Blob): Promise<readonly RgbPixel[]>;
  /** A linked Immich photo's colours, read from a thumbnail; nothing else about it is downloaded. */
  immichColours(photo: ImmichPhoto): Promise<PictureColours>;
  /** The nearest bundled place to a picture's GPS, or null beyond its reach (ADR-0043). */
  resolvePlace(gps: ExifGps): Promise<Place | null>;
  /** Claim and media ids. */
  newId(): string;
  now(): Date;
  /** An unexpected error of the picture import, which runs on without a caller to throw to. */
  onError(error: unknown): void;
  /** Records an error the user already sees, such as a failed import shown by the pictures step. */
  log(error: unknown): void;
  /** The toast's text for a stopped pick, naming what it was and how much of it stayed. */
  stoppedPickText(pick: ImportPick): string;
}

const VIDEO_TYPE_PREFIX = "video/";

/** A folder pick is named after `webkitRelativePath`'s first segment. */
function filesPickInput(files: readonly File[]): PickInput {
  const folderName = files[0]?.webkitRelativePath?.split("/")[0];
  return folderName ? { kind: "folder", folderName } : { kind: "files" };
}

/** Media ids are claimed before writing, so a clean-up in any tab spares them (ADR-0016). */
export class PictureIntake {
  readonly pictures: PictureImport;
  readonly culling: PictureCulling;
  readonly #ports: PictureIntakePorts;
  readonly #removals: PictureRemovals;
  #known: readonly PictureIdentity[];
  #reporting: Promise<void> = Promise.resolve();
  #reportedDrain: Promise<void> | null = null;
  /** The end of the last queued link, failed or not; each link waits for it, `settled()` too. */
  #linkQueue: Promise<void> = Promise.resolve();
  #pendingLinks = 0;
  /** Counts `discard`s, so a link started before one can tell its result is no longer wanted. */
  #generation = 0;
  readonly #linkListeners = new Set<(linking: boolean) => void>();
  readonly #claim: IntakeClaim;

  constructor(ports: PictureIntakePorts, known: readonly PictureIdentity[] = []) {
    this.#ports = ports;
    this.#known = known;
    this.#claim = new IntakeClaim(ports);
    this.pictures = new PictureImport({
      store: {
        putPicture: async (id, blobs) => {
          await this.claim(id);
          await ports.store.putPicture(id, blobs);
        },
        putPictureFocus: (id, focus) => ports.store.putPictureFocus(id, focus),
        putVideo: async (id, blob) => {
          await this.claim(id);
          await ports.store.putVideo(id, blob);
        },
      },
      pixels: ports.pixels,
      newId: ports.newId,
      log: ports.log,
      resolvePlace: ports.resolvePlace,
      known: () => this.#known,
      stored: (stored) => {
        // A clip is never a blur or a near-duplicate of a shot (ADR-0034).
        if (stored.picture.video === undefined) this.culling.check(stored);
      },
    });
    this.culling = new PictureCulling({
      checker: ports.checker,
      pictures: this.pictures,
      log: ports.log,
      onError: ports.onError,
    });
    this.#removals = new PictureRemovals({ ...ports, pictures: this.pictures });
  }

  #localSource(file: File): PictureSource {
    return file.type.startsWith(VIDEO_TYPE_PREFIX)
      ? localVideoSource(file, { ...this.#ports.videoClips, decode: this.#ports.decode })
      : localPictureSource(file, this.#ports);
  }

  /** The largest video this device takes in, for the refusal notice. */
  get maxVideoBytes(): number {
    return this.#ports.videoClips.maxBytes ?? MAX_VIDEO_BYTES;
  }

  /** The pictures already there, such as the slideshow's being added to. */
  get known(): readonly PictureIdentity[] {
    return this.#known;
  }

  /** The pictures already there now; the pictures read from here on are compared with them. */
  replaceKnown(known: readonly PictureIdentity[]): void {
    this.#known = known;
  }

  addPictures(files: readonly File[]): void {
    this.#removals.end();
    this.pictures.add(
      files.map((file) => this.#localSource(file)),
      filesPickInput(files),
    );
    this.#watchDrain();
  }

  addImmichPhotos(photos: readonly ImmichPhoto[]): void {
    this.#removals.end();
    this.pictures.add(
      photos.map((photo) => this.#ports.immichSource(photo)),
      { kind: "immich" },
    );
    this.#watchDrain();
  }

  /** The Svelte store contract over whether Immich photos are being linked. */
  readonly linking = {
    current: (): boolean => this.#pendingLinks > 0,
    subscribe: (listener: (linking: boolean) => void): (() => void) => {
      this.#linkListeners.add(listener);
      listener(this.#pendingLinks > 0);
      return () => this.#linkListeners.delete(listener);
    },
  };

  #setPendingLinks(count: number): void {
    const was = this.#pendingLinks > 0;
    this.#pendingLinks = count;
    if (was !== count > 0) {
      for (const listener of this.#linkListeners) listener(count > 0);
    }
  }

  /** Links run one after another so a photo is never taken twice (ADR-0033). */
  linkImmichPhotos(photos: readonly ImmichPhoto[]): Promise<void> {
    this.#removals.end();
    const generation = this.#generation;
    this.#setPendingLinks(this.#pendingLinks + 1);
    const linking = this.#linkQueue.then(async () => {
      if (generation !== this.#generation) return;
      const { pictures, skipped } = await linkImmichPhotos(
        photos,
        this.#known,
        { colours: this.#ports.immichColours, log: this.#ports.log },
        this.pictures.state.pictures,
      );
      if (generation === this.#generation) this.pictures.link(pictures, skipped);
    });
    // The queue only waits for the end; a failure is the caller's to handle.
    const ended = linking
      .catch(() => undefined)
      .then(() => {
        if (generation === this.#generation) this.#setPendingLinks(this.#pendingLinks - 1);
      });
    this.#linkQueue = ended;
    return linking;
  }

  /** Resolves once every link queued so far has landed or failed; a failure is its caller's. */
  linked(): Promise<void> {
    return this.#linkQueue;
  }

  /** Takes the pictures skipped as duplicates for `reason` in after all. */
  addDuplicates(reason: DuplicateReason): void {
    this.#removals.end();
    this.pictures.addDuplicates(reason);
    this.#watchDrain();
  }

  /** Removals add up while the undo toast shows; choosing more pictures ends the undo. */
  removePicture(pictureId: string): void {
    this.#removals.remove(pictureId);
  }

  /** The removals become final and their toast goes, such as on leaving the pictures step. */
  endRemovals(): void {
    this.#removals.end();
  }

  /** The toast names the pick before `stop` shrinks its total; throws for an unknown pick. */
  stopPick(pickId: string): void {
    const pick = this.pictures.state.picks.find((candidate) => candidate.id === pickId);
    if (pick === undefined) {
      throw new Error(`the import has no pick "${pickId}" to stop`);
    }
    this.pictures.stop(pickId);
    this.#ports.toaster.show({ text: this.#ports.stoppedPickText(pick), tone: "info" });
  }

  /** Rejects as `PictureImport.settled` does. */
  async settled(): Promise<void> {
    await this.linked();
    await this.pictures.settled();
    await this.culling.settled();
  }

  /** Resolves once an unexpected picture-import error, if any, has been reported or logged. */
  reported(): Promise<void> {
    return this.#reporting;
  }

  /** Spares `mediaId` from every tab's clean-up until the claim ends. */
  claim(mediaId: string): Promise<void> {
    return this.#claim.cover(mediaId);
  }

  /** Lets a later start tell what was missing, should the tab go before the import ends. */
  noteRunning(note: ImportNote): Promise<void> {
    return this.#claim.note(note);
  }

  /** The pictures are kept or discarded: the store spares them no longer; a new claim starts. */
  endClaim(): Promise<void> {
    return this.#claim.end();
  }

  /** Resolves once the store no longer spares their media. */
  discard(): Promise<void> {
    this.#removals.end();
    this.#generation += 1;
    this.#setPendingLinks(0);
    this.pictures.cancel();
    this.culling.reset();
    return this.endClaim();
  }

  #watchDrain(): void {
    const drain = this.pictures.settled();
    if (drain !== this.#reportedDrain) {
      this.#reportedDrain = drain;
      this.#reporting = drain.catch((error: unknown) =>
        error instanceof PictureImportFailedError
          ? this.#ports.log(error)
          : this.#ports.onError(error),
      );
    }
  }
}
