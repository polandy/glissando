import type { SlideshowMood } from "../../../library/slideshow-mood";
import { NO_SONG_BEATS, type SongBeats } from "../../../compose/playlist";
import type { SlideshowTransition } from "../../../library/own-timing";
import type { PictureLength } from "../../../library/picture-length";
import type { SlideshowMotion } from "../../../library/slideshow-motion";
import { GREY_PICTURE_COLOURS } from "../../../library/picture-colours";
import { MemoryLibraryStore } from "../../../library/testing/memory-store";
import type { StoredPicture, StoredSlideshow } from "../../../library/stored-slideshow";
import { createTranslator } from "../../i18n/translator";
import { mountWithTranslator } from "../../testing/mount-with-translator";
import { reactiveProps } from "../../testing/reactive-props.svelte";
import type { SlideshowDetails } from "../view-models";
import type { MoodPreviewPorts } from "./mood-preview-ports";
import { moodPreviewPortsFixture } from "./mood-preview-ports-fixture";
import MoodSheet from "./MoodSheet.svelte";

/** Shared mounting and DOM queries for `MoodSheet.browser.test.ts` and its energy-pacing sibling. */

// A generated 1×1 pixel: no real picture is used in this test (CLAUDE.md).
const PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

export function details(overrides: Partial<SlideshowDetails> = {}): SlideshowDetails {
  return {
    title: "Sommer am See",
    coverUrl: PIXEL,
    durationSeconds: 60,
    songCount: 0,
    musicTitle: null,
    musicSeconds: null,
    ownOrder: false,
    automaticChaptersOff: false,
    chapters: [],
    ownMotionCount: 0,
    ownDurationCount: 0,
    ownTransitionCount: 0,
    transition: "crossfade",
    motion: null,
    energyPacing: false,
    look: "none",
    portraitPictures: "automatic",
    pairCount: 0,
    capturedFrom: "2025-07-01T10:00:00Z",
    capturedTo: "2025-07-03T10:00:00Z",
    pictures: [],
    ...overrides,
  };
}

export const previewPorts = moodPreviewPortsFixture;

/** Ports of a slideshow with six generated pictures, so the live preview mounts. */
export async function playingPorts(
  stored: Partial<StoredSlideshow> = {},
  store: MemoryLibraryStore = new MemoryLibraryStore(),
): Promise<MoodPreviewPorts> {
  const pictures: StoredPicture[] = ["a", "b", "c", "d", "e", "f"].map((id, index) => ({
    id,
    capturedAt: `2025-07-0${index + 1}T10:00:00Z`,
    width: 100,
    height: 100,
    fileName: `${id}.jpg`,
    colours: GREY_PICTURE_COLOURS,
  }));
  for (const { id } of pictures) {
    await store.putPicture(id, { display: new Blob([]), thumbnail: new Blob([]) });
  }
  return previewPorts({ pictures, ...stored }, store);
}

export const dialogEl = (): HTMLDialogElement | null => document.querySelector("dialog");
export const text = (within: Element | null): string =>
  within?.textContent?.replace(/\s+/g, " ").trim() ?? "";

/** What the sheet says the viewer sees. */
export const sentence = (): string => text(dialogEl()?.querySelector('[role="status"]') ?? null);

export function tile(choice: string): HTMLButtonElement {
  const found = dialogEl()?.querySelector<HTMLButtonElement>(
    `[role="radio"][data-choice="${choice}"]`,
  );
  if (found === null || found === undefined) {
    throw new Error(`no tile for ${choice}`);
  }
  return found;
}

export const energySwitch = (): HTMLInputElement | null =>
  dialogEl()?.querySelector<HTMLInputElement>('[role="switch"]') ?? null;

const ignoreTransition: (transition: SlideshowTransition) => void = () => {};
const ignoreMotion: (motion: SlideshowMotion | undefined) => void = () => {};
const ignorePictureLength: (length: PictureLength | undefined) => void = () => {};

let destroy: (() => void) | null = null;

/** Unmounts the sheet the last `setUp` mounted; call from each test file's own `afterEach`. */
export function cleanupMoodSheet(): void {
  destroy?.();
  destroy = null;
}

export function setUp(
  slideshow: SlideshowDetails,
  ports: MoodPreviewPorts = previewPorts(),
  moodBeats: SongBeats = NO_SONG_BEATS,
) {
  const moods: (SlideshowMood | undefined)[] = [];
  const moodResets: null[] = [];
  const energyPacings: boolean[] = [];
  const closes: null[] = [];
  const secondsSet: number[] = [];
  const props = reactiveProps({
    slideshow,
    previewPorts: ports,
    moodBeats,
    onMood: (mood: SlideshowMood | undefined): void => {
      moods.push(mood);
    },
    onResetMood: () => moodResets.push(null),
    onEnergyPacing: (on: boolean) => energyPacings.push(on),
    onTransition: ignoreTransition,
    onMotion: ignoreMotion,
    onResetStyle: () => {},
    onSeconds: (seconds: number): void => {
      secondsSet.push(seconds);
    },
    onPictureLength: ignorePictureLength,
    onRepeatMusic: () => {},
    onClose: () => closes.push(null),
  });
  const mounted = mountWithTranslator(MoodSheet, props, { current: createTranslator("de") });
  destroy = mounted.destroy;
  return { target: mounted.target, props, moods, moodResets, energyPacings, closes, secondsSet };
}
