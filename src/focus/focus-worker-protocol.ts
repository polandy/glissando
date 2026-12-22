import type { PictureFocus } from "../library/picture-focus";

/** Detect in a thumbnail, measure a focus found elsewhere, or name the runner; `id` pairs it. */
export type FocusRequest =
  | {
      readonly id: number;
      readonly kind: "detect";
      readonly thumbnail: Blob;
      /** The picture as shown: present, the reply's focus carries its sharpness on screen (ADR-0061). */
      readonly display?: Blob;
    }
  | {
      readonly id: number;
      readonly kind: "measure";
      readonly display: Blob;
      /** Answered back with its sharpness on screen (ADR-0061). */
      readonly focus: PictureFocus;
    }
  | { readonly id: number; readonly kind: "runner" };

/** The embed's worker is handed the picture itself and prepares what it detects on (ADR-0066). */
export type EmbedFocusRequest =
  | { readonly id: number; readonly kind: "detect"; readonly picture: Blob }
  | Extract<FocusRequest, { readonly kind: "measure" | "runner" }>;

/** What runs the object network in the worker (ADR-0060). */
export type FocusRunnerKind = "wasm" | "js";

export const FOCUS_UNAVAILABLE = "unavailable";
export const FOCUS_REQUEST = { measure: "measure", runner: "runner" } as const;
export const FOCUS_REPLY = {
  found: "found",
  failed: "failed",
  runner: "runner",
  unavailable: FOCUS_UNAVAILABLE,
} as const;
export const WASM_RUNNER = "wasm";

/** `failed` for this picture alone; `unavailable` when the face cascade did not load. */
export type FocusReply =
  | {
      readonly id: number;
      readonly kind: "found";
      readonly focus: PictureFocus;
      /** Why the embed's worker found this without its object step (ADR-0066). */
      readonly objectsSkipped?: string;
    }
  | { readonly id: number; readonly kind: "runner"; readonly runner: FocusRunnerKind }
  | { readonly id: number; readonly kind: "failed"; readonly message: string }
  | { readonly id: number; readonly kind: "unavailable"; readonly message: string };
