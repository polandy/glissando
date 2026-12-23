import { hideFrameCard } from "../frame/frame-card-actions";
import type { FrameCardPreference } from "../frame/frame-card-preference";
import type { InstallOffer, StatusBarAction } from "../../pwa/status-bar-view";
import type { Translator } from "../i18n/translator";
import type { Route } from "../navigation/route";
import type { PwaSheetContent } from "../pwa/pwa-sheet-content";
import type { AppServices } from "./services";
import type { Toaster } from "../toast/toaster";

/** The only screen that creates a slideshow, so the only one a retry makes sense on. */
const CREATE_ROUTE: Route = { screen: "import", step: "music" };

export interface AppActionPorts {
  readonly pwa: Pick<AppServices["pwa"], "install" | "reload">;
  readonly toaster: Toaster;
  readonly frameCardPreference: Pick<FrameCardPreference, "setShown">;
  readonly reportError: AppServices["reportError"];
  readonly appAddress: string;
}

export interface AppActions {
  install(offer: InstallOffer): void;
  statusBarAction(action: StatusBarAction): void;
  createFailed(retry: () => void): void;
  hideFrameCard(): void;
}

/** Install/update actions, a failed server create's retry, and hiding the frame card. */
export function createAppActions(
  ports: AppActionPorts,
  t: Translator["t"],
  setPwaSheet: (sheet: PwaSheetContent | null) => void,
): AppActions {
  function install(offer: InstallOffer): void {
    if (offer.kind === "installPrompt") {
      ports.pwa.install().catch(ports.reportError);
    } else {
      setPwaSheet({ kind: "guide", guide: offer.guide });
    }
  }

  function statusBarAction(action: StatusBarAction): void {
    switch (action.kind) {
      case "none":
        return;
      case "reload":
        ports.pwa.reload();
        return;
      case "why":
        setPwaSheet({ kind: "why", address: ports.appAddress });
        return;
      case "keepSafe":
        setPwaSheet({ kind: "keepSafe", offer: action.offer });
        return;
      default:
        install(action);
    }
  }

  function createFailed(retry: () => void): void {
    ports.toaster.show({
      text: t("server.createFailed"),
      tone: "error",
      route: CREATE_ROUTE,
      action: { label: t("server.tryAgain"), run: retry },
    });
  }

  function hideFrame(): void {
    hideFrameCard({ preference: ports.frameCardPreference, toaster: ports.toaster, t });
  }

  return { install, statusBarAction, createFailed, hideFrameCard: hideFrame };
}
