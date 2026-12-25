import { describe, expect, it } from "vitest";
import { fakeTvRemotes, PLAYING, REMOTE } from "./testing/fake-remote-api";
import { TvRemoteConnection } from "./tv-remote-connection.svelte";

function connected() {
  const parts = fakeTvRemotes();
  const connection = new TvRemoteConnection(REMOTE, {
    remotes: parts.remotes,
    onDisconnected: () => {},
    onError: (error) => {
      throw error;
    },
  });
  parts.api.shows();
  return { ...parts, connection, show: () => connection.screen.show };
}

describe("The remote's sliders until the TV reports (docs/dev/app/TV_REMOTE_SCREEN.md)", () => {
  it("shows the position and the volume it sent at once, and runs on from there", () => {
    const { connection, show, pass } = connected();

    connection.send({ type: "seek", value: 200 });
    connection.send({ type: "volume", value: 0.3 });
    pass(2000);

    expect(show()?.positionSeconds).toBe(202);
    expect(show()?.volume).toBe(0.3);
  });

  it("follows the TV's next report", () => {
    const { api, connection, show } = connected();

    connection.send({ type: "seek", value: 200 });
    api.tell({ type: "state", state: { ...PLAYING, positionSeconds: 198 } });

    expect(show()?.positionSeconds).toBe(198);
  });

  it("goes back to where the TV is when the command did not arrive", async () => {
    const { api, connection, show, pass } = connected();
    api.failure = "failed";

    connection.send({ type: "seek", value: 200 });
    pass(2000);
    await api.answered;

    await expect.poll(() => connection.screen.failedCommand).not.toBeNull();
    expect(show()?.positionSeconds).toBe(PLAYING.positionSeconds + 2);
  });

  it.each([
    ["two seeks", { type: "seek", value: 100 }, { type: "seek", value: 200 }],
    ["a seek and a volume", { type: "seek", value: 100 }, { type: "volume", value: 0.3 }],
    ["a volume and a seek", { type: "volume", value: 0.3 }, { type: "seek", value: 100 }],
  ] as const)("goes back to the TV's report when %s in flight both fail", async (_, one, other) => {
    const { api, connection, show } = connected();
    api.shows({ playing: false });
    api.failure = "failed";

    connection.send(one);
    connection.send(other);

    await expect.poll(() => connection.screen.failedCommand).toEqual(other);
    expect(show()?.positionSeconds).toBe(PLAYING.positionSeconds);
    expect(show()?.volume).toBe(PLAYING.volume);
  });

  it("keeps the value that arrived when only the one after it fails", async () => {
    const { api, connection, show } = connected();
    api.shows({ playing: false });

    connection.send({ type: "seek", value: 100 });
    api.failure = "failed";
    connection.send({ type: "seek", value: 200 });

    await expect.poll(() => connection.screen.failedCommand).not.toBeNull();
    expect(show()?.positionSeconds).toBe(100);
  });

  it("stands at the TV's last report once the stream is lost", () => {
    const { api, connection, show } = connected();
    api.shows({ playing: false });

    connection.send({ type: "seek", value: 200 });
    api.tell({ type: "lost" });

    expect(show()?.positionSeconds).toBe(PLAYING.positionSeconds);
  });

  it("keeps a report that came before the failure", async () => {
    const { api, connection, show } = connected();
    api.failure = "failed";

    connection.send({ type: "volume", value: 0.3 });
    api.tell({ type: "state", state: { ...PLAYING, volume: 0.6 } });

    await expect.poll(() => connection.screen.failedCommand).not.toBeNull();
    expect(show()?.volume).toBe(0.6);
  });
});
