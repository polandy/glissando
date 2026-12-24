// Spec: docs/dev/share_link/END_TO_END.md
import { expect, type Page, test } from "@playwright/test";
import { GERMAN_BROWSER } from "./support/app";
import { openApp } from "./support/browser";
import { fakeGlissandoServer } from "./support/fake-glissando-server";
import { pictureTakenOn } from "./support/media";
import { chooseShareRow, openShare } from "./support/share";
import { expectNoSidewaysOverflow } from "./support/overflow";
import { createServerSlideshow } from "./support/server-slideshow";

/** The player's moving pictures reach past the stage, which is the viewport and crops them. */
const PLAYER_PICTURES = ".stage *";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

test.use(GERMAN_BROWSER);

const PHONE_SIZES = [
  { width: 320, height: 640 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
] as const;
const TABLET_SIZE = { width: 1194, height: 834 };

/** The start card is fixed, so its overflow never widens the document: the card is measured. */
function startCardOverflow(page: Page): Promise<boolean> {
  return page.getByText("Spielt mit Ton", { exact: true }).evaluate((line) => {
    let card: Element | null = line;
    while (card !== null && getComputedStyle(card).position !== "fixed") card = card.parentElement;
    if (card === null) throw new Error("the line stands on no fixed card");
    const pastViewport = [...card.querySelectorAll("*")].some((element) => {
      const { left, right } = element.getBoundingClientRect();
      return left < 0 || right > document.documentElement.clientWidth;
    });
    return pastViewport || card.scrollWidth > card.clientWidth;
  });
}

test("E2E-043 a server slideshow shared from its info panel plays from its link in another page, and the link shows as gone once turned off, and sharing again makes a new link", async ({
  page,
}) => {
  let jpeg: Uint8Array | null = null;
  const server = await fakeGlissandoServer(page, () => {
    if (jpeg === null) throw new Error("a photo was asked for before the case made one");
    return jpeg;
  });
  await openApp(page);
  jpeg = (await pictureTakenOn(page, "photo.jpg", "2019-07-02", "#4db6ac")).buffer;
  await createServerSlideshow(page);

  await chooseShareRow(page, "link");
  const sheet = page.getByRole("dialog", { name: "Link schicken" });
  const link = sheet.getByRole("status", { name: "Link" });
  await expect(link).toHaveText(/\/s\/[\w-]{22}$/);
  const url = (await link.textContent()) ?? "";
  await sheet.getByRole("button", { name: "Fertig" }).click();
  await expect((await openShare(page)).getByRole("button", { name: /^Link ist an/ })).toBeVisible();
  await page.getByRole("button", { name: "Schließen" }).click();

  const recipient = await page.context().newPage();
  server.attachPage(recipient);
  await recipient.goto(url);
  await expect(recipient.locator("html")).toHaveAttribute("data-state", "start");
  await recipient.getByRole("button", { name: "Abspielen" }).click();
  await expect(recipient.locator("html")).toHaveAttribute("data-state", "playing");

  await expect((await openShare(page)).getByRole("button", { name: /^Link ist an/ })).toBeVisible();
  await page.getByRole("button", { name: "Schließen" }).click();
  await chooseShareRow(page, "link");
  await sheet.getByRole("button", { name: "Link ausschalten" }).click();
  await page
    .getByRole("dialog", { name: "Link ausschalten?" })
    .getByRole("button", { name: "Link ausschalten" })
    .click();
  await expect(page.getByRole("status").filter({ hasText: "Link ausgeschaltet" })).toBeVisible();
  await expect(
    page.getByRole("dialog", { name: "Teilen", exact: true }).getByRole("button", {
      name: /^Link schicken/,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Schließen" }).click();

  await recipient.reload();
  await expect(recipient.locator("html")).toHaveAttribute("data-state", "gone");
  await expect(recipient.getByText("Dieser Link funktioniert nicht mehr")).toBeVisible();
  await expect(recipient.getByRole("button", { name: "Abspielen" })).toHaveCount(0);

  await chooseShareRow(page, "link");
  await expect(link).toHaveText(/\/s\/[\w-]{22}$/);
  await expect(link).not.toHaveText(url);
  await recipient.reload();
  await expect(recipient.locator("html")).toHaveAttribute("data-state", "gone");
});

test("E2E-160 a link given an end date plays until then, and the recipient sees the expired card after it", async ({
  page,
}) => {
  let jpeg: Uint8Array | null = null;
  const server = await fakeGlissandoServer(page, () => {
    if (jpeg === null) throw new Error("a photo was asked for before the case made one");
    return jpeg;
  });
  await openApp(page);
  jpeg = (await pictureTakenOn(page, "photo.jpg", "2019-07-02", "#4db6ac")).buffer;
  await createServerSlideshow(page);

  await chooseShareRow(page, "link");
  const sheet = page.getByRole("dialog", { name: "Link schicken" });
  const link = sheet.getByRole("status", { name: "Link" });
  await expect(link).toHaveText(/\/s\/[\w-]{22}$/);
  await sheet.getByRole("button", { name: "Ändern" }).click();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const size of [...PHONE_SIZES, TABLET_SIZE]) {
      await page.setViewportSize(size);
      await expect(sheet.getByRole("radio", { name: "30 Tage lang" })).toBeVisible();
      await expectNoSidewaysOverflow(page, `${size.width} ${colorScheme}`);
    }
  }
  await sheet.getByRole("radio", { name: "7 Tage lang" }).click();
  // The date of the fake share clock: whether it has passed depends on the machine's clock.
  await expect(sheet.getByText(/18\.10\.2026/)).toBeVisible();
  const url = (await link.textContent()) ?? "";

  const recipient = await page.context().newPage();
  server.attachPage(recipient);
  await recipient.goto(url);
  await expect(recipient.locator("html")).toHaveAttribute("data-state", "start");

  server.advanceShareTime(SEVEN_DAYS_MS);
  await recipient.reload();
  await expect(recipient.locator("html")).toHaveAttribute("data-state", "expired");
  await expect(recipient.getByText("Dieser Link ist abgelaufen")).toBeVisible();
  await expect(recipient.getByRole("button", { name: "Abspielen" })).toHaveCount(0);

  // Past any end date the link can have, so the owner's page needs no real clock.
  await page.clock.setFixedTime(new Date("2100-01-01T00:00:00Z"));
  await sheet.getByRole("button", { name: "Schließen" }).click();
  const chooser = await openShare(page);
  await expect(
    chooser.getByRole("button", {
      name: /^Link ist abgelaufen Schalte ihn aus, um einen neuen zu erstellen\.$/,
    }),
  ).toBeVisible();
});

test("E2E-170 the start card of a shared slideshow with music says that it plays with sound", async ({
  page,
}) => {
  let jpeg: Uint8Array | null = null;
  const server = await fakeGlissandoServer(page, () => {
    if (jpeg === null) throw new Error("a photo was asked for before the case made one");
    return jpeg;
  });
  await openApp(page);
  jpeg = (await pictureTakenOn(page, "photo.jpg", "2019-07-02", "#4db6ac")).buffer;
  await createServerSlideshow(page);

  await chooseShareRow(page, "link");
  const sheet = page.getByRole("dialog", { name: "Link schicken" });
  const link = sheet.getByRole("status", { name: "Link" });
  await expect(link).toHaveText(/\/s\/[\w-]{22}$/);
  const url = (await link.textContent()) ?? "";
  // The app's import makes no music here, so the server's document gets its song directly.
  const [record] = server.slideshows;
  if (record === undefined) throw new Error("the server holds no slideshow");
  record.document = {
    ...record.document,
    slideshow: {
      ...record.document.slideshow,
      songs: [{ musicId: "song-1", fileName: "song.wav", durationMs: 8000, mimeType: "audio/wav" }],
    },
  };

  const recipient = await page.context().newPage();
  server.attachPage(recipient);
  await recipient.goto(url);
  await expect(recipient.locator("html")).toHaveAttribute("data-state", "start");
  await expect(recipient.getByText("Eine Diashow für dich", { exact: true })).toBeVisible();
  await expect(recipient.getByRole("button", { name: "Mit Ton abspielen" })).toBeVisible();
  await expect(recipient.getByText("Spielt mit Ton", { exact: true })).toBeVisible();
  for (const viewport of [
    { width: 320, height: 640 },
    { width: 360, height: 800 },
    { width: 390, height: 844 },
    { width: 412, height: 915 },
    { width: 1194, height: 834 },
  ]) {
    await recipient.setViewportSize(viewport);
    await expect(recipient.getByText("Spielt mit Ton", { exact: true })).toBeInViewport();
    expect(await startCardOverflow(recipient)).toBe(false);
  }
  await recipient.getByRole("button", { name: "Mit Ton abspielen" }).click();
  await expect(recipient.locator("html")).toHaveAttribute("data-state", "playing");
});

test("E2E-172 on an upright phone the share page offers no remote and says to turn the phone", async ({
  page,
}) => {
  let jpeg: Uint8Array | null = null;
  const server = await fakeGlissandoServer(page, () => {
    if (jpeg === null) throw new Error("a photo was asked for before the case made one");
    return jpeg;
  });
  await openApp(page);
  jpeg = (await pictureTakenOn(page, "photo.jpg", "2019-07-02", "#4db6ac")).buffer;
  await createServerSlideshow(page);

  await chooseShareRow(page, "link");
  const sheet = page.getByRole("dialog", { name: "Link schicken" });
  const link = sheet.getByRole("status", { name: "Link" });
  await expect(link).toHaveText(/\/s\/[\w-]{22}$/);
  const url = (await link.textContent()) ?? "";
  // The app's import makes no music here, so the server's document gets its song directly.
  const [record] = server.slideshows;
  if (record === undefined) throw new Error("the server holds no slideshow");
  record.document = {
    ...record.document,
    slideshow: {
      ...record.document.slideshow,
      songs: [{ musicId: "song-1", fileName: "song.wav", durationMs: 8000, mimeType: "audio/wav" }],
    },
  };

  const guest = await page.context().newPage();
  server.attachPage(guest);
  await guest.setViewportSize(PHONE_SIZES[0]);
  await guest.goto(url);
  await expect(guest.locator("html")).toHaveAttribute("data-state", "start");
  const offer = guest.getByText("Am Fernseher? Nimm dein Handy als Fernbedienung");
  const hint = guest.getByText("Dreh dein Handy quer für ein größeres Bild");
  await expect(guest.getByRole("button", { name: "Mit Ton abspielen" })).toBeVisible();
  await expect(offer).toBeHidden();
  await expect(hint).toBeHidden();

  await guest.getByRole("button", { name: "Mit Ton abspielen" }).click();
  await expect(guest.locator("html")).toHaveAttribute("data-state", "playing");
  await guest.getByRole("button", { name: "Pause" }).click();
  await expect(guest.locator("html")).toHaveAttribute("data-state", "paused");
  for (const colorScheme of ["light", "dark"] as const) {
    await guest.emulateMedia({ colorScheme });
    for (const size of PHONE_SIZES) {
      await guest.setViewportSize(size);
      await expect(hint).toBeVisible();
      await expectNoSidewaysOverflow(guest, `${size.width} ${colorScheme}`, PLAYER_PICTURES);
    }
  }

  await guest.setViewportSize({ width: 1194, height: 834 });
  await expect(guest.locator("html")).toHaveAttribute("data-state", "paused");
  await expect(hint).toBeHidden();
  await guest.reload();
  await expect(offer).toBeVisible();
  await expectNoSidewaysOverflow(guest, "1194");
});
