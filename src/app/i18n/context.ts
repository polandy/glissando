import { getContext } from "svelte";
import type { Translator } from "./translator";

const TRANSLATOR_CONTEXT = Symbol("translator");

/** Where the translator in effect is read; a reactive source re-renders copy when it changes. */
export interface TranslatorSource {
  readonly current: Translator;
}

/** Each call reads the source, so copy follows a language switch; call during initialisation. */
export function getTranslator(): Translator {
  const source = getContext<TranslatorSource | undefined>(TRANSLATOR_CONTEXT);
  if (source === undefined) {
    throw new Error("no translator in context: mount the root with translatorContext");
  }
  return {
    get language() {
      return source.current.language;
    },
    t: (key, ...args) => source.current.t(key, ...args),
    formatDuration: (seconds) => source.current.formatDuration(seconds),
    formatTotalDuration: (seconds, approximate) =>
      source.current.formatTotalDuration(seconds, approximate),
    formatSeconds: (seconds) => source.current.formatSeconds(seconds),
    formatTenthSeconds: (seconds) => source.current.formatTenthSeconds(seconds),
    formatDate: (isoDateTime) => source.current.formatDate(isoDateTime),
    formatDay: (day) => source.current.formatDay(day),
    formatMonth: (month) => source.current.formatMonth(month),
    formatMonthName: (month) => source.current.formatMonthName(month),
    formatDayRange: (from, to) => source.current.formatDayRange(from, to),
    formatTime: (isoDateTime) => source.current.formatTime(isoDateTime),
    formatMinuteRange: (from, to) => source.current.formatMinuteRange(from, to),
    formatBytes: (bytes) => source.current.formatBytes(bytes),
    formatZoom: (zoom) => source.current.formatZoom(zoom),
    formatTenths: (seconds) => source.current.formatTenths(seconds),
    formatList: (items) => source.current.formatList(items),
    formatShortDate: (isoDateTime, relativeTo) =>
      source.current.formatShortDate(isoDateTime, relativeTo),
    formatVolumeDb: (db) => source.current.formatVolumeDb(db),
  };
}

/** The context for `mount(App, { context })`, for a root mounted outside a component. */
export function translatorContext(source: TranslatorSource): Map<symbol, unknown> {
  return new Map([[TRANSLATOR_CONTEXT, source]]);
}
