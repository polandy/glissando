import "../../../styles/tokens.css";
import "../../../styles/base.css";
import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { SLIDESHOW_TRANSITIONS, type SlideshowTransition } from "../../../library/own-timing";
import { slideshowTransition } from "../../../compose/picture-transition";
import type { SlideshowMood } from "../../../library/slideshow-mood";
import type { SlideshowMotion } from "../../../library/slideshow-motion";
import type { StoredSlideshow } from "../../../library/stored-slideshow";
import Toast from "../../components/Toast.svelte";
import { setUp as setUpEditor } from "../../editing/editor-test-harness";
import { createTranslator } from "../../i18n/translator";
import { mountWithTranslator } from "../../testing/mount-with-translator";
import { whenRendered } from "../../testing/when-rendered";
import {
  cleanupMoodSheet,
  details,
  dialogEl,
  playingPorts,
  previewPorts,
  setUp,
  tile,
} from "./mood-sheet-browser-harness";

const { t } = createTranslator("de");

let removeToast = () => {};
afterEach(() => {
  cleanupMoodSheet();
  removeToast();
  removeToast = () => {};
  document.documentElement.removeAttribute("data-theme");
});

const foldHead = () =>
  page.getByRole("button", { name: /^Übergänge und Bewegung/ }).element() as HTMLButtonElement;

function click(element: Element): void {
  (element as HTMLElement).click();
  flushSync();
}

const group = (name: "Übergänge" | "Bewegung") => page.getByRole("radiogroup", { name });
const chip = (name: "Übergänge" | "Bewegung", label: string) =>
  group(name).getByRole("radio", { name: label, exact: true }).element() as HTMLButtonElement;
const checkedOf = (name: "Übergänge" | "Bewegung") =>
  group(name).getByRole("radio", { checked: true }).element().textContent?.trim();
const reset = () =>
  page.getByRole("button", { name: "Zurück auf Automatisch" }).element() as HTMLButtonElement;

function shownDetails(stored: StoredSlideshow) {
  return details({
    ...(stored.mood === undefined ? {} : { mood: stored.mood }),
    transition: slideshowTransition(stored),
    motion: stored.motion ?? null,
  });
}

/** The sheet over a real editor, its fold open. */
async function edited(mood: SlideshowMood | undefined) {
  const context = await setUpEditor();
  context.editor.mood.set(mood);
  const sheet = setUp(shownDetails(context.editor.slideshow));
  const show = () => {
    const stored = context.editor.slideshow;
    sheet.props.slideshow = shownDetails(stored);
    sheet.props.previewPorts = previewPorts(stored);
    flushSync();
  };
  const then =
    <Args extends unknown[]>(edit: (...args: Args) => void) =>
    (...args: Args) => {
      edit(...args);
      show();
    };
  sheet.props.onTransition = then((choice: SlideshowTransition) =>
    context.editor.mood.setTransition(choice),
  );
  sheet.props.onMotion = then((motion: SlideshowMotion | undefined) =>
    context.editor.mood.setMotion(motion),
  );
  sheet.props.onResetStyle = then(() => context.editor.mood.resetStyle());
  show();
  click(foldHead());
  await opened();
  const undo = () => {
    context.toaster.act();
    show();
  };
  return { ...context, sheet, undo, stored: () => context.editor.slideshow };
}

