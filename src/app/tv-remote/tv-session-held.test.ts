import { describe, expect, it } from "vitest";
import { CODE, SECRET, harness } from "./tv-session-fixtures";

describe("the sheet of a held TV", () => {
  const held = { secret: SECRET, tvCode: CODE, slideshowId: "july" };

  function openHeld() {
    const parts = harness({ openedFrom: "hike" });
    parts.holder.hold(held);
    parts.session.open();
    return parts;
  }

  it("holds what the TV shows when the sheet closed before show was answered", async () => {
    const { session, api, holder, opened } = openHeld();
    await api.settled();

    const showing = session.show();
    session.close();
    await showing;

    expect(holder.held).toEqual({ ...held, slideshowId: "hike" });
    expect(opened).toEqual([]);
  });

  it("keeps the remote when the server does not answer Disconnect", async () => {
    const { session, api, holder, logged } = openHeld();
    await api.settled();
    api.down = true;

    session.disconnect();
    await api.settled();

    expect(session.state.step).toBe("closed");
    expect(logged).toHaveLength(1);
    expect(holder.held).toEqual(held);
  });
});
