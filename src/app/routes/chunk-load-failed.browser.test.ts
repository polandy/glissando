import { expect, it } from "vitest";
import { mountWithTranslator } from "../testing/mount-with-translator";
import ChunkLoadFailed from "./ChunkLoadFailed.svelte";

it("reports the failed chunk load, then steps back", () => {
  const failure = new Error("chunk gone");
  const calls: string[] = [];
  const reported: unknown[] = [];

  const { destroy } = mountWithTranslator(ChunkLoadFailed, {
    error: failure,
    onError: (error: unknown) => {
      calls.push("error");
      reported.push(error);
    },
    onBack: () => calls.push("back"),
  });
  destroy();

  expect(reported).toEqual([failure]);
  expect(calls).toEqual(["error", "back"]);
});
