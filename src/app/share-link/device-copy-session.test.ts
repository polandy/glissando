import { describe, expect, it } from "vitest";
import { HttpShareLinkClient } from "../../server-library/http-share-link-client";
import { devicePicture } from "../../server-library/testing/link-copy-harness";
import { serverSlideshow } from "../../server-library/testing/server-store-harness";
import { deviceCopyHarness, ORIGIN } from "./device-copy-session-fixtures";

const COPY = "/api/library/slideshows/<id>";
const HEAD_ABSENT = `HEAD ${COPY}/pictures/<sha256> 404`;
const HEAD_THERE = `HEAD ${COPY}/pictures/<sha256> 200`;
const PUT_PICTURE = `PUT ${COPY}/pictures/<sha256> 201`;
const CLIP = devicePicture("clip", {
  video: { mediaId: "clip-file", sourceMs: 9000, startMs: 0, endMs: 5000 },
});
const TWO = serverSlideshow({ id: "show", pictures: [devicePicture("p1"), devicePicture("p2")] });
const WITH_CLIP = { ...TWO, pictures: [...TWO.pictures, CLIP] };
const ONE_DAY_MS = 86_400_000;

describe("A device slideshow's link through a copy (share_link/IN_THE_APP.md)", () => {
  it("sends nothing before Make the link", async () => {
    const { session, requests } = await deviceCopyHarness(WITH_CLIP);

    await session.open();

    // Two stored pictures of 4 bytes each; the clip is left out.
    expect(session.state).toEqual({ kind: "before", sizeBytes: 8, clipCount: 1 });
    expect(requests()).toEqual([]);
  });

  it("publishes with progress and ends with the link", async () => {
    const { session, link, steps, ports, service, errors } = await deviceCopyHarness(TWO);
    await session.open();

    await session.makeLink();

    const madeAt = new Date(service.now()).toISOString();
    expect(steps.filter(({ kind }) => kind === "copying")).toEqual([
      { kind: "copying", done: 0, count: 2 },
      { kind: "copying", done: 1, count: 2 },
      { kind: "copying", done: 2, count: 2 },
    ]);
    expect(session.state).toEqual({ kind: "link", madeAt });
    const url = new URL(link.state.link?.url ?? "");
    expect(url.origin).toBe(ORIGIN);
    expect(url.pathname).toMatch(/^\/s\/\w+$/);
    expect(ports.copies.get("show")).toMatchObject({ madeAt, finished: true });
    expect(errors).toEqual([]);
  });

  it("cancels and resumes", async () => {
    const { session, ports, requests } = await deviceCopyHarness(TWO);
    await session.open();
    const stop = session.subscribe((state) => {
      if (state.kind === "copying" && state.done === 1) session.cancel();
    });

    await session.makeLink();
    stop();

    expect(session.state).toEqual({ kind: "before", sizeBytes: 8, clipCount: 0 });
    expect(ports.copies.get("show")).toMatchObject({ finished: false });
    requests();
    await session.makeLink();
    expect(requests().filter((line) => line.includes("/pictures/"))).toEqual([
      HEAD_THERE,
      HEAD_ABSENT,
      PUT_PICTURE,
    ]);
    expect(session.state.kind).toBe("link");
  });

  it("cancels when the sheet closes", async () => {
    const { session, ports } = await deviceCopyHarness(TWO);
    await session.open();
    const stop = session.subscribe((state) => {
      if (state.kind === "copying" && state.done === 1) session.close();
    });

    await session.makeLink();
    stop();

    expect(session.state.kind).toBe("before");
    expect(ports.copies.get("show")).toMatchObject({ finished: false });
  });

  it("reports a server that does not answer and one without room", async () => {
    const silent = await deviceCopyHarness(TWO);
    await silent.session.open();
    silent.control.down = true;
    await silent.session.makeLink();
    expect(silent.session.state).toEqual({ kind: "failed", failure: "unanswered" });
    silent.control.down = false;
    await silent.session.retry();
    expect(silent.session.state.kind).toBe("link");

    const full = await deviceCopyHarness(TWO);
    await full.session.open();
    full.pictureUploads.answer = () => new Response("", { status: 507 });
    await full.session.makeLink();
    expect(full.session.state).toEqual({ kind: "failed", failure: "noRoom" });
    expect([...silent.errors, ...full.errors]).toEqual([]);
  });

  it("updates the same copy and keeps the address", async () => {
    const { session, link, service, shown, ports, documentOf } = await deviceCopyHarness(TWO);
    await session.open();
    await session.makeLink();
    const address = link.state.link?.url;
    const copyId = ports.copies.get("show")?.copyId ?? "";

    service.advanceClock(ONE_DAY_MS);
    shown.slideshow = { ...TWO, title: "Sommer am See" };
    await session.update();

    const madeAt = new Date(service.now()).toISOString();
    expect(session.state).toEqual({ kind: "link", madeAt });
    expect(link.state.link?.url).toBe(address);
    expect(ports.copies.get("show")).toEqual({ copyId, madeAt, finished: true });
    expect(documentOf(copyId).title).toBe("Sommer am See");
  });

  it("shows a remembered copy's link at once when the sheet opens later", async () => {
    const first = await deviceCopyHarness(TWO);
    await first.session.open();
    await first.session.makeLink();
    const address = first.link.state.link?.url;

    const later = first.sessions();
    await later.session.open();

    expect(later.session.state.kind).toBe("link");
    expect(later.steps.map(({ kind }) => kind)).not.toContain("before");
    expect(later.link.state.link?.url).toBe(address);
  });

  it("says that a remembered copy's link could not be read, and reads it again", async () => {
    const first = await deviceCopyHarness(TWO);
    await first.session.open();
    await first.session.makeLink();

    const later = first.sessions();
    first.control.down = true;
    await later.session.open();
    expect(later.session.state).toEqual({ kind: "failed", failure: "unread" });

    first.control.down = false;
    await later.session.retry();
    expect(later.session.state.kind).toBe("link");
    expect(later.link.state.link?.url).toBe(first.link.state.link?.url);
  });

  it("forgets a copy the server no longer knows", async () => {
    const { session, ports, api, sessions } = await deviceCopyHarness(TWO);
    await session.open();
    await session.makeLink();
    const copyId = ports.copies.get("show")?.copyId ?? "";
    // Turned off on another device: the server deletes the copy with its link.
    await new HttpShareLinkClient(api).unshare(copyId);

    const later = sessions();
    await later.session.open();

    expect(later.session.state).toEqual({ kind: "before", sizeBytes: 8, clipCount: 0 });
    expect(ports.copies.get("show")).toBeUndefined();
  });

  it("says that the slideshow could not be read for the copy, and reads it again", async () => {
    const { session, shown, errors } = await deviceCopyHarness(TWO);
    shown.slideshow = { ...TWO, pictures: [...TWO.pictures, devicePicture("lost")] };

    await session.open();
    expect(session.state).toEqual({ kind: "failed", failure: "unexpected" });
    expect(errors.splice(0)).toHaveLength(1);

    shown.slideshow = TWO;
    await session.retry();
    expect(session.state).toEqual({ kind: "before", sizeBytes: 8, clipCount: 0 });
  });

  it("says that a failed update left the link on, and updates on Try again", async () => {
    const { session, link, control, ports } = await deviceCopyHarness(TWO);
    await session.open();
    await session.makeLink();
    const address = link.state.link?.url;

    control.down = true;
    await session.update();
    expect(session.state).toEqual({ kind: "failed", failure: "updateUnanswered" });
    expect(ports.copies.get("show")?.finished).toBe(true);

    control.down = false;
    await session.retry();
    expect(session.state.kind).toBe("link");
    expect(link.state.link?.url).toBe(address);
  });

  it("shows the working link of a new copy once an update finds the copy gone", async () => {
    const { session, link, ports, service, api } = await deviceCopyHarness(TWO);
    await session.open();
    await session.makeLink();
    const gone = ports.copies.get("show")?.copyId ?? "";
    // Deleted on the server meanwhile, as its clean-up or another device may do.
    const path = `api/library/slideshows/${gone}`;
    await api.fetch(new URL(path, api.appUrl), { method: "DELETE" });

    await session.update();

    const copyId = ports.copies.get("show")?.copyId ?? "";
    expect(copyId).not.toBe(gone);
    expect(session.state.kind).toBe("link");
    const { json } = service.send("GET", `/api/library/slideshows/${copyId}`);
    const token = (json["share"] as { token: string } | null)?.token;
    expect(token).toBeDefined();
    expect(link.state.link?.url).toBe(`${ORIGIN}/s/${token ?? ""}`);
  });

  it("turning off forgets the copy", async () => {
    const { session, link, ports, service, turnedOff } = await deviceCopyHarness(TWO);
    await session.open();
    await session.makeLink();
    const copyId = ports.copies.get("show")?.copyId ?? "";

    await link.turnOff();

    expect(turnedOff.count).toBe(1);
    expect(ports.copies.get("show")).toBeUndefined();
    expect(service.send("GET", `/api/library/slideshows/${copyId}`).status).toBe(404);
  });
});
