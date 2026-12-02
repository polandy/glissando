import type { InstallGuide } from "../../pwa/install-guide";
import type { InstallOffer } from "../../pwa/status-bar-view";

export type PwaSheetContent =
  | { readonly kind: "why"; readonly address: string }
  | { readonly kind: "keepSafe"; readonly offer: InstallOffer | null }
  | { readonly kind: "guide"; readonly guide: InstallGuide };
