import { describe, expect, it } from "vitest";
import { tvHarness } from "./testing/tv-routes-harness";
import { playingState } from "./testing/tv-hub-harness";
import {
  MAX_DOCUMENT_BYTES,
  MAX_TV_REQUEST_BYTES,
  maxBodyBytes,
  ORIGIN_HEADER,
} from "../library-http";
import { MAX_WRONG_CLAIMS } from "./claim-lockout";
import { MAX_SESSIONS, MAX_SESSIONS_PER_ORIGIN } from "./tv-hub";
import { isTvPath } from "./tv-routes";

const KEY_PATTERN = /^[A-Za-z0-9_-]{22}$/;
/** Origins that fill the hub exactly: MAX_SESSIONS_PER_ORIGIN sessions each. */
const originHeader = (index: number) => ({
  [ORIGIN_HEADER]: `origin-${Math.floor(index / MAX_SESSIONS_PER_ORIGIN)}`,
});
const UNKNOWN_KEY = "AAAAAAAAAAAAAAAAAAAAAA";

describe("making a session", () => {
  it("POST /api/tv/sessions answers 201 with a key and a code, never stored", () => {
    const response = tvHarness().send("POST", "/api/tv/sessions");
    expect(response.status).toBe(201);
    expect(response.json["tvKey"]).toMatch(KEY_PATTERN);
    expect(response.json["code"]).toMatch(/^[A-Z]{4}$/);
    expect(response.headers["cache-control"]).toBe("no-store");
  });

  it("POST /api/share/{token}/tv answers 201 with a key and the remote's secret", () => {
    const tv = tvHarness();
    const response = tv.send("POST", `/api/share/${tv.shareSlideshow()}/tv`);
    expect(response.status).toBe(201);
    expect(response.json["tvKey"]).toMatch(KEY_PATTERN);
    expect(response.json["remoteSecret"]).toMatch(KEY_PATTERN);
  });

  it("POST /api/share/{token}/tv answers 404 expired for a link past its expiry", () => {
    const tv = tvHarness();
    const id = tv.createSlideshow();
    const shared = tv.library.send("POST", `/api/library/slideshows/${id}/share`, {
      body: { expiresInSeconds: 1 },
    });
    const path = `/api/share/${String(shared.json["token"])}/tv`;
    expect(tv.send("POST", path).status).toBe(201);
    tv.library.advanceClock(1000);
    const response = tv.send("POST", path);
    expect([response.status, response.json["error"]]).toEqual([404, "expired"]);
  });

  it("POST /api/share/{token}/tv answers 404 notShared for a token nothing is shared by", () => {
    const response = tvHarness().send("POST", `/api/share/${UNKNOWN_KEY}/tv`);
    expect([response.status, response.json["error"]]).toEqual([404, "notShared"]);
  });

  it("answers 429 tooManyAttempts to an address that claims wrong codes, and no other", () => {
    const tv = tvHarness();
    const { code } = tv.claimedSession();
    const claim = (body: unknown, address: string) =>
      tv.send("POST", "/api/library/tv/claim", { body, headers: { [ORIGIN_HEADER]: address } });
    for (let i = 0; i < MAX_WRONG_CLAIMS; i++) {
      expect(claim({ code: "ZZZZ" }, "guesser").json["error"]).toBe("noSuchCode");
    }
    expect([claim({ code }, "guesser").status, claim({ code }, "guesser").json["error"]]).toEqual([
      429,
      "tooManyAttempts",
    ]);
    expect(claim({ code: "ZZZZ" }, "phone").json["error"]).toBe("noSuchCode");
  });

  it("holds each address to its own sessions: a flood never ends another address's", () => {
    const tv = tvHarness();
    const keep = tv.send("POST", "/api/tv/sessions", { headers: { [ORIGIN_HEADER]: "calm" } });
    for (let i = 0; i <= MAX_SESSIONS; i++) {
      tv.send("POST", "/api/tv/sessions", { headers: { [ORIGIN_HEADER]: "flood" } });
    }
    const probe = tv.send("GET", `/api/tv/${String(keep.json["tvKey"])}/show`);
    expect(probe.json["error"]).toBe("notShown");
  });

  it("answers 503 tvFull while MAX_SESSIONS pairings are in use, on either way", () => {
    const tv = tvHarness();
    const token = tv.shareSlideshow();
    const made = Array.from({ length: MAX_SESSIONS }, (_, index) =>
      tv.send("POST", `/api/share/${token}/tv`, { headers: originHeader(index) }),
    );
    made.forEach((response) =>
      tv.openStream(`/api/tv/remote/${String(response.json["remoteSecret"])}/events`),
    );
    expect(made.every((response) => response.status === 201)).toBe(true);
    const wayA = tv.send("POST", "/api/tv/sessions", { headers: originHeader(0) });
    const wayB = tv.send("POST", `/api/share/${token}/tv`, { headers: originHeader(0) });
    expect([wayA.status, wayA.json["error"]]).toEqual([503, "tvFull"]);
    expect([wayB.status, wayB.json["error"]]).toEqual([503, "tvFull"]);
  });

  it("refuses a body that is not application/json with 415 notJson", () => {
    const response = tvHarness().send("POST", "/api/tv/sessions", {
      headers: { "content-type": "text/plain" },
    });
    expect([response.status, response.json["error"]]).toEqual([415, "notJson"]);
  });
});

