import { describe, expect, it, vi } from "vitest";
import { rememberedEdits } from "./remembered-edits";
import type { SongEdit } from "./song-edits";

const LIMIT_BYTES = 1000;
const editOf = (bytes: number): SongEdit[] => [{ start: 0, bytes: new Uint8Array(bytes) }];

/** Each song's edits hold as many bytes as its name says. */
const remembering = () => {
  const find = vi.fn((hash: string) => Promise.resolve(editOf(Number(hash))));
  const remembered = rememberedEdits(LIMIT_BYTES);
  return { find, editsOf: (hash: string) => remembered(hash, () => find(hash)) };
};

describe("the remembered edits of songs", () => {
  it("are found once a song while they fit the limit", async () => {
    const { find, editsOf } = remembering();
    const first = await editsOf("400");
    await editsOf("300");
    expect(await editsOf("400")).toBe(first);
    expect(find).toHaveBeenCalledTimes(2);
  });

  it("make room by dropping the song unused for the longest", async () => {
    const { find, editsOf } = remembering();
    for (const hash of ["400", "300", "400", "350"]) await editsOf(hash);
    find.mockClear();
    await editsOf("400");
    await editsOf("350");
    expect(find).not.toHaveBeenCalled();
    await editsOf("300");
    expect(find).toHaveBeenCalledTimes(1);
  });

  it("leave out a song larger than the limit, and drop no other for it", async () => {
    const { find, editsOf } = remembering();
    for (const hash of ["400", "2000", "2000", "400"]) await editsOf(hash);
    expect(find.mock.calls).toEqual([["400"], ["2000"], ["2000"]]);
  });

  it("count each edit, also one that only names zeros", async () => {
    const zeros = Array.from({ length: LIMIT_BYTES }, (_, start) => ({ start, end: start + 1 }));
    const find = vi.fn(() => Promise.resolve(zeros));
    const editsOf = rememberedEdits(LIMIT_BYTES);
    await editsOf("a", find);
    await editsOf("a", find);
    expect(find).toHaveBeenCalledTimes(2);
  });

  it("are looked for again after a failure", async () => {
    const find = vi.fn(() => Promise.resolve(editOf(1)));
    find.mockRejectedValueOnce(new Error("gone"));
    const editsOf = rememberedEdits(LIMIT_BYTES);
    await expect(editsOf("a", find)).rejects.toThrow("gone");
    expect(await editsOf("a", find)).toEqual(editOf(1));
  });
});
