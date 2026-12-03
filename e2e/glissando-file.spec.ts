// Spec: docs/dev/library/GLISSANDO_FILE_IO.md
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { captionPicture, chooseFiles, createSlideshow, GERMAN_BROWSER } from "./support/app";
import { openApp } from "./support/browser";
import { generatedClip } from "./support/clip";
import { holdPictureStore } from "./support/hold-pictures";
import { textFile, toneFixture } from "./support/media";
import { olderFileWithClip } from "./support/older-glissando-file";
import { exportedFileWithRealMedia } from "./support/real-glissando-file";
import { chooseShareRow } from "./support/share";

test.use(GERMAN_BROWSER);

const TITLE = "Juli 2025";
const OLDER_CLIP_SECONDS = 2;

function status(page: Page, text: string | RegExp) {
  return page.getByRole("status").filter({ hasText: text });
}

function openingOverlay(page: Page) {
  return page.getByRole("alertdialog", { name: /^Diashow wird geöffnet/ });
}

async function backToLibrary(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Zurück" }).click();
  await expect(page.getByRole("heading", { name: "Deine Diashows" })).toBeVisible();
}

test("E2E-015 a slideshow exported from its Share sheet opens again from the library as a copy", async ({
  page,
}, testInfo) => {
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14"], 2);
  await captionPicture(page, "Bild 1, aufgenommen am 12.07.2025", "Abends am Steg");

  await chooseShareRow(page, /^Glissando-Datei/);
  const sheet = page.getByRole("dialog", { name: "Glissando-Datei" });
  await expect(sheet).toContainText(/\.glissando/);
  await expect(sheet).toContainText(/[\d,]+ MB/);
  const releaseExport = await holdPictureStore(page);
  await sheet.getByRole("button", { name: "Datei sichern" }).click();
  await expect(status(page, `Speichere „${TITLE}“`)).toBeVisible();
  const download = page.waitForEvent("download");
  await releaseExport();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`${TITLE}.glissando`);
  await expect(status(page, `„${TITLE}.glissando“ heruntergeladen`)).toBeVisible();
  const saved = testInfo.outputPath(file.suggestedFilename());
  await file.saveAs(saved);
  await expect(sheet).toContainText("In Downloads gesichert.");
  await sheet.getByRole("button", { name: "Fertig" }).click();

  await backToLibrary(page);
  const releaseOpening = await holdPictureStore(page);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Datei öffnen" }).click();
  await (await chooser).setFiles(saved);
  await expect(openingOverlay(page)).toHaveAttribute("aria-busy", "true");
  await releaseOpening();

  await expect(page.getByRole("heading", { name: `${TITLE} (2)` })).toBeVisible();
  await expect(
    status(page, `Geöffnet als „${TITLE} (2)“, „${TITLE}“ bleibt unverändert.`),
  ).toBeVisible();
  await expect(openingOverlay(page)).toHaveCount(0);
});

test("E2E-016 a file that is no .glissando file is refused in the library and stores nothing", async ({
  page,
}) => {
  await openApp(page);
  await createSlideshow(page, ["2025-07-12"], 2);
  await backToLibrary(page);

  await chooseFiles(page, page.getByRole("button", { name: "Datei öffnen" }), [
    textFile("urlaub.zip"),
  ]);

  const notice = page.getByRole("alert");
  await expect(notice).toContainText("„urlaub.zip“ ist keine Glissando-Diashow.");
  await expect(notice.getByRole("button", { name: "Andere Datei wählen" })).toBeVisible();
  await expect(notice.getByRole("button", { name: "Neue Diashow" })).toBeVisible();
  await expect(page.getByRole("button", { name: new RegExp(`^${TITLE}`) })).toHaveCount(1);
});

test("E2E-017 the start screen opens a .glissando file from another device", async ({ page }) => {
  const glissando = await exportedFileWithRealMedia();
  await openApp(page);
  await chooseFiles(page, page.getByRole("button", { name: "Datei öffnen" }), [glissando]);

  await expect(page.getByRole("heading", { name: "Herbst in Wien" })).toBeVisible();
  await expect(status(page, "„Herbst in Wien“ geöffnet")).toBeVisible();
});

// A CBR MP3 without a Xing header: WebKit's audio element reports no length for it.
const MP3_WITHOUT_LENGTH_HEADER = "cbr-no-xing.mp3";

