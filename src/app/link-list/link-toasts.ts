import type { Translator } from "../i18n/translator";
import { LINKS_ROUTE } from "../navigation/route";
import { ERROR_TONE, INFO_TONE, type Toaster } from "../toast/toaster";

/** What the list of links says after "Turn off link". */
export interface LinkToasts {
  turnedOff(): void;
  /** `retry` is null once the list is closed. */
  notTurnedOff(retry: (() => void) | null): void;
}

export function linkToasts(toaster: Toaster, t: Translator["t"]): LinkToasts {
  return {
    turnedOff: () => toaster.show({ text: t("share.turnedOff"), tone: INFO_TONE }),
    notTurnedOff: (retry) =>
      toaster.show({
        text: t("links.turnOffFailed"),
        tone: ERROR_TONE,
        ...(retry !== null && {
          route: LINKS_ROUTE,
          action: { label: t("common.retry"), run: retry },
        }),
      }),
  };
}
