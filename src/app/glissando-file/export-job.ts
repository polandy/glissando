import {
  exportSlideshow,
  GLISSANDO_FILE_EXTENSION,
  glissandoFileName,
  type ExportMedia,
} from "../../glissando-file/export-slideshow";
import type { MediaDecoders } from "../../glissando-file/media-decoders";
import type { LibraryStore } from "../../library/library-store";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import type { Toaster } from "../toast/toaster";
import { StoredZipWriter } from "../../glissando-file/stored-zip";
import { isStorageShortage } from "./storage-shortage";
import { inBackground } from "../errors/background";
import { TrackedWork } from "../unfinished-work/tracked-work";

/** The export running in the background: which slideshow and how far it got. */
export interface ExportProgress {
  readonly slideshowId: string;
  readonly title: string;
  /** From 0 to 1. */
  readonly fraction: number;
  /** A server slideshow being copied to this device rather than exported. */
  readonly copying?: true;
}

export interface ExportJobPorts {
  readonly store: Pick<LibraryStore, "getSlideshow"> & ExportMedia;
  /** Every slideshow on this device, for "Save all slideshows". */
  listSlideshows(): Promise<readonly StoredSlideshow[]>;
  /** Hands the finished file to the browser's downloads. */
  download(file: Blob, fileName: string): void;
  readonly toaster: Pick<Toaster, "show">;
  reportError(error: unknown): void;
  log(error: unknown): void;
  now(): Date;
  downloadedText(fileName: string, bytes: number): string;
  failedText(): string;
  nothingToSaveText(): string;
  tryAgainLabel(): string;
  /** The file's `index.html`, which plays `slideshow` from the unpacked folder (ADR-0038). */
  playerPage(slideshow: StoredSlideshow): Promise<string>;
  readonly mediaDecoders: Pick<MediaDecoders, "thumbnail">;
}

/** The ZIP's name stem; the day follows, so backups sort by date. */
const ALL_SLIDESHOWS_STEM = "Glissando slideshows";
const ZIP_EXTENSION = ".zip";
const ISO_DAY_LENGTH = 10;

/** How an export ended: the file was handed to the downloads, or it failed. */
export type ExportOutcome = "saved" | "failed";

/** One export at a time in the background; out of storage or memory offers to try again. */
export class ExportJob {
  readonly #ports: ExportJobPorts;
  readonly #listeners = new Set<(progress: ExportProgress | null) => void>();
  /** Busy from the start, before the slideshow is read and its progress published. */
  readonly work = new TrackedWork();
  #running: ExportProgress | null = null;
  #settled: Promise<ExportOutcome> | null = null;

  constructor(ports: ExportJobPorts) {
    this.#ports = ports;
  }

  get running(): ExportProgress | null {
    return this.#running;
  }

  subscribe(listener: (progress: ExportProgress | null) => void): () => void {
    this.#listeners.add(listener);
    listener(this.#running);
    return () => this.#listeners.delete(listener);
  }

  /** Resolves once the export started last has ended, whichever way. */
  async settled(): Promise<void> {
    await this.#settled;
  }

  /** Never rejects; a start while one runs resolves with the running one's outcome. */
  start(
    slideshowId: string,
    store: ExportJobPorts["store"] = this.#ports.store,
  ): Promise<ExportOutcome> {
    return this.#once(() => this.#run(slideshowId, store));
  }

  /** Every slideshow on this device in one ZIP of `.glissando` files, held in memory until done. */
  startAll(): Promise<ExportOutcome> {
    return this.#once(() => this.#runAll());
  }

  /** One export at a time: a start while one runs resolves with the running one's outcome. */
  #once(work: () => Promise<ExportOutcome>): Promise<ExportOutcome> {
    if (this.work.busy && this.#settled !== null) {
      return this.#settled;
    }
    const run = this.work.during(work);
    this.#settled = run;
    return run;
  }

  async #runAll(): Promise<ExportOutcome> {
    const ports = this.#ports;
    try {
      const slideshows = await ports.listSlideshows();
      if (slideshows.length === 0) {
        ports.toaster.show({ text: ports.nothingToSaveText(), tone: "info" });
        return "saved";
      }
      const zip = new StoredZipWriter(ports.now());
      const taken = new Set<string>();
      for (const [index, slideshow] of slideshows.entries()) {
        const file = await this.#export(slideshow, ports.store, (fraction) =>
          this.#publish({
            slideshowId: slideshow.id,
            title: slideshow.title,
            fraction: (index + fraction) / slideshows.length,
          }),
        );
        await zip.add(uniqueName(glissandoFileName(slideshow.title), taken), file);
      }
      const archive = zip.finish();
      const day = ports.now().toISOString().slice(0, ISO_DAY_LENGTH);
      const fileName = `${ALL_SLIDESHOWS_STEM} ${day}${ZIP_EXTENSION}`;
      this.#publish(null);
      ports.download(archive, fileName);
      ports.toaster.show({ text: ports.downloadedText(fileName, archive.size), tone: "info" });
      return "saved";
    } catch (error) {
      this.#publish(null);
      if (!isStorageShortage(error)) {
        ports.reportError(error);
        return "failed";
      }
      ports.log(error);
      ports.toaster.show({
        text: ports.failedText(),
        tone: "error",
        action: { label: ports.tryAgainLabel(), run: () => inBackground(this.startAll()) },
      });
      return "failed";
    }
  }

  #export(
    slideshow: StoredSlideshow,
    store: ExportJobPorts["store"],
    onProgress: (fraction: number) => void,
  ): Promise<Blob> {
    const ports = this.#ports;
    return exportSlideshow(slideshow, store, {
      modifiedAt: ports.now(),
      playerPage: (shown) => ports.playerPage(shown),
      makeThumbnail: (display) => ports.mediaDecoders.thumbnail(display),
      onProgress,
    });
  }

  async #run(slideshowId: string, store: ExportJobPorts["store"]): Promise<ExportOutcome> {
    const ports = this.#ports;
    try {
      const slideshow = await store.getSlideshow(slideshowId);
      this.#publish({ slideshowId, title: slideshow.title, fraction: 0 });
      const file = await this.#export(slideshow, store, (fraction) =>
        this.#publish({ slideshowId, title: slideshow.title, fraction }),
      );
      const fileName = glissandoFileName(slideshow.title);
      this.#publish(null);
      ports.download(file, fileName);
      ports.toaster.show({ text: ports.downloadedText(fileName, file.size), tone: "info" });
      return "saved";
    } catch (error) {
      this.#publish(null);
      if (!isStorageShortage(error)) {
        ports.reportError(error);
        return "failed";
      }
      ports.log(error);
      ports.toaster.show({
        text: ports.failedText(),
        tone: "error",
        action: {
          label: ports.tryAgainLabel(),
          run: () => inBackground(this.start(slideshowId, store)),
        },
      });
      return "failed";
    }
  }

  #publish(progress: ExportProgress | null): void {
    this.#running = progress;
    for (const listener of this.#listeners) {
      listener(progress);
    }
  }
}

/** `name`, or `name` with " (2)", " (3)" … before its extension when `taken` has it; records it. */
function uniqueName(name: string, taken: Set<string>): string {
  const extension = GLISSANDO_FILE_EXTENSION;
  const stem = name.slice(0, -extension.length);
  let candidate = name;
  for (let copy = 2; taken.has(candidate); copy += 1) {
    candidate = `${stem} (${copy})${extension}`;
  }
  taken.add(candidate);
  return candidate;
}
