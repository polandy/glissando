import {
  INITIAL_REMOTE_MODEL,
  remoteModelAfter,
  type CommandFailure,
  type RemoteEvent,
} from "../../remote-page/remote-model";
import { remoteScreen, type RemoteModel } from "../../remote-page/remote-screen";
import type { RemoteApi } from "../../remote-page/remote-stream";
import type { Command } from "../../tv-remote/tv-protocol";
import type { HeldRemote, TvRemotes } from "./tv-remote-holder";

/** How often the position runs on while the TV plays. */
const TICK_MS = 250;
const DISCONNECT = { type: "disconnect" } as const;
const SLIDERS = { position: "seek", volume: "volume" } as const;
const SESSION_ENDED = { reason: "ended" } as const;
const EVENTS = { sent: "commandSent", failed: "commandFailed", end: "end" } as const;

interface SentCommand {
  readonly command: Command;
  readonly atMs: number;
}

/** What a slider's command leads to, shown until the TV reports it. */
function modelOnceObeyed(model: RemoteModel, { command, atMs }: SentCommand): RemoteModel {
  const { playback } = model;
  if (playback === null) return model;
  switch (command.type) {
    case SLIDERS.position:
      return {
        ...model,
        playback: { ...playback, positionSeconds: command.value },
        reportedAtMs: atMs,
      };
    case SLIDERS.volume:
      return { ...model, playback: { ...playback, volume: command.value } };
    default:
      return model;
  }
}

export interface TvRemoteConnectionPorts {
  readonly remotes: TvRemotes;
  /** "Disconnect" ended the session. */
  onDisconnected(): void;
  onError(error: unknown): void;
}

/** The remote's screen over its live stream; closing it leaves the session and the TV running. */
export class TvRemoteConnection {
  /** Only what the TV reported, so a command that failed leaves nothing behind. */
  #model = $state.raw<RemoteModel>(INITIAL_REMOTE_MODEL);
  /** Sent since the TV's last report, without those that failed. */
  #unreported = $state.raw<readonly SentCommand[]>([]);
  #nowMs = $state(0);
  readonly screen = $derived(
    remoteScreen(this.#unreported.reduce(modelOnceObeyed, this.#model), this.#nowMs),
  );
  readonly #held: HeldRemote;
  readonly #ports: TvRemoteConnectionPorts;
  readonly #api: RemoteApi;
  readonly #awake: { release(): void };
  #cancelTick = () => {};
  #disconnecting = false;
  #closed = false;

  constructor(held: HeldRemote, ports: TvRemoteConnectionPorts) {
    this.#held = held;
    this.#ports = ports;
    this.#api = ports.remotes.connect(held.secret);
    this.#awake = ports.remotes.keepScreenAwake();
    this.#api.openStream((event) => this.#take(event));
  }

  send(command: Command): void {
    if (command.type === DISCONNECT.type) this.#disconnecting = true;
    this.#nowMs = this.#ports.remotes.now();
    const sent: SentCommand = { command, atMs: this.#nowMs };
    this.#unreported = [...this.#unreported, sent];
    this.#api
      .send(command)
      .then((failure) => {
        if (failure !== null) this.#unreported = this.#unreported.filter((one) => one !== sent);
        this.#answered(command, failure);
      })
      .catch(this.#ports.onError);
  }

  /** "Try again": sends the command that did not arrive once more. */
  tryAgain(): void {
    const { failedCommand } = this.#model;
    if (failedCommand !== null) this.send(failedCommand);
  }

  close(): void {
    this.#closed = true;
    this.#cancelTick();
    this.#awake.release();
    this.#api.close();
  }

  #answered(command: Command, failure: CommandFailure | null): void {
    if (command.type === DISCONNECT.type) {
      if (failure === null || failure === SESSION_ENDED.reason) return this.#disconnected();
      this.#disconnecting = false;
    }
    this.#take(
      failure === null ? { type: EVENTS.sent } : { type: EVENTS.failed, command, reason: failure },
    );
  }

  #disconnected(): void {
    this.#ports.remotes.holder.forget(this.#held.secret);
    if (this.#closed) return;
    this.close();
    this.#ports.onDisconnected();
  }

  #take(event: RemoteEvent): void {
    if (this.#closed) return;
    // The stream's end may overtake the answer to the disconnect that caused it.
    if (event.type === EVENTS.end && this.#disconnecting) return this.#disconnected();
    this.#nowMs = this.#ports.remotes.now();
    const { playback: reported } = this.#model;
    this.#model = remoteModelAfter(this.#model, event, this.#nowMs);
    if (this.#model.playback !== reported) this.#unreported = [];
    if (this.#model.ended) {
      this.#ports.remotes.holder.forget(this.#held.secret);
      this.close();
      return;
    }
    this.#cancelTick();
    const { tvPresent, playback } = this.#model;
    if (tvPresent && playback?.playing === true) this.#tick();
  }

  #tick(): void {
    const { scheduler, now } = this.#ports.remotes;
    this.#cancelTick = scheduler.after(TICK_MS, () => {
      this.#nowMs = now();
      this.#tick();
    });
  }
}
