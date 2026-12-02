import type { AudioCodecChoice } from "../../../video-export";
import type { ExportPreview } from "../slideshow-video-export";
import { VideoExportSession } from "../video-export-session";
import { FakeExportPorts } from "./fake-export-ports";

const SUPPORTED = {
  supported: true,
  available: ["720p", "1080p", "4k"],
  defaultPreset: "1080p",
} as const;

/** A session on fake ports whose browser probe answers with `audioCodec`. */
export function fakeVideoExportSession(
  audioCodec: AudioCodecChoice | null = "aac",
): VideoExportSession<ExportPreview> {
  const ports = new FakeExportPorts();
  ports.capabilities = { ...SUPPORTED, audioCodec };
  return new VideoExportSession<ExportPreview>(
    { title: "Sommer am See", durationMs: 10_000, withMusic: true, withAudio: true },
    ports as unknown as ConstructorParameters<typeof VideoExportSession<ExportPreview>>[1],
  );
}
