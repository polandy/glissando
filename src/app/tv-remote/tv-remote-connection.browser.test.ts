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

  it("keeps a report that came before the failure", async () => {
    const { api, connection, show } = connected();
    api.failure = "failed";

    connection.send({ type: "volume", value: 0.3 });
    api.tell({ type: "state", state: { ...PLAYING, volume: 0.6 } });

    await expect.poll(() => connection.screen.failedCommand).not.toBeNull();
    expect(show()?.volume).toBe(0.6);
  });
});