describe("the streams", () => {
  it("open with the event-stream headers and a snapshot", () => {
    const tv = tvHarness();
    const { tvKey, remoteSecret } = tv.claimedSession();
    const tvStream = tv.openStream(`/api/tv/${tvKey}/events`);
    const remote = tv.openStream(`/api/tv/remote/${remoteSecret}/events`);
    expect(tvStream.response.headers["content-type"]).toBe("text/event-stream");
    expect(tvStream.events[0]).toEqual({
      name: "snapshot",
      data: { claimed: true, showing: false, remotePresent: false },
    });
    expect(remote.events).toEqual([{ name: "snapshot", data: { tvPresent: true, state: null } }]);
  });

  it.each([
    ["the TV's", `/api/tv/${UNKNOWN_KEY}/events`],
    ["the remote's", `/api/tv/remote/${UNKNOWN_KEY}/events`],
  ])("answer 404 noSuchTv for %s stream of no session", (_, path) => {
    const response = tvHarness().send("GET", path);
    expect([response.status, response.json["error"]]).toEqual([404, "noSuchTv"]);
  });

  it("end at once when the session ended between the answer and its opening", () => {
    const tv = tvHarness();
    const { tvKey, remoteSecret } = tv.claimedSession();
    const answer = tv.answer("GET", `/api/tv/${tvKey}/events`);
    tv.send("POST", `/api/tv/remote/${remoteSecret}/command`, { body: { type: "disconnect" } });
    const events: string[] = [];
    let closed = false;
    if (!("open" in answer)) throw new Error("no stream");
    answer.open({ send: (event) => events.push(event.name), close: () => (closed = true) });
    expect([events, closed]).toEqual([["end"], true]);
  });
});

describe("state reports and commands", () => {
  it("PUT state answers 204 and passes the state to the remote", () => {
    const tv = tvHarness();
    const { tvKey, remoteSecret } = tv.claimedSession();
    const remote = tv.openStream(`/api/tv/remote/${remoteSecret}/events`);
    const response = tv.send("PUT", `/api/tv/${tvKey}/state`, { body: playingState });
    expect(response.status).toBe(204);
    expect(remote.events.at(-1)).toEqual({ name: "state", data: playingState });
  });

  it.each([
    ["a volume over 1", { ...playingState, volume: 1.5 }],
    ["a missing field", { ...playingState, title: undefined }],
    ["an unknown field", { ...playingState, muted: true }],
  ])("PUT state refuses %s with 400 invalidState", (_, body) => {
    const tv = tvHarness();
    const { tvKey } = tv.claimedSession();
    const response = tv.send("PUT", `/api/tv/${tvKey}/state`, { body });
    expect([response.status, response.json["error"]]).toEqual([400, "invalidState"]);
  });

  it("PUT state answers 404 noSuchTv for a key no session has", () => {
    const response = tvHarness().send("PUT", `/api/tv/${UNKNOWN_KEY}/state`, {
      body: playingState,
    });
    expect([response.status, response.json["error"]]).toEqual([404, "noSuchTv"]);
  });

  it("a command answers 204 and reaches the TV's stream", () => {
    const tv = tvHarness();
    const { tvKey, remoteSecret } = tv.claimedSession();
    const tvStream = tv.openStream(`/api/tv/${tvKey}/events`);
    const response = tv.send("POST", `/api/tv/remote/${remoteSecret}/command`, {
      body: { type: "seek", value: 30 },
    });
    expect(response.status).toBe(204);
    expect(tvStream.events.at(-1)).toEqual({ name: "command", data: { type: "seek", value: 30 } });
  });

  it.each([
    ["no TV stream is open", "known", { type: "play" }, 409, "tvAway"],
    ["an unknown command", "known", { type: "rewind" }, 400, "invalidCommand"],
    ["a value on play", "known", { type: "play", value: 1 }, 400, "invalidCommand"],
    ["a secret no session has", "unknown", { type: "play" }, 404, "noSuchTv"],
  ])("a command answers %s with %i %s", (_, secretKind, body, status, error) => {
    const tv = tvHarness();
    const { remoteSecret } = tv.claimedSession();
    const secret = secretKind === "known" ? remoteSecret : UNKNOWN_KEY;
    const response = tv.send("POST", `/api/tv/remote/${secret}/command`, { body });
    expect([response.status, response.json["error"]]).toEqual([status, error]);
  });

  it("disconnect ends both streams and the session", () => {
    const tv = tvHarness();
    const { tvKey, remoteSecret } = tv.claimedSession();
    const tvStream = tv.openStream(`/api/tv/${tvKey}/events`);
    const remote = tv.openStream(`/api/tv/remote/${remoteSecret}/events`);
    const path = `/api/tv/remote/${remoteSecret}/command`;
    expect(tv.send("POST", path, { body: { type: "disconnect" } }).status).toBe(204);
    expect([tvStream.names().at(-1), remote.names().at(-1)]).toEqual(["end", "end"]);
    expect(tv.send("POST", path, { body: { type: "play" } }).json["error"]).toBe("noSuchTv");
  });
});

