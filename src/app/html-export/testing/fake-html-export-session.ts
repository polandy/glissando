import { HtmlExportSession } from "../html-export-session";
import { FakeHtmlExportPorts } from "./fake-html-export-ports";

export function fakeHtmlExportSession(): HtmlExportSession {
  return new HtmlExportSession(
    {
      title: "Sommer am See",
      durationMs: 10_000,
      withMusic: true,
      pictureCount: 3,
      picturesFromImmich: false,
      clipCount: 0,
    },
    new FakeHtmlExportPorts(),
  );
}
