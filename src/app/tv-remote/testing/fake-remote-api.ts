import type { Command, PlaybackState } from "../../../tv-remote/tv-protocol";
import type { CommandFailure, RemoteStreamEvent } from "../../../remote-page/remote-model";
import type { RemoteApi } from "../../../remote-page/remote-stream";
import { FakeScheduler } from "../../../ui-kit/testing/fake-scheduler";
import { TvRemoteHolder, type TvRemotes } from "../tv-remote-holder";
import { createTabStorage } from "./memory-tab-storage";

export const REMOTE = { secret: "r7Rk2vN8xT4mWp1Lc9Hb3A", tvCode: "KXQM", slideshowId: "hike" };

export const PLAYING: PlaybackState = {
  playing: true,
  ended: false,
  needsTvOk: false,
  positionSeconds: 90,
  durationSeconds: 400,
  pictureIndex: 18,
  pictureCount: 80,
  volume: 0.8,
  title: "The TV's title",
};

/** A TV the test speaks for: `tell` is its stream, `failure` how it answers commands. */
class FakeRemoteApi implements RemoteApi {
  readonly commands: Command[] = [];
  failure: CommandFailure | null = null;
  closed = false;
  answered: Promise<unknown> = Promise.resolve();
  #listener: (event: RemoteStreamEvent) => void = () => {
    throw new Error("the stream was not opened");
  };

  openStream(listener: (event: RemoteStreamEvent) => void): void {
    this.#listener = listener;
  }

  tell(event: RemoteStreamEvent): void {
    this.#listener(event);
  }

  shows(state: Partial<PlaybackState> = {}, tvPresent = true): void {
    this.tell({ type: "snapshot", tvPresent, state: { ...PLAYING, ...state } });
  }

  send(command: Command): Promise<CommandFailure | null> {
    this.commands.push(command);
    const answer = Promise.resolve(this.failure);
    this.answered = answer;
    return answer;
  }

  close(): void {
    this.closed = true;
  }
}

/** The remote of `REMOTE` held, its TV a fake, the clock the test's. */
export function fakeTvRemotes() {
  const api = new FakeRemoteApi();
  const scheduler = new FakeScheduler();
  const holder = new TvRemoteHolder(createTabStorage(), () => {});
  holder.hold(REMOTE);
  const clock = { ms: 0 };
  const awake = { held: false };
  const remotes: TvRemotes = {
    holder,
    connect: () => api,
    now: () => clock.ms,
    scheduler,
    keepScreenAwake: () => {
      awake.held = true;
      return { release: () => (awake.held = false) };
    },
  };
  const pass = (ms: number) => {
    clock.ms += ms;
    scheduler.advance(ms);
  };
  return { api, holder, awake, remotes, pass };
}
