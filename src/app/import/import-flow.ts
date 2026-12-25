import type { SkippedFile } from "../../import/picture-import";
import type { FocusPass } from "../../library/focus-pass";
import type { MusicAnalysisPass } from "../../library/music-analysis-pass";
import type { Navigator } from "../navigation/navigator";
import type { PersistencePrompt } from "../storage/persistence-prompt";
import type { SetAsideGroup } from "./picture-culling";
import { SetAsideHandover, type SetAsideHandoverPorts } from "./set-aside-handover";
import { SkippedFilesHandover } from "./skipped-files-handover";

interface FlowSession {
  /** The pictures the import does not put into the slideshow. */
  readonly setAside: readonly SetAsideGroup[];
  /** The chosen files the import left out. */
  readonly skipped: readonly SkippedFile[];
  /** Resolves once the store spares the discarded import's media no more. */
  discard(): Promise<void>;
}

export interface ImportFlowPorts<Session extends FlowSession> extends SetAsideHandoverPorts {
  newImportSession(): Session;
  /** Deletes media no slideshow uses and no claim in any tab spares; reports failures. */
  deleteAbandonedMedia(): void;
  readonly navigator: Pick<Navigator, "open" | "back">;
  readonly persistencePrompt: Pick<PersistencePrompt, "afterCreate">;
  /** Looks for the new slideshow's pictures' focus in the background. */
  readonly focusPass: Pick<FocusPass, "start">;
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
  readonly #ports: ImportFlowPorts<Session>;
  readonly #listeners = new Set<(state: ImportFlowState<Session>) => void>();
  #state: ImportFlowState<Session> = { session: null, persistRefused: false };
  #playPulseFor: string | null = null;

  constructor(ports: ImportFlowPorts<Session>) {
    this.#ports = ports;
    this.setAside = new SetAsideHandover(ports);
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

  /** The clean-up waits until the pictures set aside are claimed. */
  async created(slideshowId: string): Promise<void> {
    const claimed = this.setAside.keep(slideshowId, this.#state.session?.setAside ?? []);
    this.skippedFiles.keep(slideshowId, this.#state.session?.skipped ?? []);
    this.#publish({ session: null });
    const slideshow = { screen: "slideshow", slideshowId } as const;
    this.#ports.navigator.open(slideshow);
    this.#playPulseFor = slideshowId;
    await claimed;
    this.#ports.deleteAbandonedMedia();
    await this.afterCreate();
  }

  /** Looks for focus, beats and loudness, and asks for persistent storage once. */
  async afterCreate(): Promise<void> {
    this.#ports.focusPass.start();
    this.#ports.analysisPass.start();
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