test("E2E-133 a file whose song's length the audio element cannot read opens again", async ({
  page,
}) => {
  const song = new Blob([toneFixture(MP3_WITHOUT_LENGTH_HEADER)], { type: "audio/mpeg" });
  const glissando = await exportedFileWithRealMedia(song);
  await openApp(page);
  await chooseFiles(page, page.getByRole("button", { name: "Datei öffnen" }), [glissando]);

  await expect(page.getByRole("heading", { name: "Herbst in Wien" })).toBeVisible();
  await expect(status(page, "„Herbst in Wien“ geöffnet")).toBeVisible();
});

test("E2E-143 a file an older version wrote, with a clip slide, opens and keeps its clip", async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Only Chromium's test build encodes the H.264 clip the file holds",
  );
  await openApp(page);
  const clip = await generatedClip(page, "clip.mp4", "#4db6ac", OLDER_CLIP_SECONDS);
  const older = await olderFileWithClip(clip, OLDER_CLIP_SECONDS * 1000, "Format 14.glissando");
  await chooseFiles(page, page.getByRole("button", { name: "Datei öffnen" }), [older]);

  await expect(page.getByRole("heading", { name: "Format version 14" })).toBeVisible();
  await expect(status(page, "„Format version 14“ geöffnet")).toBeVisible();
  const tile = page.getByRole("button", { name: /^Bild 1, aufgenommen am .*, Clip von 0:02, /u });
  await expect(tile).toBeVisible();
  await expect(page.getByRole("button", { name: /^Bild 2, aufgenommen am / })).toBeVisible();
});

const LIMIT_MIB = 64;
const BYTES_PER_MIB = 1024 * 1024;

test("E2E-159 a file with a clip over the device's memory limit is refused and stores nothing", async ({
  page,
}) => {
  // A device with 0.5 GiB of memory takes 64 MiB per medium.
  await page.addInitScript(() =>
    Object.defineProperty(window.navigator, "deviceMemory", { value: 0.5 }),
  );
  await openApp(page);
  await createSlideshow(page, ["2025-07-12"], 2);
  await backToLibrary(page);
  const clip = { name: "clip.mp4", mimeType: "video/mp4", buffer: new Uint8Array(16) };
  const heavy = await olderFileWithClip(
    clip,
    1000,
    "Schwer.glissando",
    (LIMIT_MIB + 1) * BYTES_PER_MIB,
  );

  await chooseFiles(page, page.getByRole("button", { name: "Datei öffnen" }), [heavy]);

  const notice = page.getByRole("alert");
  await expect(notice).toContainText("„Schwer.glissando“ ist zu groß für dieses Gerät.");
  await expect(notice).toContainText(
    "Datei mit 68 MB, aber dieses Gerät nimmt pro Bild, Song oder Video höchstens 67 MB auf",
  );
  await expect(page.getByRole("button", { name: new RegExp(`^${TITLE}`) })).toHaveCount(1);
});

test("E2E-024 a .glissando file double-clicked on the desktop opens in the installed app", async ({
  page,
}) => {
  const bytes = [...(await exportedFileWithRealMedia()).buffer];
  // The operating system's hand-over: Chromium's Launch Queue with the double-clicked file.
  await page.addInitScript(
    ({ name, bytes }) => {
      const launched = { getFile: () => Promise.resolve(new File([new Uint8Array(bytes)], name)) };
      Object.defineProperty(window, "launchQueue", {
        value: {
          setConsumer: (consumer: (params: object) => void) => consumer({ files: [launched] }),
        },
      });
    },
    { name: "Herbst in Wien.glissando", bytes },
  );
  await openApp(page);

  await expect(page.getByRole("heading", { name: "Herbst in Wien" })).toBeVisible();
  await expect(status(page, "„Herbst in Wien“ geöffnet")).toBeVisible();
});

test("E2E-164 Einstellungen → Sicherung saves every slideshow on the device as one ZIP", async ({
  page,
}) => {
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14"], 2);
  await backToLibrary(page);

  await page.getByRole("button", { name: "Einstellungen" }).click();
  const settings = page.getByRole("dialog", { name: "Einstellungen" });
  await expect(settings.getByText("Sicherung", { exact: true })).toBeVisible();
  const download = page.waitForEvent("download");
  await settings.getByRole("button", { name: /^Alle Diashows speichern/ }).click();

  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^Glissando slideshows \d{4}-\d{2}-\d{2}\.zip$/);
  await expect(status(page, /heruntergeladen/)).toBeVisible();

  const zip = readFileSync(await file.path(), "utf8");
  expect(zip.startsWith("PK")).toBe(true);
  expect(zip).toContain(".glissando");
});
