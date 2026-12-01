import { NO_BEATS } from "../../beats";
import type { LibraryStore } from "../library-store";
import { MusicAnalysisPass, type MusicAnalysisPassPorts } from "../music-analysis-pass";
import { FakeMusicAnalyser } from "./fake-music-analyser";
import { SILENT } from "./music-analysis-pass-fixtures";

/** Finds no beat and measures silence, for screens whose test is not about analysis. */
export function analysisPassFindingNone(
  store: Pick<LibraryStore, keyof MusicAnalysisPassPorts["store"]>,
): MusicAnalysisPass {
  return new MusicAnalysisPass({
    store,
    analyser: new FakeMusicAnalyser(() => ({ beats: NO_BEATS, loudness: SILENT })),
    log: (error) => {
      throw error;
    },
    reportError: (error) => {
      throw error;
    },
  });
}
