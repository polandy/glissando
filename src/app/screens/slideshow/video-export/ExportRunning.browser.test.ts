import "../../../../styles/tokens.css";
import "../../../../styles/base.css";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { mountWithTranslator } from "../../../testing/mount-with-translator";
import ExportRunning from "./ExportRunning.svelte";

const PAUSED = "Das Erstellen hat pausiert, während Glissando im Hintergrund war.";

let destroy = () => {};
let acknowledged = 0;
afterEach(() => {
  destroy();
  acknowledged = 0;
  document.documentElement.removeAttribute("data-theme");
});

function mountRunning(pausedInBackground: boolean): void {
  destroy = mountWithTranslator(ExportRunning, {
    view: {
      kind: "running",
      preset: "1080p",
      framesDone: 4_067,
      framesTotal: 10_200,
      remainingMs: 204_000,
      pausedInBackground,
    },
    durationSeconds: 340,
    onCancel: () => {},
    onAcknowledgePause: () => {
      acknowledged += 1;
    },
  }).destroy;
}

describe("the video sheet while the video is made", () => {
  it("tells to keep Glissando in front", async () => {
    mountRunning(false);

    await expect
      .element(page.getByText("Lass Glissando im Vordergrund. Der Bildschirm bleibt an."))
      .toBeVisible();
    await expect.element(page.getByRole("button", { name: "OK" })).not.toBeInTheDocument();
  });

  it("shows the pause notice with OK when the run paused in the background", async () => {
    mountRunning(true);

    const notice = page.getByRole("status").filter({ hasText: PAUSED });
    await expect.element(notice).toBeVisible();
    await expect
      .element(page.getByText(/Nichts ist verloren\. Jetzt geht es weiter\./))
      .toBeVisible();
    await page.getByRole("button", { name: "OK" }).click();

    expect(acknowledged).toBe(1);
    await expect.element(page.getByRole("button", { name: "Abbrechen" })).toHaveFocus();
  });

  it.each([
    { width: 320, height: 640, theme: "light" },
    { width: 320, height: 640, theme: "dark" },
    { width: 412, height: 915, theme: "light" },
    { width: 412, height: 915, theme: "dark" },
  ])("never scrolls sideways at $width px in $theme", async ({ width, height, theme }) => {
    await page.viewport(width, height);
    document.documentElement.dataset["theme"] = theme;
    mountRunning(true);

    await expect.element(page.getByRole("button", { name: "OK" })).toBeVisible();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );
  });
});
