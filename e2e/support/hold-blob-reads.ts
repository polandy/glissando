import type { Page } from "@playwright/test";

/** Where the page keeps the release of held blob reads. */
interface HoldingWindow {
  releaseBlobReads?: () => void;
}

/**
 * From now on `Blob.arrayBuffer` waits, so an export or an import stays running; with `fileNames`
 * only reads of a part of those files. Returns the release.
 */
export async function holdBlobReads(
  page: Page,
  fileNames?: readonly string[],
): Promise<() => Promise<void>> {
  await page.evaluate((names) => {
    const read = Reflect.get(Blob.prototype, "arrayBuffer") as Blob["arrayBuffer"];
    const slice = Reflect.get(Blob.prototype, "slice") as Blob["slice"];
    const held = new WeakSet<Blob>();
    const released = new Promise<void>((resolve) => {
      (globalThis as HoldingWindow).releaseBlobReads = resolve;
    });
    Blob.prototype.slice = function (this: Blob, ...range: Parameters<Blob["slice"]>) {
      const part = slice.apply(this, range);
      if (this instanceof File && names?.includes(this.name)) held.add(part);
      return part;
    };
    Blob.prototype.arrayBuffer = async function (this: Blob) {
      if (names === undefined || held.has(this)) await released;
      return read.call(this);
    };
  }, fileNames);
  return () => page.evaluate(() => (globalThis as HoldingWindow).releaseBlobReads?.());
}
