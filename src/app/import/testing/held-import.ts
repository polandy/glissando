import { FakePictureChecker } from "../../../culling/testing/fake-picture-checker";
import type { StoredSlideshow } from "../../../library/stored-slideshow";
import { MemoryLibraryStore } from "../../../library/testing/memory-store";
import type { ImportSession } from "../import-session";
import type { ClaimLocks } from "../claim-locks";
import { RunningImports } from "../running-imports";
import { SetAsideHandover } from "../set-aside-handover";
import { SkippedFilesHandover } from "../skipped-files-handover";
import { FakeClaimLocks } from "./fake-claim-locks";
import { CREATED_AT, pictureFile, sessionWith } from "./import-session-fixtures";

/** Resolves once `count` pictures are stored. */
export const storedPictures = (session: ImportSession, count: number): Promise<void> =>
  new Promise((resolve) => {
    session.pictures.subscribe(({ pictures }) => {
      if (pictures.length >= count) resolve();
    });
  });

/** An import whose files named `held` wait to be decoded until released. */
export function heldImport(
  held: readonly string[],
  checker = new FakePictureChecker(),
  claimLocks: ClaimLocks | null = null,
) {
  const store = new MemoryLibraryStore();
  const gates = new Map(held.map((name) => [name, Promise.withResolvers<undefined>()]));
  const { session, logged } = sessionWith(store, {
    checker,
    claimLocks,
    decode: async (file) => {
      await gates.get(file.name)?.promise;
      const blob = (kind: string) => new Blob([`${kind} ${file.name}`]);
      return { width: 300, height: 200, display: blob("display"), thumbnail: blob("thumbnail") };
    },
  });
  const errors: unknown[] = [];
  const toasts: string[] = [];
  const log: string[] = [];
  const reportError = (error: unknown) => errors.push(error);
  const setAside = new SetAsideHandover({
    store,
    newId: () => "set-aside-claim",
    now: () => CREATED_AT,
    reportError,
  });
  const skippedFiles = new SkippedFilesHandover();
  const running = new RunningImports({
    store,
    setAside,
    skippedFiles,
    automaticTitle: (slideshow) => Promise.resolve(`${slideshow.pictures.length} automatic`),
    toaster: { show: ({ text }) => toasts.push(text) },
    readyText: (count) => `ready ${count}`,
    focusPass: { start: () => log.push("focus") },
    deleteAbandonedMedia: () => log.push("clean up"),
    reportError,
  });
  const release = (name: string) => gates.get(name)?.resolve(undefined);
  return {
    store,
    session,
    running,
    setAside,
    skippedFiles,
    errors,
    logged,
    toasts,
    log,
    release,
  };
}

export const fileNames = (slideshow: StoredSlideshow) =>
  slideshow.pictures.map(({ fileName }) => fileName);

export const idOf = (slideshow: StoredSlideshow, name: string) =>
  slideshow.pictures.find(({ fileName }) => fileName === name)?.id ?? "";

/** The id of the picture called `name`, once it joins the slideshow. */
export const arrival = (running: RunningImports, created: StoredSlideshow, name: string) =>
  new Promise<string>((resolve) => {
    running.follow(created.id, (edit) => {
      const id = idOf(edit(created), name);
      if (id !== "") resolve(id);
    });
  });

/** A slideshow created from the first of three pictures, the last two still held. */
export async function createdFromTheFirst(locks: FakeClaimLocks | null = new FakeClaimLocks()) {
  const setup = heldImport(["early.jpg", "late.jpg"], new FakePictureChecker(), locks);
  setup.session.addPictures([
    pictureFile("middle.jpg", "2025-07-02T10:00:00Z"),
    pictureFile("early.jpg", "2025-07-01T10:00:00Z"),
    pictureFile("late.jpg", "2025-07-03T10:00:00Z"),
  ]);
  await storedPictures(setup.session, 1);
  const created = await setup.session.create("en");
  const ended = setup.running.start(created, setup.session.intake);
  const read = () => setup.store.getSlideshow(created.id);
  return { ...setup, created, ended, read, locks: locks ?? new FakeClaimLocks() };
}

export type Created = Awaited<ReturnType<typeof createdFromTheFirst>>;

export async function finish({
  release,
  ended,
}: Pick<Created, "release" | "ended">): Promise<void> {
  release("early.jpg");
  release("late.jpg");
  await ended;
}
