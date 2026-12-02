import type { ExportPreview } from "../slideshow-video-export";
import { VideoExportSession } from "../video-export-session";
import { FakeExportPorts } from "./fake-export-ports";

/** A session on fake ports whose browser probe answers with `audioCodec`. */
export function fakeVideoExportSession(
  audioCodec: "aac" | "opus" = "aac",
): VideoExportSession<ExportPreview> {
  const ports = new FakeExportPorts();
  ports.capabilities = { ...ports.capabilities, audioCodec } as typeof ports.capabilities;
  return new VideoExportSession<ExportPreview>(
    { title: "Sommer am See", durationMs: 10_000, withMusic: true, withAudio: true },
    ports as unknown as ConstructorParameters<typeof VideoExportSession<ExportPreview>>[1],
  );
}
