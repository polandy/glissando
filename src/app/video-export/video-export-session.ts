import {
  estimatedBytes,
  exportFileName,
  frameCount,
  presetById,
  type ExportCapabilities,
  type ExportTarget,
  type PresetId,
  type VideoExportResult,
} from "../../video-export";
import {
  type ExportRun,
  type ExportSheetState,
  type ExportSubject,
  RUNNING,
  type VideoExportPorts,
} from "./export-sheet-state";
import { createBackgroundPause } from "./background-pause";
import { deliverFile } from "./deliver-file";
import {
  type BrowserProbe,
  chooseState,
  deliveryOf,
  failedState,
  outcomeState,
  probeBrowser,
  runningState,
} from "./sheet-states";
import { inBackground } from "../errors/background";

/** The preset "Andere Größe wählen" offers after the storage ran out: the smallest. */
const SMALLEST_PRESET: PresetId = "720p";

type ChooseState = Extract<ExportSheetState, { readonly kind: "choose" }>;

/** The sheet's flow (video_export/SHEET.md); closing cancels and discards a private file. */
export class VideoExportSession<Preview> {
  /** The latest frame the export drew, for the running sheet's preview. */
  onPreview: ((preview: Preview) => void) | null = null;
  readonly #subject: ExportSubject;
  readonly #ports: VideoExportPorts<Preview>;
  readonly #listeners = new Set<(state: ExportSheetState) => void>();
  readonly #closed = new AbortController();
  #state: ExportSheetState = { kind: "probing" };
  #capabilities: Extract<ExportCapabilities, { readonly supported: true }> | null = null;
  #freeBytes: number | null = null;
  #preset: PresetId | null = null;
  #target: ExportTarget | null = null;
  /** Gives back the wake lock and the visibility listener of the run in progress. */
  #releaseRun: (() => void) | null = null;

  constructor(subject: ExportSubject, ports: VideoExportPorts<Preview>) {
    this.#subject = subject;
    this.#ports = ports;
  }

  get state(): ExportSheetState {
    return this.#state;
  }

  get subject(): ExportSubject {
    return this.#subject;
  }

