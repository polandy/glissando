export type PersistentStorageResult = "granted" | "refused" | "unsupported";

/** A refusal is no error; installing makes browsers more willing to grant it. */
export async function requestPersistentStorage(
  storage: Pick<StorageManager, "persist" | "persisted"> | undefined,
): Promise<PersistentStorageResult> {
  if (storage === undefined) {
    return "unsupported";
  }
  if (await storage.persisted()) {
    return "granted";
  }
  return (await storage.persist()) ? "granted" : "refused";
}
