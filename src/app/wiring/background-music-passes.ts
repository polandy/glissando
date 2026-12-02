import type { MusicAnalyser } from "../../library/music-analyser";
import { MusicAnalysisPass, type MusicAnalysisPassPorts } from "../../library/music-analysis-pass";

export interface BackgroundMusicPasses {
  readonly analysisPass: MusicAnalysisPass;
  /** Analyses only when a server slideshow is opened; never started on its own. */
  readonly serverAnalysisPass: MusicAnalysisPass;
}

export interface BackgroundMusicPassesPorts {
  readonly store: MusicAnalysisPassPorts["store"];
  readonly serverStore: MusicAnalysisPassPorts["store"];
  readonly analyser: MusicAnalyser;
  log(error: unknown): void;
  reportError(error: unknown): void;
}

/** The first device analyses a server slideshow's music for all; out of reach, it ends quietly. */
export function startBackgroundMusicPasses(
  ports: BackgroundMusicPassesPorts,
): BackgroundMusicPasses {
  const analysisPass = new MusicAnalysisPass({
    store: ports.store,
    analyser: ports.analyser,
    log: ports.log,
    reportError: ports.reportError,
  });
  analysisPass.start();

  const serverAnalysisPass = new MusicAnalysisPass({
    store: ports.serverStore,
    analyser: ports.analyser,
    log: ports.log,
    reportError: ports.log,
  });

  return { analysisPass, serverAnalysisPass };
}
