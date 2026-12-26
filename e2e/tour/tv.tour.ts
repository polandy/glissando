import { expect, test } from "@playwright/test";
import { GERMAN_BROWSER } from "../support/app";
import { enterCode, openServerSlideshow, openTvPage } from "../support/tv";
import { tourShot } from "./tour-kit";

test.use(GERMAN_BROWSER);

const WRONG_CODE = "QQQQ";

test("tour: the TV sheet and the in-app remote", async ({ page }) => {
  const server = await openServerSlideshow(page);
  const { tv, code } = await openTvPage(page, server);

  const sheet = await enterCode(page, WRONG_CODE);
  await expect(sheet.getByText("Der Code passt zu keinem Fernseher.")).toBeVisible();
  await tourShot(page, "tv", "wrong-code");

  await sheet
    .getByRole("group", { name: "Code vom Fernseher" })
    .getByRole("textbox")
    .first()
    .fill(code);
  await expect(sheet.getByText(`Mit Fernseher ${code} verbunden`, { exact: true })).toBeVisible();
  await tourShot(page, "tv", "connected");

  await sheet.getByRole("button", { name: /^„.+“ auf dem Fernseher zeigen$/ }).click();
  await expect(page.getByText(`Läuft auf Fernseher ${code}`, { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pause" })).toBeEnabled();
  await tourShot(page, "remote", "showing");

  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("button", { name: "Abspielen" })).toBeVisible();
  await tourShot(page, "remote", "paused");

  await server.closeTvPage(tv);
  await expect(page.getByText("Der Fernseher ist nicht da", { exact: true })).toBeVisible();
  await tourShot(page, "remote", "lost");
});

test("tour: the TV sheet waiting for a code", async ({ page }) => {
  await openServerSlideshow(page);
  await page.getByRole("button", { name: "Am Fernseher", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Auf dem Fernseher zeigen" });
  await expect(sheet.getByRole("group", { name: "Code vom Fernseher" })).toBeVisible();
  await tourShot(page, "tv", "code");
});
