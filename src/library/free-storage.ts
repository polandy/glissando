/** Null where it cannot tell, e.g. no `navigator.storage` outside a secure context. */
export async function freeStorageBytes(
  storage: Pick<StorageManager, "estimate"> | undefined,
): Promise<number | null> {
  if (storage === undefined) {
    return null;
  }
  const { quota, usage } = await storage.estimate();
  return quota === undefined || usage === undefined ? null : Math.max(0, quota - usage);
}
