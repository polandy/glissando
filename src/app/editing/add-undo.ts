import { LastPictureError } from "../../library/slideshow-edits";
import type { Toaster, ToastMessage } from "../toast/toaster";

export interface AddUndoPorts {
  readonly toaster: Pick<Toaster, "current" | "show" | "dismiss">;
  readonly undoLabel: () => string;
  /** The toast's text for `count` pictures added. */
  readonly addedText: (count: number) => string;
  readonly lastPictureText: () => string;
  /** Takes the pictures still in the slideshow out; throws `LastPictureError` if none would stay. */
  readonly takeOut: (pictureIds: readonly string[]) => void;
}

/** How the offered undo ended: at most one of the two is called. */
export interface AddUndoOutcome {
  /** The pictures are out of the slideshow again. */
  readonly onUndone: () => void;
  /** They stay and can no longer be taken out by the toast. */
  readonly onKept: () => void;
}

/** Its toast takes just-added pictures out; their unclaimed media goes in the next clean-up. */
export class AddUndo {
  readonly #ports: AddUndoPorts;
  #pending: ToastMessage | null = null;

  constructor(ports: AddUndoPorts) {
    this.#ports = ports;
  }

  offer(pictureIds: readonly string[], outcome?: AddUndoOutcome): void {
    const toast: ToastMessage = {
      text: this.#ports.addedText(pictureIds.length),
      tone: "info",
      action: { label: this.#ports.undoLabel(), run: () => this.#undo(toast, pictureIds, outcome) },
      ...(outcome === undefined ? {} : { onClosed: outcome.onKept }),
    };
    this.#pending = toast;
    this.#ports.toaster.show(toast);
  }

  /** Dismisses the pending undo's toast; its undo no longer applies. */
  end(): void {
    const pending = this.#pending;
    this.#pending = null;
    if (pending !== null && this.#ports.toaster.current === pending) {
      this.#ports.toaster.dismiss();
    }
  }

  #undo(
    toast: ToastMessage,
    pictureIds: readonly string[],
    outcome: AddUndoOutcome | undefined,
  ): void {
    if (this.#pending !== toast) {
      return;
    }
    this.#pending = null;
    try {
      this.#ports.takeOut(pictureIds);
    } catch (error) {
      if (!(error instanceof LastPictureError)) {
        throw error;
      }
      this.#ports.toaster.show({ text: this.#ports.lastPictureText(), tone: "info" });
      outcome?.onKept();
      return;
    }
    outcome?.onUndone();
  }
}
