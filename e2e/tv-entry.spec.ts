// Spec: docs/dev/tv_remote/IN_THE_APP.md, docs/dev/tv_remote/TV_PAGE.md
import { expect, test } from "@playwright/test";
import { GERMAN_BROWSER } from "./support/app";
import { openApp } from "./support/browser";
import { fakeGlissandoServer } from "./support/fake-glissando-server";
import { pictureTakenOn } from "./support/media";
import { expectNoSidewaysOverflow } from "./support/overflow";
import { createServerSlideshow } from "./support/server-slideshow";

test.use(GERMAN_BROWSER);

const TV_CODE_LENGTH = 4;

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
  await expect(page.getByTestId("tv-code")).toHaveText(new RegExp(`^.{${TV_CODE_LENGTH}}$`));

  for (const size of APP_SCREENS) {
    await page.setViewportSize(size);
    await expect(page.getByText(/Am Fernseher.*Buchstaben/)).toBeVisible();
    await expectNoSidewaysOverflow(page, `/tv ${size.width}x${size.height}`);
  }
});
