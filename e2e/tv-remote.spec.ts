// Spec: docs/dev/tv_remote/REMOTE_PAGE.md, docs/dev/tv_remote/SESSIONS.md, docs/dev/tv_remote/TV_PAGE.md, docs/dev/tv_remote/IN_THE_APP.md, docs/dev/app/TV_REMOTE_SCREEN.md
import { expect, test, type Page } from "@playwright/test";
import { GERMAN_BROWSER } from "./support/app";
import { openApp } from "./support/browser";
import { expectNoSidewaysOverflow } from "./support/overflow";
import { createServerSlideshow } from "./support/server-slideshow";
import {
  TV_CODE_LENGTH,
  enterCode,
  expectNoSidewaysScroll,
  openServerSlideshow,
  openTvPage,
  tvCode,
} from "./support/tv";
import { chooseShareRow } from "./support/share";

test.use(GERMAN_BROWSER);

const COVER_VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 1194, height: 834 },
];

const SHOW_THIS = /^„.+“ auf dem Fernseher zeigen$/;
const OTHER_TITLE = "Winter in den Bergen";

/** The remote is a screen of the app, connected to the TV that showed `code`. */
async function expectRemoteInApp(phone: Page, code: string): Promise<void> {
  await expect(phone.getByText(`Läuft auf Fernseher ${code}`, { exact: true })).toBeVisible();
  expect(new URL(phone.url()).pathname).toBe("/");
}

test("E2E-051 the TV shows a code, the phone claims it and chooses the slideshow, and the remote pauses it", async ({
  page,
}) => {
  const server = await openServerSlideshow(page);

  const { tv, code } = await openTvPage(page, server);

  const sheet = await enterCode(page, code);
  await expect(sheet.getByText(`Mit Fernseher ${code} verbunden`, { exact: true })).toBeVisible();
  await expect(tv.getByRole("heading", { name: /Handy verbunden/ })).toBeVisible();

  await sheet.getByRole("button", { name: SHOW_THIS }).click();

  await expectRemoteInApp(page, code);
  await expect(tv.locator("html")).toHaveAttribute("data-state", "playing");

  const pauseButton = page.getByRole("button", { name: "Pause" });
  await expect(pauseButton).toBeVisible();
  await pauseButton.click();

  await expect(tv.locator("html")).toHaveAttribute("data-state", "paused");
  await expect(tv.getByRole("status")).toHaveText("Pausiert");
  await expect(page.getByRole("button", { name: "Abspielen" })).toBeVisible();
});

test("E2E-052 a guest on the share page scans the QR, and the remote pauses and skips the TV's slideshow", async ({
  page,
}) => {
  const server = await openServerSlideshow(page);

  await chooseShareRow(page, "link");
  const sheet = page.getByRole("dialog", { name: "Link schicken" });
  const link = sheet.getByRole("status", { name: "Link" });
  await expect(link).toHaveText(/\/s\/[\w-]{22}$/);
  const url = (await link.textContent()) ?? "";
  await sheet.getByRole("button", { name: "Fertig" }).click();

  // The remote's own Play starts the slideshow (docs/dev/tv_remote/TV_PAGE.md).
  const guest = await page.context().newPage();
  server.attachPage(guest);
  await guest.goto(url);
  await expect(guest.locator("html")).toHaveAttribute("data-state", "start");

  const linked = guest.waitForResponse(
    (response) =>
      response.request().method() === "POST" && /\/api\/share\/.*\/tv$/.test(response.url()),
  );
  await guest
    .getByRole("button", { name: "Am Fernseher? Nimm dein Handy als Fernbedienung" })
    .click();
  const { remoteSecret } = (await (await linked).json()) as { remoteSecret: string };

  const remote = await page.context().newPage();
  server.attachPage(remote);
  await remote.goto(`/r/${encodeURIComponent(remoteSecret)}`);
  await remote.getByRole("button", { name: "Abspielen" }).click();
  await expect(guest.locator("html")).toHaveAttribute("data-state", "playing");

  await remote.getByRole("button", { name: "Pause" }).click();
  await expect(guest.locator("html")).toHaveAttribute("data-state", "paused");
  await expect(remote.getByRole("button", { name: "Abspielen" })).toBeVisible();

  await remote.getByRole("button", { name: "Nächstes Bild" }).click();
  await expect(remote.getByText("Bild 2 von 3 · Pausiert", { exact: true })).toBeVisible();
});

test("E2E-145 a second phone that enters a code already claimed is told it matches no TV, and the first stays connected", async ({
  page,
}) => {
  const server = await openServerSlideshow(page);

  const { tv, code } = await openTvPage(page, server);

  const firstSheet = await enterCode(page, code);
  await expect(
    firstSheet.getByText(`Mit Fernseher ${code} verbunden`, { exact: true }),
  ).toBeVisible();
  await expect(tv.getByRole("heading", { name: /Handy verbunden/ })).toBeVisible();

  const secondPhone = await page.context().newPage();
  server.attachPage(secondPhone);
  await openApp(secondPhone);
  await createServerSlideshow(secondPhone);
  const secondSheet = await enterCode(secondPhone, code);

  await expect(secondSheet.getByText("Der Code passt zu keinem Fernseher.")).toBeVisible();
  await expect(secondSheet.getByText(/^Mit Fernseher .* verbunden$/)).toBeHidden();
  await expect(
    firstSheet.getByText(`Mit Fernseher ${code} verbunden`, { exact: true }),
  ).toBeVisible();
  await expect(tv.getByRole("heading", { name: /Handy verbunden/ })).toBeVisible();
  await firstSheet.getByRole("button", { name: SHOW_THIS }).click();
  await expectRemoteInApp(page, code);
  await expect(page.getByRole("button", { name: "Pause" })).toBeEnabled();
});

