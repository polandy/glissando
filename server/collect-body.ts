/** How many bytes past the limit are still read and dropped so the 413 reaches the client. */
export const DRAIN_BUDGET_BYTES = 1024 * 1024;

/** `tooLargeUnread` means the drain budget ran out: the caller closes the connection itself. */
export type CollectedBody =
  | { readonly kind: "received"; readonly bytes: Uint8Array }
  | { readonly kind: "tooLarge" }
  | { readonly kind: "tooLargeUnread" };

/** Reads at most `limit` bytes, draining past it so the 413 lands; never closes the stream. */
export async function collectBody(
  chunks: AsyncIterable<Uint8Array>,
  limit: number,
): Promise<CollectedBody> {
  const reading = chunks[Symbol.asyncIterator]();
  const kept: Uint8Array[] = [];
  let length = 0;
  for (let next = await reading.next(); next.done !== true; next = await reading.next()) {
    length += next.value.byteLength;
    if (length <= limit) {
      kept.push(next.value);
    } else if (length > limit + DRAIN_BUDGET_BYTES) {
      return { kind: "tooLargeUnread" };
    }
  }
  if (length > limit) {
    return { kind: "tooLarge" };
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of kept) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { kind: "received", bytes };
}
