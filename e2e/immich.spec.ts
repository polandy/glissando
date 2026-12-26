import { expect, test, type Page } from "@playwright/test";
import { GERMAN_BROWSER } from "./support/app";
import { fakeImmich, fixture } from "./support/fake-immich";
import { expectCapturedDates } from "./support/picture-dates";
import { openApp } from "./support/browser";
import { pictureTakenOn } from "./support/media";
import { finishWizard, openImmichFromLibrary } from "./support/new-slideshow";

test.use(GERMAN_BROWSER);

/** A picture's focus as the library stores it (ADR-0041): wrapped, by the detector version. */
interface StoredFocus {
  readonly detector: number;
  readonly focus: {
    readonly kind: string;
    readonly box?: { readonly x: number; readonly y: number };
  };
}

const FACE = fixture<{ boundingBoxX1: number; imageWidth: number }[]>("faces-one");
const FACE_LEFT = (FACE[0]?.boundingBoxX1 ?? 0) / (FACE[0]?.imageWidth ?? 1);

/** Every focus record and the number of stored pictures, read from the library database. */
function storedFocus(page: Page): Promise<{ pictures: number; focus: StoredFocus[] }> {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const opening = indexedDB.open("glissando");
        opening.onerror = () => reject(opening.error ?? new Error("opening the library failed"));
        opening.onsuccess = () => {
          const transaction = opening.result.transaction(["pictures", "focus"], "readonly");
          const pictures = transaction.objectStore("pictures").count();
          const focus = transaction.objectStore("focus").getAll();
          transaction.oncomplete = () => {
            opening.result.close();
            resolve({ pictures: pictures.result, focus: focus.result as StoredFocus[] });
          };
        };
      }),
  );
}

test("E2E-029 photos picked in Immich by day, by range and by whole album are imported with Immich's capture dates and faces as focus, and become a slideshow; the browser never sends the key", async ({
  page,
}) => {
  let jpeg: Uint8Array | null = null;
  const traffic = await fakeImmich(page, () => {
    if (jpeg === null) throw new Error("a photo was asked for before the case made one");
    return jpeg;
  });
  await openApp(page);
  // A capture day Immich does not know, so a tile showing Immich's date shows it came from Immich.
  jpeg = (await pictureTakenOn(page, "photo.jpg", "2001-01-01", "#4db6ac")).buffer;
  const footer = page.getByRole("group", { name: "Auswahl" });
  const tile = (fileName: string) => page.getByRole("button", { name: fileName, exact: true });

  await openImmichFromLibrary(page);

  await expect(page.getByRole("tab", { name: "Alle Bilder" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    /12\. Juli 2025/,
    /3\. Juli 2019/,
    /2\. Juli 2019/,
    /1\. Juli 2019/,
  ]);
  await expect(footer).toContainText("Tippe Bilder an oder wähle ein ganzes Album");
  const july2025 = page.locator("section").filter({
    has: page.getByRole("heading", { name: /12\. Juli 2025/ }),
  });
  await july2025.getByRole("button", { name: "Tag wählen" }).click();
  await expect(july2025.getByRole("button", { name: "Tag abwählen" })).toBeVisible();
  await expect(tile("face6_rotated.jpg")).toHaveAttribute("aria-pressed", "true");

  await tile("land3_matterhorn.jpg").click();
  await tile("land1_lake.jpg").click({ modifiers: ["Shift"] });
  await expect(tile("land2_yellowstone.jpg")).toHaveAttribute("aria-pressed", "true");
  await expect(tile("land1_lake.jpg")).toHaveAttribute("aria-pressed", "true");
  await expect(footer).toContainText("4 gewählt");

  await page.getByRole("tab", { name: "Alben" }).click();
  const facesAlbum = page.getByRole("listitem").filter({ hasText: "Faces Lab" });
  await facesAlbum.getByRole("button", { name: "Ganzes Album wählen" }).click();
  await expect(facesAlbum.getByRole("button", { name: "Ganzes Album abwählen" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // The album's newest photo is already selected from its day: nine photos, not ten.
  await expect(footer).toContainText("9 gewählt");
  await footer.getByRole("button", { name: "9 hinzufügen" }).click();

  await expect(page.getByRole("heading", { name: "Welche Bilder?" })).toBeVisible();
  await expect(page.getByText("9 Bilder", { exact: true })).toBeVisible();
  await expectCapturedDates(page, [
    "15.06.2019",
    "16.06.2019",
    "17.06.2019",
    "18.06.2019",
    "19.06.2019",
    "01.07.2019",
    "02.07.2019",
    "03.07.2019",
    "12.07.2025",
  ]);
  await expect(page.getByRole("button", { name: "Weiter" })).toBeEnabled();

  // No slideshow yet, so every stored focus is Immich's faces; the landscapes have none.
  const stored = await storedFocus(page);
  expect(stored.pictures).toBe(9);
  expect(stored.focus).toHaveLength(6);
  for (const record of stored.focus) {
    expect(record.focus.kind).toBe("subject");
    expect(record.focus.box?.x).toBeCloseTo(FACE_LEFT);
  }

  await finishWizard(page);

  expect([...traffic.facesAsked]).toHaveLength(9);
  expect(traffic.headers.length).toBeGreaterThan(traffic.facesAsked.size);
  expect(traffic.headers.filter((headers) => "x-api-key" in headers)).toEqual([]);
});
