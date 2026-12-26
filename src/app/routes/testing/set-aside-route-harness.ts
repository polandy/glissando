import { flushSync } from "svelte";
import { FocusPass } from "../../../library/focus-pass";
import { FakeFocusDetector } from "../../../library/testing/fake-focus-detector";
import type { MemoryLibraryStore } from "../../../library/testing/memory-store";
import { SetAsideHandover } from "../../import/set-aside-handover";
import type { SkippedFilesHandover } from "../../import/skipped-files-handover";
import { buttonNamed } from "../../testing/by-role";
import { storedPicture } from "../../testing/picture-fixtures";
import { whenRendered } from "../../testing/when-rendered";
import { mountRoute, storeWithShow } from "../slideshow-route-harness";

export const NOW = new Date("2026-10-08T12:00:00Z");
const takenOn = (id: string, day: number) =>
  storedPicture(id, { capturedAt: `2025-07-0${day}T10:00:00Z` });
export const TAKE_IN_S1 = "Bild vom 02.07.2025 um 10:00:00 übernehmen";
export const TAKE_IN_S2 = "Bild vom 04.07.2025 um 10:00:00 übernehmen";

/** The slideshow of 1 and 3 July, with s1 (2 July, similar) and s2 (4 July, blurry) set aside. */
export async function mountWithSetAside(
  prepare: (store: MemoryLibraryStore) => Promise<void> = () => Promise.resolve(),
  skippedFiles?: SkippedFilesHandover,
) {
  const store = await storeWithShow();
  const show = await store.getSlideshow("show");
  await store.saveSlideshow({ ...show, pictures: [takenOn("a", 1), takenOn("b", 3)] });
  for (const id of ["s1", "s2"]) {
    await store.putPicture(id, { display: new Blob([]), thumbnail: new Blob([]) });
  }
  const errors: unknown[] = [];
  const setAside = new SetAsideHandover({
    store,
    newId: () => "set-aside-claim",
    now: () => NOW,
    reportError: (error) => errors.push(error),
  });
  await setAside.keep("show", [
    { kind: "similar", keptId: "a", pictures: [takenOn("s1", 2)] },
    { kind: "blurry", pictures: [takenOn("s2", 4)] },
  ]);
  await prepare(store);
  const focusPass = new FocusPass({
    store,
    detector: new FakeFocusDetector(() => ({ kind: "none" })),
    log: () => {},
    reportError: () => {},
  });
  const lookedAgain: string[] = [];
  const lookAgain = focusPass.lookAgain.bind(focusPass);
  focusPass.lookAgain = (pictureIds) => {
    lookedAgain.push(...pictureIds);
    lookAgain(pictureIds);
  };
  const mounted = mountRoute(store, focusPass, null, setAside, skippedFiles);
  await whenRendered(mounted.target, ".strip .pick");
  return { ...mounted, store, setAside, lookedAgain };
}

export function press(target: HTMLElement, name: string): void {
  buttonNamed(target, name).click();
  flushSync();
}

/** Resolves once the strip holds a picture in place `position`. */
export const whenStripHolds = (target: HTMLElement, position: number) =>
  whenRendered(target, `.strip img[alt^="Bild ${position},"]`);

/** Each strip picture's number and date. */
export const stripLabels = (target: HTMLElement) =>
  [...target.querySelectorAll<HTMLImageElement>(".strip .pick img")].map(({ alt }) =>
    alt.replace(/^Bild (\d+), aufgenommen am ([\d.]+).*$/, "$1 $2"),
  );

export const storedIds = async (store: MemoryLibraryStore) =>
  (await store.getSlideshow("show")).pictures.map(({ id }) => id);
