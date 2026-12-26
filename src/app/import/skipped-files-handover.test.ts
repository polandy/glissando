import { describe, expect, it } from "vitest";
import { SkippedFilesHandover } from "./skipped-files-handover";

describe("SkippedFilesHandover", () => {
  it("hands the skipped files to their slideshow, grouped by reason", () => {
    const handover = new SkippedFilesHandover();

    handover.keep(
      "show-1",
      [
        { fileName: "notizen.txt", reason: "unsupported" },
        { fileName: "kaputt.jpg", reason: "undecodable" },
        { fileName: "riesig.jpg", reason: "tooLarge" },
        { fileName: "fern.jpg", reason: "notDownloaded" },
        { fileName: "leer.jpg", reason: "unreadable" },
        { fileName: "doppelt.jpg", reason: "chosenTwice" },
        { fileName: "drin.jpg", reason: "alreadyIn" },
        { fileName: "kurz.mp4", reason: "videoTooShort" },
      ],
      { refused: [], longCount: 0, maxVideoBytes: 0 },
    );

    expect(handover.groupsOf("show-1")).toEqual([
      { lead: "import.skipped", fileNames: ["notizen.txt", "leer.jpg"] },
      { lead: "import.undecodable", fileNames: ["kaputt.jpg"] },
      { lead: "import.tooLarge", fileNames: ["riesig.jpg"] },
      { lead: "import.notDownloaded", fileNames: ["fern.jpg"] },
    ]);
    expect(handover.groupsOf("other")).toEqual([]);
  });
});
