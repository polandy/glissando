import type { SkippedFile } from "../../import/picture-import";
import type { MusicAnalysisPass } from "../../library/music-analysis-pass";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { inBackground } from "../errors/background";
import type { Navigator } from "../navigation/navigator";
import { IMMICH_SCREEN } from "../navigation/route";
import type { SlideshowHome } from "../routes/slideshow-storage";
import type { PersistencePrompt } from "../storage/persistence-prompt";
import type { SetAsideGroup } from "./picture-culling";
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

interface FlowSession {
  /** The pictures the import does not put into the slideshow. */
  readonly setAside: readonly SetAsideGroup[];
  /** The chosen files the import left out. */
  readonly skipped: readonly SkippedFile[];
  /** The intake that goes on behind the created slideshow; null once every picture was in. */
  readonly running: PictureIntake | null;
  /** Where the slideshow is to live, unless its pictures fix that already. */
  preferHome(home: SlideshowHome): void;
  /** Resolves once the store spares the discarded import's media no more. */
  discard(): Promise<void>;
}

type RunningPorts = Omit<RunningImportsPorts, "setAside" | "skippedFiles">;

export interface ImportFlowPorts<Session extends FlowSession>
  extends Omit<SetAsideHandoverPorts, "store">, RunningPorts {
  readonly store: SetAsideHandoverPorts["store"] & RunningPorts["store"];
  newImportSession(): Session;
  readonly navigator: Pick<Navigator, "open" | "back">;
  readonly persistencePrompt: Pick<PersistencePrompt, "afterCreate">;
  /** Finds the new slideshow's music's beats and loudness in the background. */
  readonly analysisPass: Pick<MusicAnalysisPass, "start">;
}

export interface ImportFlowState<Session> {
  /** The import the import screen shows; it outlives leaving that screen until it ends. */
  readonly session: Session | null;
  /** The "persistent storage refused" notice is due. */
  readonly persistRefused: boolean;
}

/** The methods never reject; failures go to `reportError`. */
export class ImportFlow<Session extends FlowSession> {
  /** The pictures set aside, for the screens of the slideshows this flow created. */
  readonly setAside: SetAsideHandover;
  /** The files left out, likewise. */
  readonly skippedFiles = new SkippedFilesHandover();
  /** The imports that go on behind their slideshows. */
  readonly running: RunningImports;
  readonly #ports: ImportFlowPorts<Session>;
  readonly #listeners = new Set<(state: ImportFlowState<Session>) => void>();
  #state: ImportFlowState<Session> = { session: null, persistRefused: false };
  #playPulseFor: string | null = null;

  constructor(ports: ImportFlowPorts<Session>) {
    this.#ports = ports;
    this.setAside = new SetAsideHandover(ports);
    this.running = new RunningImports({
      ...ports,
      setAside: this.setAside,
      skippedFiles: this.skippedFiles,
    });
  }

  get session(): Session | null {
    return this.#state.session;
  }

  get persistRefused(): boolean {
    return this.#state.persistRefused;
  }

  subscribe(listener: (state: ImportFlowState<Session>) => void): () => void {
    this.#listeners.add(listener);
    listener(this.#state);
    return () => this.#listeners.delete(listener);
  }

  /** The import screen is shown, e.g. restored from history: it needs a session. */
  ensureSession(): Session {
    const session = this.#state.session ?? this.#ports.newImportSession();
    this.#publish({ session });
    return session;
  }

  open(): void {
    this.ensureSession();
    this.#ports.navigator.open({ screen: "import", step: "pictures" });
  }

  /** The Immich browser for a new slideshow; it lies over the import screen. */
  openImmich(home: SlideshowHome): void {
    this.open();
    this.ensureSession().preferHome(home);
    this.#ports.navigator.open({ screen: IMMICH_SCREEN, opened: null, slideshowId: null });
  }

  async discard(leave: boolean): Promise<void> {
    const discarding = this.#state.session?.discard();
    if (leave) {
      this.#publish({ session: null });
      this.#ports.navigator.back();
    }
    if (discarding === undefined) {
      return;
    }
    try {
      await discarding;
    } catch (error) {
      this.#ports.reportError(error);
      return;
    }
    this.#ports.deleteAbandonedMedia();
  }

  /** True once for a just-created slideshow, false afterwards. */
  takePlayPulse(slideshowId: string): boolean {
    const due = this.#playPulseFor === slideshowId;
    if (due) {
      this.#playPulseFor = null;
    }
    return due;
  }

  /** Opens the slideshow's screen; an import that still runs goes on behind it. */
  async created(slideshow: StoredSlideshow): Promise<void> {
    const session = this.#state.session;
    const intake = session?.running ?? null;
    this.#publish({ session: null });
    if (intake !== null) {
      inBackground(this.running.start(slideshow, intake));
      this.#show(slideshow.id);
    } else {
      const claimed = this.setAside.keep(slideshow.id, session?.setAside ?? []);
      this.skippedFiles.keep(slideshow.id, session?.skipped ?? []);
      this.#show(slideshow.id);
      // The clean-up waits until the pictures set aside are claimed.
      await claimed;
      this.#ports.deleteAbandonedMedia();
    }
    await this.afterCreate();
  }

  /** Its import goes on behind it and starts the focus search as it ends; the import screen's own session stays. */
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

  #publish(change: Partial<ImportFlowState<Session>>): void {
    this.#state = { ...this.#state, ...change };
    for (const listener of this.#listeners) {
      listener(this.#state);
    }
  }
}