  /** The file's rough size with `preset`, from the bitrates. */
  estimate(preset: PresetId): number {
    return estimatedBytes(presetById(preset), this.#subject.durationMs, this.#subject.withAudio);
  }

  /** The listener gets the current state at once, then every change. */
  subscribe(listener: (state: ExportSheetState) => void): () => void {
    this.#listeners.add(listener);
    listener(this.#state);
    return () => this.#listeners.delete(listener);
  }

  async open(): Promise<void> {
    let probe: BrowserProbe;
    try {
      probe = await probeBrowser(this.#ports, this.#subject.withAudio);
    } catch (error: unknown) {
      this.#fail(error);
      return;
    }
    if (probe.kind === "ended") {
      this.#set(probe.state);
      return;
    }
    this.#freeBytes = probe.freeBytes;
    this.#capabilities = probe.capabilities;
    this.#choose(probe.capabilities.defaultPreset);
  }

  select(preset: PresetId): void {
    if (this.#state.kind === "choose" && this.#state.available.includes(preset)) {
      this.#choose(preset);
    }
  }

  /** "Video erstellen"; call it in the click, since the save picker needs its user gesture. */
  async start(): Promise<void> {
    const choice = this.#state;
    if (choice.kind !== "choose" || choice.starting) {
      return;
    }
    this.#set({ ...choice, starting: true });
    const fileName = exportFileName(this.#subject.title, choice.preset);
    let target: ExportTarget | null;
    try {
      target = this.#ports.canPickSaveFile()
        ? await this.#ports.pickSaveTarget(fileName)
        : await this.#ports.privateExportTarget(fileName);
    } catch (error: unknown) {
      this.#fail(error);
      return;
    }
    if (target === null) {
      this.#set({ ...choice, starting: false });
      return;
    }
    if (this.#closed.signal.aborted) {
      await this.#discardPrivate(target);
      return;
    }
    this.#target = target;
    await this.#run(choice, target);
  }

  /** After the storage ran out: choose again, the smallest preset selected. */
  backToChoose(): void {
    const capabilities = this.#capabilities;
    if (this.#state.kind !== "storage-full" || capabilities === null) return;
    const smallest = capabilities.available.includes(SMALLEST_PRESET);
    this.#choose(smallest ? SMALLEST_PRESET : capabilities.defaultPreset);
  }

  /** "Try again": probes again if the browser was never probed, else choose with the preset kept. */
  async retry(): Promise<void> {
    const { kind } = this.#state;
    if (kind !== "failed" && kind !== "clip-unsupported") return;
    if (this.#capabilities === null) {
      this.#set({ kind: "probing" });
      await this.open();
      return;
    }
    this.#choose(this.#preset ?? this.#capabilities.defaultPreset);
  }

  /** "Teilen …" or "Herunterladen" for a finished private file. */
  async deliver(): Promise<void> {
    const state = this.#state;
    if (state.kind !== "done") {
      return;
    }
    await deliverFile(this.#ports, state.delivery, state.file);
  }

  /** "OK" on the note that the work had paused. */
  acknowledgePause(): void {
    if (this.#state.kind === RUNNING) {
      this.#set({ ...this.#state, pausedInBackground: false });
    }
  }

  /** Cancels a running export at once; a finished private file is discarded. */
  close(): void {
    if (this.#closed.signal.aborted) {
      return;
    }
    this.#closed.abort();
    this.#endRun();
    if (this.#state.kind === "done" && this.#target !== null) {
      inBackground(this.#discardPrivate(this.#target));
    }
  }

  async #run(choice: ChooseState, target: ExportTarget): Promise<void> {
    const framesTotal = frameCount(this.#subject.durationMs);
    this.#set(runningState(choice.preset, framesTotal));
    const clock = this.#beginRun();
    let result: VideoExportResult;
    try {
      result = await this.#ports.run({
        preset: choice.preset,
        audioCodec: choice.audioCodec,
        target,
        signal: this.#closed.signal,
        clock,
        onProgress: (progress, preview) => {
          if (this.#state.kind === RUNNING) {
            this.#set({ ...this.#state, ...progress });
          }
          this.onPreview?.(preview);
        },
      });
    } catch (error: unknown) {
      // The export never rejects for its own failures, so this one came before it began.
      await this.#discardPrivate(target);
      this.#fail(error);
      return;
    } finally {
      this.#endRun();
    }
    if (this.#closed.signal.aborted) {
      if (result.kind === "done") {
        await this.#discardPrivate(target);
      }
      return;
    }
    this.#finish(choice.preset, framesTotal, target, result);
  }

  #finish(
    preset: PresetId,
    framesTotal: number,
    target: ExportTarget,
    result: VideoExportResult,
  ): void {
    const state = outcomeState({
      preset,
      framesTotal,
      estimate: this.estimate(preset),
      delivery: (file) => deliveryOf(target, this.#ports.canShare(file)),
      result,
    });
    if (state === null) return;
    if (state.kind === "failed") this.#ports.log(state.error);
    this.#set(state);
  }

  #choose(preset: PresetId): void {
    const capabilities = this.#capabilities;
    if (capabilities === null) {
      throw new Error("the sheet chooses a preset only once the browser was probed");
    }
    this.#preset = preset;
    this.#set(chooseState(capabilities, preset, this.#freeBytes, (id) => this.estimate(id)));
  }

  #fail(error: unknown): void {
    this.#ports.log(error);
    this.#set(failedState(error));
  }

  /** Keeps the screen on and watches for pauses; returns the clock the run measures with. */
  #beginRun(): ExportRun<Preview>["clock"] {
    const awake = this.#ports.keepScreenAwake();
    const pause = createBackgroundPause(this.#ports.clock);
    const note = (hidden: boolean): void => {
      if (this.#state.kind !== RUNNING) return;
      if (hidden) {
        pause.hidden(this.#state.framesDone);
      } else if (pause.shown(this.#state.framesDone)) {
        this.#set({ ...this.#state, pausedInBackground: true });
      }
    };
    const stopWatching = this.#ports.visibility.onChange(note);
    if (this.#ports.visibility.isHidden()) note(true);
    this.#releaseRun = () => {
      stopWatching();
      awake.release();
    };
    return pause.clock;
  }

  #endRun(): void {
    this.#releaseRun?.();
    this.#releaseRun = null;
  }

  /** Never rejects: a file left behind is swept at the next app start. */
  async #discardPrivate(target: ExportTarget): Promise<void> {
    if (target.kind === "private") {
      await target.discard().catch((error: unknown) => this.#ports.log(error));
    }
  }

  #set(state: ExportSheetState): void {
    this.#state = state;
    for (const listener of this.#listeners) {
      listener(state);
    }
  }
}
