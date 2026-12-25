import { describe, expect, it } from "vitest";
import { CODE, OTHER_SECRET, SECRET, SLIDESHOWS, harness } from "./tv-session-fixtures";

describe("the TV sheet's code step (tv_remote/IN_THE_APP.md)", () => {
  it("opens on the code step, naming the TV's address", () => {
    const { session } = harness();

    session.open();

    expect(session.state.step).toBe("code");
    expect(session.state.code).toBe("");
    expect(session.tvAddress).toBe("photos.example.org/tv");
  });

  it("keeps a typed code upper-cased, its letters only", async () => {
    const { session } = harness();
    session.open();

    await session.type("kx1q");

    expect(session.state.code).toBe("KXQ");
  });

  it("connects once four letters are in", async () => {
    const { session, api } = harness();
    session.open();

    const connecting = session.type(CODE);
    expect(session.state.pending).toBe("claim");
    await connecting;
    await api.settled();

    expect(session.state).toMatchObject({ step: "pick", connectedCode: CODE });
    expect(session.state.slideshows).toEqual(SLIDESHOWS);
    expect(api.codes.has(CODE)).toBe(false);
  });

  it("does not connect on three", async () => {
    const { session, api } = harness();
    session.open();

    await session.type("KXQ");

    expect(session.state).toMatchObject({ step: "code", code: "KXQ", pending: null });
    expect(api.codes.has(CODE)).toBe(true);
  });

  it("ignores typing while it asks the server", async () => {
    const { session } = harness();
    session.open();
    const connecting = session.type(CODE);

    await session.type("KX");

    expect(session.state.code).toBe(CODE);
    await connecting;
    expect(session.state.step).toBe("pick");
  });

  it("connects at once with a prefilled code", async () => {
    const { session, api } = harness();

    session.open("kxqm");
    expect(session.state.pending).toBe("claim");
    await api.settled();

    expect(session.state.step).toBe("pick");
    expect(session.state.slideshows).toEqual(SLIDESHOWS);
  });

  it("empties the code and reports no match on a wrong code", async () => {
    const { session, errors } = harness();
    session.open();

    await session.type("ABCD");

    expect(session.state).toMatchObject({ step: "code", code: "", refused: "noMatch" });
    await session.type("1");
    expect(session.state.refused).toBe("noMatch");
    await session.type("K");
    expect(session.state).toMatchObject({ code: "K", refused: null });
    expect(errors).toEqual([]);
  });

  it("reports too many attempts", async () => {
    const { session, api, errors } = harness();
    api.lockedOut = true;
    session.open();

    await session.type(CODE);

    expect(session.state).toMatchObject({ step: "code", code: CODE, refused: "tooMany" });
    api.lockedOut = false;
    await session.type("KX");
    expect(session.state).toMatchObject({ code: CODE, refused: "tooMany", pending: null });
    expect(errors).toEqual([]);
  });

  it("keeps the code when the server does not answer", async () => {
    const { session, api } = harness();
    session.open();
    api.down = true;

    await session.type(CODE);
    expect(session.state).toMatchObject({
      step: "code",
      code: CODE,
      unanswered: "claim",
      pending: null,
    });
    api.down = false;
    await session.retry();

    expect(session.state).toMatchObject({ step: "pick", unanswered: null });
  });

  it("claims again when the fourth letter is entered again", async () => {
    const { session, api } = harness();
    session.open();
    api.down = true;
    await session.type(CODE);
    api.down = false;

    await session.type(CODE);

    expect(session.state.step).toBe("pick");
  });

  it("disconnects a claim that lands after the sheet closed", async () => {
    const { session, api } = harness();
    session.open();

    const connecting = session.type(CODE);
    session.close();
    await connecting;
    await api.settled();

    expect(session.state.step).toBe("closed");
    expect(api.disconnected).toEqual([SECRET]);
  });

  it("stays closed when a code that matches no TV is answered after the sheet closed", async () => {
    const { session, api, errors } = harness();
    session.open();

    const connecting = session.type("ABCD");
    session.close();
    await connecting;

    expect(api.disconnected).toEqual([]);
    expect(session.state.step).toBe("closed");
    expect(errors).toEqual([]);
  });

  it("leaves the reopened sheet's claim pending when the old claim lands after the close", async () => {
    const { session, api } = harness();
    session.open();
    const landOld = api.hold("claim");
    const oldClaim = session.type(CODE);
    session.close();
    api.codes.set(CODE, OTHER_SECRET);
    session.open();
    const landNew = api.hold("claim");
    const newClaim = session.type(CODE);

    landOld();
    await oldClaim;

    expect(api.disconnected).toEqual([SECRET]);
    expect(session.state).toMatchObject({ step: "code", pending: "claim" });
    landNew();
    await newClaim;
    expect(session.state).toMatchObject({ step: "pick", pending: null });
  });

  it("drops an unreachable server's late answer, leaving the reopened sheet's request alone", async () => {
    const { session, api, errors } = harness();
    session.open();
    api.down = true;
    const landOld = api.hold("claim");
    const oldClaim = session.type(CODE);
    api.down = false;
    session.close();
    session.open();
    const landNew = api.hold("claim");
    const newClaim = session.type(CODE);

    landOld();
    await oldClaim;

    expect(session.state).toMatchObject({ step: "code", pending: "claim", unanswered: null });
    landNew();
    await newClaim;
    expect(session.state).toMatchObject({ step: "pick", unanswered: null });
    expect(errors).toEqual([]);
  });

  it("stays closed, unanswered nothing, when the server does not answer a claim after the close", async () => {
    const { session, api } = harness();
    session.open();
    api.down = true;

    const connecting = session.type(CODE);
    session.close();
    await connecting;

    expect(session.state).toMatchObject({ step: "closed", unanswered: null, pending: null });
  });
});