test("E2E-193 Back from the remote leaves the TV playing, On TV and the Share sheet lead back to it, and Trennen brings the TV back to its code", async ({
  page,
}) => {
  const server = await openServerSlideshow(page);
  const first = await openTvPage(page, server);
  await (await enterCode(page, first.code)).getByRole("button", { name: SHOW_THIS }).click();
  await expectRemoteInApp(page, first.code);
  await expect(first.tv.locator("html")).toHaveAttribute("data-state", "playing");
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByText(/ · Pausiert$/)).toBeVisible();
  await expectNoSidewaysScroll(page, page.locator("body"));
  await page.getByRole("button", { name: "Abspielen" }).click();
  await expect(first.tv.locator("html")).toHaveAttribute("data-state", "playing");

  await page.getByRole("button", { name: "Zurück", exact: true }).click();

  const running = page.getByRole("button", { name: "Am Fernseher · läuft", exact: true });
  await expect(running).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
  // The remote's controls answer only on a session that Back left standing.
  const onTv = page.getByRole("button", { name: "Am Fernseher", exact: true });
  await running.click();
  await expectRemoteInApp(page, first.code);
  await expect(page.getByRole("button", { name: "Pause" })).toBeEnabled();
  await expect(first.tv.locator("html")).toHaveAttribute("data-state", "playing");

  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  await chooseShareRow(page, "tv");
  await expectRemoteInApp(page, first.code);

  await page.getByRole("button", { name: "Trennen" }).click();

  await expect(page.getByText("Getrennt. Der Fernseher zeigt wieder seinen Code.")).toBeVisible();
  await expect(tvCode(first.tv)).toHaveText(new RegExp(`^.{${TV_CODE_LENGTH}}$`));
  await onTv.click();
  await expect(page.getByRole("dialog", { name: "Auf dem Fernseher zeigen" })).toBeVisible();
});

test("E2E-206 after a reload the slideshow's On TV button leads back to the running remote", async ({
  page,
}) => {
  const server = await openServerSlideshow(page);
  const { tv, code } = await openTvPage(page, server);
  await (await enterCode(page, code)).getByRole("button", { name: SHOW_THIS }).click();
  await expectRemoteInApp(page, code);
  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  const running = page.getByRole("button", { name: "Am Fernseher · läuft", exact: true });
  await expect(running).toBeVisible();

  await page.reload();
  for (const viewport of COVER_VIEWPORTS) {
    await page.setViewportSize(viewport);
    await expect(running).toBeEnabled();
    await expectNoSidewaysOverflow(page, `running ${String(viewport.width)} px`);
  }
  await running.click();

  await expectRemoteInApp(page, code);
  await expect(page.getByRole("button", { name: "Pause" })).toBeEnabled();
  await expect(tv.locator("html")).toHaveAttribute("data-state", "playing");
});

test("E2E-147 the TV closes its page mid-show, and the remote says the TV is not there and disables its controls", async ({
  page,
}) => {
  const server = await openServerSlideshow(page);

  const { tv, code } = await openTvPage(page, server);

  const sheet = await enterCode(page, code);
  await expect(sheet.getByText(`Mit Fernseher ${code} verbunden`, { exact: true })).toBeVisible();
  await sheet.getByRole("button", { name: SHOW_THIS }).click();
  await expectRemoteInApp(page, code);
  await expect(tv.locator("html")).toHaveAttribute("data-state", "playing");
  await expect(page.getByRole("button", { name: "Pause" })).toBeEnabled();

  await server.closeTvPage(tv);

  await expect(page.getByText("Der Fernseher ist nicht da", { exact: true })).toBeVisible();
  await expect(
    page.getByText(
      "Der Fernseher hat seine Seite geschlossen. Öffne sie dort wieder, dann geht es weiter.",
    ),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Pause" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Nächstes Bild" })).toBeDisabled();
});

test("E2E-186 Andere Diashow wählen shows another slideshow on the connected TV", async ({
  page,
}) => {
  const server = await openServerSlideshow(page);
  const [own] = server.slideshows;
  if (own === undefined) throw new Error("the server holds no slideshow");
  const other = {
    ...own.document,
    slideshow: { ...own.document.slideshow, title: OTHER_TITLE },
  };
  server.slideshows.push({
    id: "server-slideshow-2",
    revision: 1,
    document: other,
    share: null,
    focus: new Map(),
  });

  const { tv, code } = await openTvPage(page, server);

  const sheet = await enterCode(page, code);
  await expect(sheet.getByRole("button", { name: SHOW_THIS })).toBeVisible();
  await expectNoSidewaysScroll(page, sheet);

  await sheet.getByRole("button", { name: "Andere Diashow wählen" }).click();
  const otherCard = sheet.getByRole("button", { name: new RegExp(`^${OTHER_TITLE}`) });
  await otherCard.click();
  await expect(otherCard).toHaveAttribute("aria-pressed", "true");
  await expectNoSidewaysScroll(page, sheet);
  await sheet.getByRole("button", { name: "Auf dem Fernseher zeigen", exact: true }).click();

  await expectRemoteInApp(page, code);
  await expect(tv.locator("html")).toHaveAttribute("data-state", "playing");
  await expect(page.getByRole("heading", { name: OTHER_TITLE })).toBeVisible();

  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Am Fernseher · läuft", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(OTHER_TITLE).first()).toBeVisible();
});
