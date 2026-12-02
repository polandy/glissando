import { isQuotaExceeded } from "../../storage-quota/is-quota-exceeded";

/** A quota error from IndexedDB or the Blob store, or a `RangeError` from a failed allocation. */
export function isStorageShortage(error: unknown): boolean {
  return isQuotaExceeded(error) || error instanceof RangeError;
}
