// Worker side of `WorkerMusicAnalyser` (ADR-0051): loudness at full rate, beats on a mono mix.
import { DETECTION_SAMPLE_RATE, detectBeats } from "../beats";
import { measureLoudness } from "../loudness";
import type { AnalysisReply, AnalysisRequest } from "./analysis-worker-protocol";
import { mixToDetectionRate } from "./mix-to-detection-rate";

self.addEventListener("message", (event: MessageEvent<AnalysisRequest>) => {
  self.postMessage(answer(event.data));
});

function answer({ id, channels, sampleRate }: AnalysisRequest): AnalysisReply {
  try {
    const loudness = measureLoudness(channels, sampleRate);
    const mono = mixToDetectionRate(channels, sampleRate, DETECTION_SAMPLE_RATE);
    const beats = detectBeats(mono, DETECTION_SAMPLE_RATE);
    return { id, kind: "found", analysis: { beats, loudness } };
  } catch (error) {
    return { id, kind: "failed", message: error instanceof Error ? error.message : String(error) };
  }
}
