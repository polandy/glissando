import { MILLISECONDS_PER_SECOND } from "../player/slideshow";
import type { Command, PlaybackState } from "../tv-remote/tv-protocol";

/** Pure: what a remote shows at a time, from what it knows of the TV. */

export type Connection = "connecting" | "open" | "reconnecting";

export interface RemoteModel {
  readonly connection: Connection;
  readonly ended: boolean;
  readonly tvPresent: boolean;
  /** As the TV last reported it; null until it shows a slideshow. */
  readonly playback: PlaybackState | null;
  /** The clock's time of that report, which the position runs on from. */
  readonly reportedAtMs: number;
  /** Shown with "Try again" until a command arrives. */
  readonly failedCommand: Command | null;
}

export type Pill = "connecting" | "reconnecting" | "tvAway" | "showing";
export type Playback = "playing" | "paused" | "finished";

/** The slideshow's card, scrubber and volume. */
export interface ShowOnScreen {
  readonly title: string;
  /** Counted from 1. */
  readonly pictureNumber: number;
  readonly pictureCount: number;
  readonly playback: Playback;
  readonly positionSeconds: number;
  readonly durationSeconds: number;
  /** 0 to 1. */
  readonly volume: number;
}

export interface RemoteScreen {
  /** The "This remote has ended" card instead of the controls. */
  readonly ended: boolean;
  readonly pill: Pill;
  readonly controlsEnabled: boolean;
  readonly tvAwayNote: boolean;
  readonly needsTvOkNote: boolean;
  /** Null until the TV shows a slideshow. */
  readonly show: ShowOnScreen | null;
  readonly failedCommand: Command | null;
}

const CONNECTIONS = { open: "open" } as const;
const PILLS = { showing: "showing", tvAway: "tvAway" } as const;
const PLAYBACKS = { playing: "playing", paused: "paused" } as const;

export function remoteScreen(model: RemoteModel, nowMs: number): RemoteScreen {
  const open = model.connection === CONNECTIONS.open;
  const { playback } = model;
  return {
    ended: model.ended,
    pill: pillOf(model),
    controlsEnabled: !model.ended && open && model.tvPresent && playback !== null,
    tvAwayNote: open && !model.tvPresent,
    needsTvOkNote: model.tvPresent && playback?.needsTvOk === true,
    show:
      playback === null
        ? null
        : {
            title: playback.title,
            pictureNumber: playback.pictureIndex + 1,
            pictureCount: playback.pictureCount,
            playback: playback.ended
              ? "finished"
              : playback.playing
                ? PLAYBACKS.playing
                : PLAYBACKS.paused,
            positionSeconds: open ? positionAt(model, nowMs) : playback.positionSeconds,
            durationSeconds: playback.durationSeconds,
            volume: playback.volume,
          },
    failedCommand: model.failedCommand,
  };
}

function pillOf(model: RemoteModel): Pill {
  if (model.connection !== CONNECTIONS.open) return model.connection;
  return model.tvPresent ? PILLS.showing : PILLS.tvAway;
}

/** The reported position, run on by the clock while the TV plays. */
export function positionAt(model: RemoteModel, nowMs: number): number {
  const { playback } = model;
  if (playback === null) return 0;
  if (!playback.playing || playback.ended) return playback.positionSeconds;
  const elapsedSeconds = Math.max(0, nowMs - model.reportedAtMs) / MILLISECONDS_PER_SECOND;
  return Math.min(playback.durationSeconds, playback.positionSeconds + elapsedSeconds);
}
