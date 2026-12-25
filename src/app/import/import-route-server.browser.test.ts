import { noVideoClips } from "./testing/import-session-fixtures";
import { flushSync, tick } from "svelte";
import { FakePictureChecker } from "../../culling/testing/fake-picture-checker";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { fakeRemovalPorts, fakeStoppedPickText } from "../testing/picture-intake-ports";
import { ServerLibraryUnavailableError } from "../../server-library/server-library-client";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { createTranslator } from "../i18n/translator";
import { mountWithTranslator } from "../testing/mount-with-translator";
import { Toaster } from "../toast/toaster";
import { ImportSession, type ImportSessionPorts } from "./import-session";
import ImportRoute from "./ImportRoute.svelte";

let unmounts: (() => void)[] = [];
afterEach(() => {
  for (const unmount of unmounts) unmount();
  unmounts = [];
});

const PHOTO = { id: "asset-1", fileName: "a.jpg", takenAt: "2025-07-01T10:00:00Z", size: null };

function session(createOnServer: ImportSessionPorts["createOnServer"]): ImportSession {
  let nextId = 1;
  return new ImportSession({
    store: new MemoryLibraryStore(),
    ...fakeRemovalPorts(),
    stoppedPickText: fakeStoppedPickText,
    claimLocks: null,
    checker: new FakePictureChecker(),
    random: () => 0,
    chosenSongMarks: { add: () => {} },
    network: { isOnline: () => false },
    pixels: () => Promise.resolve([]),
    immichColours: () => Promise.resolve({ veil: "#404040", accent: "#C0C0C0" }),
    decode: (file) =>
      Promise.resolve({
        width: 300,
        height: 200,
        display: new Blob([file.name]),
        thumbnail: new Blob([file.name]),
      }),
    videoClips: noVideoClips,
    exif: () => Promise.resolve({ capturedAt: "2025-07-01T10:00:00Z", gps: null }),
    resolvePlace: () => Promise.resolve(null),
    immichSource: () => {
      throw new Error("no Immich download in this test");
    },
    probeMusic: () => Promise.reject(new Error("no music in this test")),
    convertMusic: () => Promise.reject(new Error("no music in this test")),
    createOnServer,
    newId: () => `id-${nextId++}`,
    now: () => new Date(0),
    onError: () => undefined,
    log: () => undefined,
  });
}

function mountMusicStep(importSession: ImportSession) {
  const failed: (() => void)[] = [];
  const created: string[] = [];
  const existing = Promise.resolve([]);
  let told = () => {};
  const toldFailure = new Promise<void>((resolve) => (told = resolve));
  const route = mountWithTranslator(
    ImportRoute,
    {
      step: "music",
      session: importSession,
      loadExistingSlideshows: () => existing,
      loadThumbnail: () => Promise.resolve(new Blob()),
      loadPicture: () => Promise.resolve(new Blob()),
      onError: (error: unknown) => {
        throw error;
      },
      onToMusic: () => undefined,
      onBack: () => undefined,
      onDiscard: () => undefined,
      onCreated: (slideshow: { id: string }) => created.push(slideshow.id),
      onOpenFile: () => undefined,
      notice: null,
      onDismissNotice: () => undefined,
      onReload: () => undefined,
      immich: { kind: "available", version: "3.3.1", albumCount: 1, missingPermissions: [] },
      onOpenImmich: () => undefined,
      onImmichSettings: () => undefined,
      serverOn: true,
      rememberedHome: "server",
      onHomeChosen: () => undefined,
      onCreateFailed: (retry: () => void) => {
        failed.push(retry);
        told();
      },
      toaster: new Toaster(new FakeScheduler()),
      guardLeave: () => () => undefined,
    },
    { current: createTranslator("en") },
  );
  unmounts.push(route.destroy);
  // The step is shown once the library's slideshows are listed.
  const stepShown = existing.then(() => tick());
  const createButton = () =>
    [...route.target.querySelectorAll("button")].find(
      (button) => button.textContent.trim() === "Create without music",
    );
  return { target: route.target, failed, created, toldFailure, createButton, stepShown };
}

describe("ImportRoute, creating a server slideshow", () => {
  it("saves under the server's overlay, and tells a failure keeping the wizard to try again", async () => {
    let attempts = 0;
    let retried = () => {};
    const secondAttempt = new Promise<void>((resolve) => (retried = resolve));
    const importSession = session(() => {
      attempts += 1;
      if (attempts === 2) retried();
      return Promise.reject(new ServerLibraryUnavailableError("POST /slideshows"));
    });
    importSession.chooseHome("server");
    importSession.addImmichPhotos([PHOTO]);
    // Linking reads colours off the thumbnail (ADR-0033), so it settles later.
    await importSession.intake.settled();
    const { target, failed, created, toldFailure, createButton, stepShown } =
      mountMusicStep(importSession);
    await stepShown;

    createButton()?.click();
    flushSync();
    expect(target.textContent).toContain("Saving on your Glissando server\u00a0…");
    await toldFailure;
    flushSync();

    expect(createButton()).toBeDefined();
    expect(created).toEqual([]);
    expect(importSession.pictures.state.pictures).toHaveLength(1);
    failed[0]?.();
    await secondAttempt;
    expect(attempts).toBe(2);
  });
});
