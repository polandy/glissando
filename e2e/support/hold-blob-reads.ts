import type { Page } from "@playwright/test";

/** Where the page keeps the release of held blob reads. */
interface HoldingWindow {
  releaseBlobReads?: () => void;
}

/** From now on `Blob.arrayBuffer` waits, so an export or an import stays running. Returns the release. */
export async function holdBlobReads(page: Page): Promise<() => Promise<void>> {
  await page.evaluate(() => {
    const read = Reflect.get(Blob.prototype, "arrayBuffer") as Blob["arrayBuffer"];
    const released = new Promise<void>((resolve) => {
      (globalThis as HoldingWindow).releaseBlobReads = resolve;
    });
    Blob.prototype.arrayBuffer = async function (this: Blob) {
      await released;
      return read.call(this);
    };
  });
  return () => page.evaluate(() => (globalThis as HoldingWindow).releaseBlobReads?.());
}
