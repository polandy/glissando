// Spec: docs/dev/tv_remote/SESSIONS.md, docs/dev/tv_remote/TV_PAGE.md
import { expect, test } from "@playwright/test";
import { SESSION_IDLE_MS } from "../server/tv/tv-hub";
import { GERMAN_BROWSER } from "./support/app";
import { fakeGlissandoServer } from "./support/fake-glissando-server";
import { chooseShareRow } from "./support/share";
import { TV_CODE_LENGTH, openServerSlideshow, tvCode } from "./support/tv";

test.use(GERMAN_BROWSER);

const TV_SCREENS = [
  { width: 400, height: 320 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
];

test("E2E-144 a code whose TV never connected idles out, and the phone is told it matches no TV", async ({
  page,
}) => {
  const server = await openServerSlideshow(page);

  // A TV page opens its stream at once; a session made by the API alone is a TV that never came.
  const createSession = () =>
    page.evaluate(async () => {
      const answer = await fetch("/api/tv/sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
      return ((await answer.json()) as { code: string }).code;
    });
  const code = await createSession();
  expect(code).toHaveLength(TV_CODE_LENGTH);
  server.advanceTvTime(SESSION_IDLE_MS);

  await chooseShareRow(page, "tv");
  const sheet = page.getByRole("dialog", { name: "Auf dem Fernseher zeigen" });
  const boxes = sheet.getByRole("group", { name: "Code vom Fernseher" }).getByRole("textbox");
  await boxes.first().fill(code);

  await expect(sheet.getByText("Der Code passt zu keinem Fernseher.")).toBeVisible();
  await expect(sheet.getByText(/^Mit Fernseher .* verbunden$/)).toBeHidden();

  await expect(boxes.first()).toHaveValue("");
  await expect(boxes.first()).toBeFocused();

  const nextCode = await createSession();
  await boxes.first().fill(nextCode);
  await expect(
    sheet.getByText(`Mit Fernseher ${nextCode} verbunden`, { exact: true }),
  ).toBeVisible();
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
  await expect(page.getByRole("button", { name: "Am Fernseher", exact: true })).toBeVisible();
  await expect(page.getByText(OTHER_TITLE).first()).toBeVisible();
});
