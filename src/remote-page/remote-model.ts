import type { Command, PlaybackState } from "../tv-remote/tv-protocol";
import { positionAt, type RemoteModel } from "./remote-screen";

/** Pure: how stream events and command answers change what the remote knows. */

/** What the remote stream tells (docs/dev/tv_remote/HTTP_API.md, Streams), and its loss. */
export type RemoteStreamEvent =
  | { readonly type: "snapshot"; readonly tvPresent: boolean; readonly state: PlaybackState | null }
  | { readonly type: "state"; readonly state: PlaybackState }
  | { readonly type: "tv"; readonly present: boolean }
  | { readonly type: "end" }
  | { readonly type: "lost" };

/** Why a command was not carried out: no TV stream (409), no session (404), anything else. */
export type CommandFailure = "tvAway" | "ended" | "failed";

export type RemoteEvent =
  | RemoteStreamEvent
  | { readonly type: "commandSent" }
  | {
      readonly type: "commandFailed";
      readonly command: Command;
      readonly reason: CommandFailure;
    };

export const INITIAL_REMOTE_MODEL: RemoteModel = {
  connection: "connecting",
  ended: false,
  tvPresent: false,
  playback: null,
  reportedAtMs: 0,
  failedCommand: null,
};

export function remoteModelAfter(
  model: RemoteModel,
  event: RemoteEvent,
  nowMs: number,
): RemoteModel {
  if (model.ended) return model;
  switch (event.type) {
    case "snapshot":
      return {
        ...model,
        connection: "open",
        tvPresent: event.tvPresent,
        playback: event.state,
        reportedAtMs: nowMs,
      };
    case "state":
      return { ...model, playback: event.state, reportedAtMs: nowMs };
    case "tv":
      return { ...model, tvPresent: event.present };
    case "end":
      return { ...model, ended: true };
    case "lost":
      // The position stops where it was; the snapshot after the reconnect corrects it.
      return {
        ...model,
        connection: "reconnecting",
        playback:
          model.playback === null
            ? null
            : { ...model.playback, positionSeconds: positionAt(model, nowMs) },
        reportedAtMs: nowMs,
      };
    case "commandSent":
      return { ...model, failedCommand: null };
    case "commandFailed":
      if (event.reason === "tvAway") return { ...model, tvPresent: false };
      if (event.reason === "ended") return { ...model, ended: true };
      return { ...model, failedCommand: event.command };
  }
}
