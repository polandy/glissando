import type { MusicAnalysisPass } from "../../library/music-analysis-pass";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { inBackground } from "../errors/background";
import type { Navigator } from "../navigation/navigator";
import type { PersistencePrompt } from "../storage/persistence-prompt";
import type { PictureIntake } from "./picture-intake";
import { RunningImports } from "./running-imports";
import type { RunningImportsPorts } from "./running-imports-ports";
import { SetAsideHandover, type SetAsideHandoverPorts } from "./set-aside-handover";
import { SkippedFilesHandover } from "./skipped-files-handover";

/** How the app goes on once a slideshow is made from the library. */
export interface AfterCreation {
  readonly show: boolean;
  /** Whether a toast still says the slideshow is there, as its import ends. */
  readonly endSaidAlready: () => boolean;
}

type RunningPorts = Omit<RunningImportsPorts, "setAside" | "skippedFiles">;

export interface ImportFlowPorts extends Omit<SetAsideHandoverPorts, "store">, RunningPorts {
  readonly store: SetAsideHandoverPorts["store"] & RunningPorts["store"];
  readonly navigator: Pick<Navigator, "open">;
  readonly persistencePrompt: Pick<PersistencePrompt, "afterCreate">;
  /** Finds the new slideshow's music's beats and loudness in the background. */
  readonly analysisPass: Pick<MusicAnalysisPass, "start">;
}

export interface ImportFlowState {
  /** The "persistent storage refused" notice is due. */
  readonly persistRefused: boolean;
}

/** The methods never reject; failures go to `reportError`. */
export class ImportFlow {
  /** The pictures set aside, for the screens of the slideshows this flow created. */
  readonly setAside: SetAsideHandover;
  /** The files left out, likewise. */
  readonly skippedFiles = new SkippedFilesHandover();
  /** The imports that go on behind their slideshows. */
  readonly running: RunningImports;
  readonly #ports: ImportFlowPorts;
  readonly #listeners = new Set<(state: ImportFlowState) => void>();
  #state: ImportFlowState = { persistRefused: false };
  #playPulseFor: string | null = null;

  constructor(ports: ImportFlowPorts) {
    this.#ports = ports;
    this.setAside = new SetAsideHandover(ports);
    this.running = new RunningImports({
      ...ports,
      setAside: this.setAside,
      skippedFiles: this.skippedFiles,
    });
  }

  get persistRefused(): boolean {
    return this.#state.persistRefused;
  }

  subscribe(listener: (state: ImportFlowState) => void): () => void {
    this.#listeners.add(listener);
    listener(this.#state);
    return () => this.#listeners.delete(listener);
  }

  /** Opens a slideshow just made elsewhere, such as from the Immich browser. */
  showNew(slideshowId: string): void {
    this.#show(slideshowId);
  }

  /** True once for a just-created slideshow, false afterwards. */
  takePlayPulse(slideshowId: string): boolean {
    const due = this.#playPulseFor === slideshowId;
    if (due) {
      this.#playPulseFor = null;
    }
    return due;
  }

  /** Its import goes on behind it and starts the focus search as it ends. */
  async createdFromLibrary(
    slideshow: StoredSlideshow,
    intake: PictureIntake,
    { show, endSaidAlready }: AfterCreation,
  ): Promise<void> {
    inBackground(this.running.start(slideshow, intake, endSaidAlready));
    if (show) this.#show(slideshow.id);
    await this.#askForPersistence();
  }

  #show(slideshowId: string): void {
    const slideshow = { screen: "slideshow", slideshowId } as const;
    this.#ports.navigator.open(slideshow);
    this.#playPulseFor = slideshowId;
  }

  /** Looks for focus, beats and loudness, and asks for persistent storage once. */
  async afterCreate(): Promise<void> {
    this.#ports.focusPass.start();
    this.#ports.analysisPass.start();
    await this.#askForPersistence();
  }

  async #askForPersistence(): Promise<void> {
    try {
      if (await this.#ports.persistencePrompt.afterCreate()) {
        this.#publish({ persistRefused: true });
      }
    } catch (error) {
      this.#ports.reportError(error);
    }
  }

  #publish(change: Partial<ImportFlowState>): void {
    this.#state = { ...this.#state, ...change };
    for (const listener of this.#listeners) {
      listener(this.#state);
    }
  }
}
