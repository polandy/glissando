import { describe, expect, it } from "vitest";
import type { FakePreview } from "./testing/fake-export-ports";
import { FakeExportPorts, fakeTarget } from "./testing/fake-export-ports";
import { FRAMES, opened, running } from "./video-export-session-fixtures";

describe("VideoExportSession — running", () => {
  it("writes a private file named after the title and preset, and reports progress", async () => {
    const ports = new FakeExportPorts();
    const sheet = await opened(ports);
    const previews: FakePreview[] = [];
    sheet.onPreview = (preview) => previews.push(preview);

    const { run } = await running(ports, sheet);
    expect(sheet.state).toEqual({
      kind: "running",
      preset: "1080p",
      framesDone: 0,
      framesTotal: FRAMES,
      remainingMs: null,
      pausedInBackground: false,
    });
    run.onProgress({ framesDone: 120, framesTotal: FRAMES, remainingMs: 4_500 }, { frame: 119 });

    expect(ports.privateTargets.map((target) => target.fileName)).toEqual([
      "Sommer am See (1080p).mp4",
    ]);
    expect(run).toMatchObject({ preset: "1080p", audioCodec: "aac" });
    expect(sheet.state).toMatchObject({ framesDone: 120, remainingMs: 4_500 });
    expect(previews).toEqual([{ frame: 119 }]);
  });

  it("asks where to save first where the browser can, in the same call as the click", async () => {
    const ports = new FakeExportPorts();
    ports.pickerAvailable = true;
    ports.picked = fakeTarget("picked", "Urlaub.mp4");
    const sheet = await opened(ports);

    // No await before the picker: it needs the click's user gesture.
    void sheet.start();
    expect(ports.pickedNames).toEqual(["Sommer am See (1080p).mp4"]);
    const run = await ports.nextRun();

    expect(run.target).toBe(ports.picked);
    expect(ports.privateTargets).toEqual([]);
  });

  it("goes back to choose, nothing started, when the picker is dismissed", async () => {
    const ports = new FakeExportPorts();
    ports.pickerAvailable = true;
    ports.picked = null;
    const sheet = await opened(ports);

    await sheet.start();

    expect(sheet.state).toMatchObject({ kind: "choose", starting: false });
    expect(ports.runs).toEqual([]);
  });

  it("shows a target that cannot be created as failed and logs it", async () => {
    const ports = new FakeExportPorts();
    ports.pickerAvailable = true;
    const refused = new Error("not allowed");
    ports.pickerError = refused;
    const sheet = await opened(ports);

    await sheet.start();

    expect(sheet.state).toEqual({ kind: "failed", error: refused });
    expect(ports.logged).toEqual([refused]);
  });

  it("keeps the screen awake exactly while the export runs", async () => {
    const ports = new FakeExportPorts();
    const sheet = await opened(ports);

    const { ended } = await running(ports, sheet);
    expect(ports.awake).toBe(1);
    ports.finish({ kind: "done", frames: FRAMES, file: new File(["mp4"], "x.mp4") });
    await ended;

    expect(sheet.state.kind).toBe("done");
    expect(ports.awake).toBe(0);
  });

  it("marks the run paused after a hidden stretch without progress, and OK clears it", async () => {
    const ports = new FakeExportPorts();
    const sheet = await opened(ports);
    const { run } = await running(ports, sheet);

    ports.visibility.hide();
    ports.clock.ms += 60_000;
    expect(run.clock.now()).toBe(0);
    ports.visibility.show();

    expect(sheet.state).toMatchObject({ kind: "running", pausedInBackground: true });
    sheet.acknowledgePause();
    expect(sheet.state).toMatchObject({ kind: "running", pausedInBackground: false });
  });

  it("marks the run paused when it stalls after a frame finished on the hidden page", async () => {
    const ports = new FakeExportPorts();
    const sheet = await opened(ports);
    const { run } = await running(ports, sheet);

    ports.visibility.hide();
    ports.clock.ms += 1_000;
    run.onProgress({ framesDone: 1, framesTotal: FRAMES, remainingMs: 4_500 }, { frame: 0 });
    ports.clock.ms += 600_000;
    ports.visibility.show();

    expect(sheet.state).toMatchObject({ kind: "running", pausedInBackground: true });
    expect(run.clock.now()).toBe(1_000);
  });

  it("marks a run that starts on a hidden page paused when it is shown", async () => {
    const ports = new FakeExportPorts();
    const sheet = await opened(ports);
    ports.visibility.hide();
    await running(ports, sheet);
    ports.clock.ms += 60_000;

    ports.visibility.show();

    expect(sheet.state).toMatchObject({ pausedInBackground: true });
  });

  it("does not listen to visibility before a run starts or after it ends", async () => {
    const ports = new FakeExportPorts();
    const sheet = await opened(ports);
    expect(ports.visibility.listeners).toBe(0);

    const { ended } = await running(ports, sheet);
    expect(ports.visibility.listeners).toBe(1);
    ports.finish({ kind: "done", frames: FRAMES, file: new File(["mp4"], "x.mp4") });
    await ended;

    expect(sheet.state.kind).toBe("done");
    expect(ports.visibility.listeners).toBe(0);
  });

  it("stops listening to visibility when the sheet closes on a running export", async () => {
    const ports = new FakeExportPorts();
    const sheet = await opened(ports);
    await running(ports, sheet);
    expect(ports.visibility.listeners).toBe(1);

    sheet.close();

    expect(ports.visibility.listeners).toBe(0);
  });
});
