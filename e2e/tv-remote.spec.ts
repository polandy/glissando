// Spec: docs/dev/tv_remote/REMOTE_PAGE.md, docs/dev/tv_remote/SESSIONS.md, docs/dev/tv_remote/TV_PAGE.md
import { expect, test, type Page } from "@playwright/test";
import { GERMAN_BROWSER } from "./support/app";
import { SESSION_IDLE_MS } from "../server/tv/tv-hub";
import { openApp } from "./support/browser";
import { fakeGlissandoServer } from "./support/fake-glissando-server";
import { pictureTakenOn } from "./support/media";
import { expectNoSidewaysOverflow } from "./support/overflow";
import { createServerSlideshow } from "./support/server-slideshow";
import { chooseShareRow } from "./support/share";

test.use(GERMAN_BROWSER);

const TV_CODE_LENGTH = 4;
const TV_SCREENS = [
  { width: 400, height: 320 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
];

/** The 4-letter code the TV page shows while unpaired (`tv-parts.ts`'s `tv-code` test id). */
function tvCode(tv: Page) {
  return tv.getByTestId("tv-code");
}

test("E2E-051 the TV shows a code, the phone claims it and chooses the slideshow, and the remote pauses it", async ({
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

  const tv = await page.context().newPage();
  server.attachPage(tv);
  await tv.goto("/tv");
  await expect(tvCode(tv)).toHaveText(new RegExp(`^.{${TV_CODE_LENGTH}}$`));
  const code = (await tvCode(tv).textContent()) ?? "";

  await page.getByRole("button", { name: "Am Fernseher", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Auf dem Fernseher zeigen" });
  await sheet
    .getByRole("group", { name: "Code vom Fernseher" })
    .getByRole("textbox")
    .first()
    .fill(code);
  await sheet.getByRole("button", { name: "Verbinden" }).click();
  await expect(sheet.getByText(`Mit Fernseher ${code} verbunden`, { exact: true })).toBeVisible();
  await expect(tv.getByRole("heading", { name: /Handy verbunden/ })).toBeVisible();

  await sheet.getByRole("button", { name: /\d+ Bild/ }).click();
  await sheet.getByRole("button", { name: "Auf dem Fernseher zeigen", exact: true }).click();

  // Choosing the slideshow navigates this same tab away, to become the remote.
  await page.waitForURL(/\/r\//);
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
  let jpeg: Uint8Array | null = null;
  const server = await fakeGlissandoServer(page, () => {
    if (jpeg === null) throw new Error("a photo was asked for before the case made one");
    return jpeg;
  });
  await openApp(page);
  jpeg = (await pictureTakenOn(page, "photo.jpg", "2019-07-02", "#4db6ac")).buffer;
  await createServerSlideshow(page);

  const tv = await page.context().newPage();
  server.attachPage(tv);
  await tv.goto("/tv");
  await expect(tvCode(tv)).toHaveText(new RegExp(`^.{${TV_CODE_LENGTH}}$`));
  const code = (await tvCode(tv).textContent()) ?? "";

  const enterCode = async (phone: Page) => {
    await phone.getByRole("button", { name: "Am Fernseher", exact: true }).click();
    const sheet = phone.getByRole("dialog", { name: "Auf dem Fernseher zeigen" });
    await sheet
      .getByRole("group", { name: "Code vom Fernseher" })
      .getByRole("textbox")
      .first()
      .fill(code);
    await sheet.getByRole("button", { name: "Verbinden" }).click();
    return sheet;
  };

  const firstSheet = await enterCode(page);
  await expect(
    firstSheet.getByText(`Mit Fernseher ${code} verbunden`, { exact: true }),
  ).toBeVisible();
  await expect(tv.getByRole("heading", { name: /Handy verbunden/ })).toBeVisible();

  const secondPhone = await page.context().newPage();
  server.attachPage(secondPhone);
  await openApp(secondPhone);
  await createServerSlideshow(secondPhone);
  const secondSheet = await enterCode(secondPhone);

  await expect(secondSheet.getByText("Dieser Code passt zu keinem Fernseher")).toBeVisible();
  await expect(secondSheet.getByText(/^Mit Fernseher .* verbunden$/)).toBeHidden();
  await expect(
    firstSheet.getByText(`Mit Fernseher ${code} verbunden`, { exact: true }),
  ).toBeVisible();
  await expect(tv.getByRole("heading", { name: /Handy verbunden/ })).toBeVisible();
});

test("E2E-147 the TV closes its page mid-show, and the remote says the TV is not there and disables its controls", async ({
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

  const tv = await page.context().newPage();
  server.attachPage(tv);
  await tv.goto("/tv");
  await expect(tvCode(tv)).toHaveText(new RegExp(`^.{${TV_CODE_LENGTH}}$`));
  const code = (await tvCode(tv).textContent()) ?? "";

  await page.getByRole("button", { name: "Am Fernseher", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Auf dem Fernseher zeigen" });
  await sheet
    .getByRole("group", { name: "Code vom Fernseher" })
    .getByRole("textbox")
    .first()
    .fill(code);
  await sheet.getByRole("button", { name: "Verbinden" }).click();
  await expect(sheet.getByText(`Mit Fernseher ${code} verbunden`, { exact: true })).toBeVisible();
  await sheet.getByRole("button", { name: /\d+ Bild/ }).click();
  await sheet.getByRole("button", { name: "Auf dem Fernseher zeigen", exact: true }).click();
  await page.waitForURL(/\/r\//);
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

test("E2E-144 a code whose TV never connected idles out, and the phone is told it matches no TV", async ({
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

  // A TV page opens its stream at once; a session made by the API alone is a TV that never came.
  const code = await page.evaluate(async () => {
    const answer = await fetch("/api/tv/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    return ((await answer.json()) as { code: string }).code;
  });
  expect(code).toHaveLength(TV_CODE_LENGTH);
  server.advanceTvTime(SESSION_IDLE_MS);

  await page.getByRole("button", { name: "Am Fernseher", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Auf dem Fernseher zeigen" });
  const boxes = sheet.getByRole("group", { name: "Code vom Fernseher" }).getByRole("textbox");
  await boxes.first().fill(code);
  await sheet.getByRole("button", { name: "Verbinden" }).click();

  await expect(sheet.getByText("Dieser Code passt zu keinem Fernseher")).toBeVisible();
  await expect(sheet.getByText(/^Mit Fernseher .* verbunden$/)).toBeHidden();

  await sheet.getByRole("button", { name: "Neu eingeben" }).click();
  await expect(boxes.first()).toHaveValue("");
});

test("E2E-176 the TV's pairing screen captions its QR code and code, without scrolling", async ({
  page,
}) => {
  await fakeGlissandoServer(page, () => {
    throw new Error("the pairing screen asks for no photo");
  });
  await page.goto("/tv");
  await expect(tvCode(page)).toHaveText(new RegExp(`^.{${TV_CODE_LENGTH}}$`));

  for (const size of TV_SCREENS) {
    await page.setViewportSize(size);
    await expect(page.getByText("Mit der Handykamera scannen")).toBeInViewport({ ratio: 1 });
    await expect(page.getByText(/Am Fernseher.*Buchstaben/)).toBeInViewport({
      ratio: 1,
    });
    const sound = page.getByRole("button", { name: "Ton erlauben" });
    await expect(sound).toBeInViewport({ ratio: 1 });
    // The card scrolls by itself, so every box around the button counts, not the document alone.
    expect(
      await sound.evaluate((button) => {
        for (let box = button.parentElement; box !== null; box = box.parentElement) {
          if (box.scrollWidth > box.clientWidth || box.scrollHeight > box.clientHeight) {
            return false;
          }
        }
        return true;
      }),
    ).toBe(true);
  }
});

const APP_SCREENS = [
  { width: 320, height: 640 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 1194, height: 834 },
];

test("E2E-181 On TV sits on the cover at every width, in light and dark, and nothing scrolls sideways", async ({
  page,
}) => {
  let jpeg: Uint8Array | null = null;
  await fakeGlissandoServer(page, () => {
    if (jpeg === null) throw new Error("a photo was asked for before the case made one");
    return jpeg;
  });
  await openApp(page);
  jpeg = (await pictureTakenOn(page, "photo.jpg", "2019-07-02", "#4db6ac")).buffer;
  await createServerSlideshow(page);

  const onTv = page.getByRole("button", { name: "Am Fernseher", exact: true });
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const size of APP_SCREENS) {
      await page.setViewportSize(size);
      await expect(onTv).toBeInViewport({ ratio: 1 });
      await expectNoSidewaysOverflow(page, `${size.width}x${size.height} ${colorScheme}`);
    }
  }
});

test("E2E-182 the TV's pairing screen does not scroll sideways on a phone or a tablet", async ({
  page,
}) => {
  await fakeGlissandoServer(page, () => {
    throw new Error("the pairing screen asks for no photo");
  });
  await page.goto("/tv");
  await expect(tvCode(page)).toHaveText(new RegExp(`^.{${TV_CODE_LENGTH}}$`));

  for (const size of APP_SCREENS) {
    await page.setViewportSize(size);
    await expect(page.getByText(/Am Fernseher.*Buchstaben/)).toBeVisible();
    await expectNoSidewaysOverflow(page, `/tv ${size.width}x${size.height}`);
  }
});
