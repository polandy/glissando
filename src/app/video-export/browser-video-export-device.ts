import { performanceClock } from "../../player";
import {
  canPickSaveFile,
  pickSaveTarget,
  privateExportTarget,
  type PrivateExportStorage,
  probeVideoExport,
} from "../../video-export";
import { browserScreenAwakePorts, keepScreenAwake } from "./screen-awake";
import type { VideoExportDevice } from "./slideshow-video-export";

export interface BrowserVideoExportOptions {
  readonly window: Window;
  readonly privateStorage: PrivateExportStorage;
  /** Quota minus usage; null where the browser cannot tell. */
  readonly freeBytes: () => Promise<number | null>;
  readonly download: (file: Blob, fileName: string) => void;
  readonly log: (error: unknown) => void;
}

/** The video export sheet's browser: WebCodecs, the file targets, wake lock and share sheet. */
export function browserVideoExportDevice({
  window,
  privateStorage,
  freeBytes,
  download,
  log,
}: BrowserVideoExportOptions): VideoExportDevice {
  const { navigator, document } = window;
  return {
    probe: (withAudio) => probeVideoExport({ withAudio }),
    freeBytes,
    canPickSaveFile,
    pickSaveTarget,
    privateExportTarget: (fileName) => privateExportTarget(privateStorage, fileName),
    keepScreenAwake: () => keepScreenAwake(browserScreenAwakePorts(document, navigator, log)),
    clock: performanceClock,
    visibility: {
      isHidden: () => document.visibilityState === "hidden",
      onChange: (listener) => {
        const changed = () => listener(document.visibilityState === "hidden");
        document.addEventListener("visibilitychange", changed);
        return () => document.removeEventListener("visibilitychange", changed);
      },
    },
    canShare: (file) => "canShare" in navigator && navigator.canShare({ files: [file] }),
    share: (file) => navigator.share({ files: [file], title: file.name }),
    download: (file) => download(file, file.name),
    log,
  };
}