describe("routing and logs", () => {
  it.each([
    ["GET", "/api/tv/sessions"],
    ["PUT", "/api/library/tv/claim"],
    ["POST", "/api/tv/KEY/events"],
    ["GET", "/api/tv/KEY/state"],
    ["GET", "/api/tv/KEY/show/0/pictures/0"],
    ["GET", "/api/tv/KEY/events/extra"],
    ["GET", "/api/tv/remote/KEY/command"],
    ["GET", "/api/tv/remote/KEY/unknown"],
    ["GET", "/internal/tv-picture/KEY"],
    ["toString", "/api/tv/sessions"],
  ])("answers %s %s with 404 notFound", (method, path) => {
    const response = tvHarness().send(method, path);
    expect([response.status, response.json["error"]]).toEqual([404, "notFound"]);
  });

  it("logs every request without its key, secret, code or share token", () => {
    const tv = tvHarness();
    const token = tv.shareSlideshow();
    tv.send("POST", `/api/share/${token}/tv`);
    const { tvKey, code, remoteSecret } = tv.claimedSession();
    tv.openStream(`/api/tv/${tvKey}/events`);
    tv.send("POST", `/api/tv/remote/${remoteSecret}/command`, { body: { type: "play" } });
    expect(tv.logged).toEqual([
      "POST /api/share/…/tv 201",
      "POST /api/tv/sessions 201",
      "POST /api/library/tv/claim 200",
      "GET /api/tv/…/events 200",
      "POST /api/tv/remote/…/command 204",
    ]);
    const all = tv.logged.join("\n");
    for (const secret of [token, tvKey, code, remoteSecret]) expect(all).not.toContain(secret);
  });

  it.each([
    ["/api/tv/sessions", true],
    ["/api/library/tv/claim", true],
    ["/internal/tv-picture/KEY/0", true],
    ["/api/share/TOKEN/tv", true],
    ["/api/share/TOKEN", false],
    ["/api/share/TOKEN/tv/extra", false],
    ["/api/library/slideshows", false],
    ["/api/tvs", false],
  ])("counts %s as a TV path: %s", (path, expected) => {
    expect(isTvPath(path)).toBe(expected);
  });
});

describe("the remote's status", () => {
  it("GET /api/tv/remote/{remoteSecret} answers 204 and opens no stream", () => {
    const tv = tvHarness();
    const { tvKey, remoteSecret } = tv.claimedSession();
    const tvStream = tv.openStream(`/api/tv/${tvKey}/events`);
    const response = tv.send("GET", `/api/tv/remote/${remoteSecret}`);
    expect([response.status, response.headers["cache-control"]]).toEqual([204, "no-store"]);
    expect(tvStream.names()).toEqual(["snapshot"]);
  });

  it("answers 404 noSuchTv once the session is gone", () => {
    const response = tvHarness().send("GET", `/api/tv/remote/${UNKNOWN_KEY}`);
    expect([response.status, response.json["error"]]).toEqual([404, "noSuchTv"]);
  });
});

describe("a TV or public share request's body", () => {
  it.each([
    "/api/tv/sessions",
    `/api/tv/${UNKNOWN_KEY}/state`,
    `/api/tv/remote/${UNKNOWN_KEY}/command`,
    "/api/library/tv/claim",
    `/api/library/tv/${UNKNOWN_KEY}/show`,
    `/api/share/${UNKNOWN_KEY}/tv`,
    `/api/share/${UNKNOWN_KEY}`,
  ])("%s is at most MAX_TV_REQUEST_BYTES", (path) => {
    expect(maxBodyBytes(path)).toBe(MAX_TV_REQUEST_BYTES);
  });

  it("is far below a slideshow's", () => {
    expect(MAX_TV_REQUEST_BYTES).toBeLessThan(MAX_DOCUMENT_BYTES / 100);
  });

  it("past the limit is refused with 413 tooLarge", async () => {
    const response = await tvHarness().handle({
      method: "POST",
      path: "/api/tv/sessions",
      headers: { "content-type": "application/json" },
      body: { kind: "tooLarge" },
    });
    expect(response.status).toBe(413);
  });
});