describe("MoodSheet, transitions and motion", () => {
  it("starts with the fold closed, naming the values in force", () => {
    setUp(details({ mood: "lively" }), previewPorts({ mood: "lively" }));

    expect(foldHead().getAttribute("aria-expanded")).toBe("false");
    expect(foldHead().textContent).toContain("Abwechselnd · Kräftig");
    expect(page.getByRole("radiogroup", { name: "Bewegung" }).elements()).toEqual([]);
  });

  it.each([
    ["calm", "Überblenden", "Sanft"],
    ["lively", "Abwechselnd", "Kräftig"],
    [undefined, "Überblenden", "Automatisch"],
  ] as const)(
    "offers the eight transitions and four motions under every mood, with the mood's own checked (%s)",
    async (mood, transition, motion) => {
      await edited(mood);

      const labels = (name: "Übergänge" | "Bewegung") =>
        group(name)
          .getByRole("radio")
          .elements()
          .map((radio) => radio.textContent?.trim());
      expect(labels("Übergänge")).toEqual(SLIDESHOW_TRANSITIONS.map((id) => t(`effect.${id}`)));
      expect(labels("Bewegung")).toEqual(["Automatisch", "Sanft", "Kräftig", "Keine"]);
      expect(checkedOf("Übergänge")).toBe(transition);
      expect(checkedOf("Bewegung")).toBe(motion);
    },
  );

  it("a transition chosen under Ruhig switches the mood off, keeps length and motion, and Undo brings Ruhig back", async () => {
    const { stored, toaster, undo } = await edited("calm");

    click(chip("Übergänge", "Schieben"));

    expect(stored()).not.toHaveProperty("mood");
    expect(stored()).toMatchObject({
      transition: "push-left",
      motion: "gentle",
      pictureLength: "seconds",
      secondsPerPicture: 7,
    });
    expect(tile("custom").getAttribute("aria-checked")).toBe("true");
    expect(toaster.current?.text).toBe(
      "Keine Stimmung ist an. Alles andere bleibt wie bei „Ruhig“.",
    );

    undo();

    expect(stored().mood).toBe("calm");
    expect(stored()).not.toHaveProperty("transition");
    expect(tile("calm").getAttribute("aria-checked")).toBe("true");
  });

  it("stores a chosen motion at once, and Automatisch clears it", async () => {
    const { stored } = await edited(undefined);

    click(chip("Bewegung", "Keine"));
    expect(stored().motion).toBe("none");
    expect(checkedOf("Bewegung")).toBe("Keine");
    expect(foldHead().textContent).toContain("Überblenden · Keine");

    click(chip("Bewegung", "Automatisch"));
    expect(stored()).not.toHaveProperty("motion");
  });

  it("moves the choice with the arrow keys", async () => {
    const { stored } = await edited(undefined);
    chip("Übergänge", "Überblenden").focus();

    await userEvent.keyboard("{ArrowRight}");

    expect(stored().transition).toBe(SLIDESHOW_TRANSITIONS[1]);
    expect(document.activeElement).toBe(
      chip("Übergänge", t(`effect.${SLIDESHOW_TRANSITIONS[1]!}`)),
    );
  });

  it("Zurück auf Automatisch resets both, keeps the picture length and offers Undo", async () => {
    const { stored, toaster, undo, editor } = await edited(undefined);
    click(chip("Übergänge", "Schieben"));
    click(chip("Bewegung", "Kräftig"));
    editor.setSecondsPerPicture(9);

    click(reset());

    expect(stored()).not.toHaveProperty("transition");
    expect(stored()).not.toHaveProperty("motion");
    expect(stored().secondsPerPicture).toBe(9);
    expect(reset().getAttribute("aria-disabled")).toBe("true");
    expect(reset().title).toBe("Übergänge und Bewegung stehen schon auf Automatisch");
    expect(toaster.current?.text).toBe("Deine Einstellungen stehen wieder auf Automatisch");

    undo();
    expect(stored()).toMatchObject({ transition: "push-left", motion: "strong" });
  });

  it("the reset looks off under a mood and says so", async () => {
    await edited("lively");

    expect(reset().getAttribute("aria-disabled")).toBe("true");
    expect(reset().title).toBe("Die Stimmung bestimmt Übergänge und Bewegung");
  });

  it("says under the chips which pictures keep a transition of their own", () => {
    const picture = (id: string, ownTransition: SlideshowTransition | null) => ({
      id,
      thumbnailUrl: "data:,",
      capturedAt: "2025-07-01T10:00:00Z",
      ownMotion: false,
      ownDurationMs: null,
      ownTransition,
      pairedWithNumber: null,
      rejoinsWithNumber: null,
      blurredFill: false,
      alone: false,
      colours: { dominant: "#000000", light: "#ffffff" },
    });
    setUp(details({ pictures: [picture("a", "cut"), picture("b", null)] as never }));
    click(foldHead());

    expect(dialogEl()?.textContent).toContain(t("transitions.ownKept", { count: 1, numbers: "1" }));
  });

  it("choosing another tile moves nothing below the tiles", async () => {
    const { sheet, stored } = await edited(undefined);
    const positions = () =>
      [
        page.getByRole("switch").element(),
        foldHead(),
        page.getByRole("button", { name: "Fertig" }).element(),
      ].map((element) => element.getBoundingClientRect().top);
    await opened();
    const before = positions();

    for (const mood of ["calm", "lively", undefined] as const) {
      const shown = { ...stored(), ...(mood === undefined ? {} : { mood }) };
      sheet.props.slideshow = shownDetails(shown);
      sheet.props.previewPorts = previewPorts(shown);
      flushSync();

      expect(positions()).toEqual(before);
    }
  });

  it("scrolls the opened fold into view", async () => {
    await page.viewport(412, 640);
    setUp(details(), await playingPorts());

    click(foldHead());
    await opened();

    const view = dialogEl()?.getBoundingClientRect();
    expect(reset().getBoundingClientRect().bottom).toBeLessThanOrEqual(view?.bottom ?? 0);
  });

  it.each([320, 412])(
    "lays the toast over the preview at %i px, over no control",
    async (width) => {
      await page.viewport(width, 915);
      const toast = mountWithTranslator(
        Toast,
        {
          toast: {
            text: t("mood.leftKeepsRest", { mood: t("mood.lively") }),
            tone: "info" as const,
            action: { label: "Rückgängig", run: () => {} },
          },
          onAction: () => {},
          onDismiss: () => {},
        },
        { current: createTranslator("de") },
      );
      removeToast = toast.destroy;
      const { target } = setUp(details(), await playingPorts());
      const stage = await whenRendered(target, '[data-testid="mood-preview-stage"]');

      const shown = page.getByRole("status").filter({ hasText: "Keine Stimmung ist an" }).element();
      expect(dialogEl()?.contains(shown)).toBe(true);
      // The toast rises into place.
      await Promise.all(shown.getAnimations().map((animation) => animation.finished));
      const over = shown.getBoundingClientRect();
      const preview = stage.getBoundingClientRect();
      const sound = page.getByRole("button", { name: "Ton" }).element().getBoundingClientRect();
      expect(over.top).toBeGreaterThanOrEqual(sound.bottom);
      expect(over.bottom).toBeLessThanOrEqual(preview.bottom + 1);

      cleanupMoodSheet();
      expect(shown.isConnected).toBe(true);
    },
  );
});

/** Resolves once the fold's opening transition has run. */
async function opened(): Promise<void> {
  const animations = document
    .getAnimations()
    .filter((animation) => "transitionProperty" in animation);
  await Promise.all(animations.map((animation) => animation.finished));
  // The sheet scrolls in a continuation of the same promises, all done by the next frame.
  await new Promise(requestAnimationFrame);
}
