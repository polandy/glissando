import { de } from "./catalogue-de";
import { en } from "./catalogue-en";
import type { Catalogue, Message, MessageArgs, MessageKey, ParamValue } from "./messages";

const LANGUAGES = ["de", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

const FALLBACK_LANGUAGE: Language = "en";

const CATALOGUES: Readonly<Record<Language, Catalogue>> = { de, en };

/** Regional formats per language; English dates read day first like the German ones. */
const LOCALES: Readonly<Record<Language, string>> = { de: "de-DE", en: "en-GB" };

const SECONDS_PER_MINUTE = 60;
const SECONDS_FRACTION_DIGITS = 1;
const ZOOM_FRACTION_DIGITS = 2;
const TENTHS_PER_SECOND = 10;
/** So a tenth stored a hair below itself in binary (2.3 → 22.999…) is not cut to the one before. */
const FLOAT_TOLERANCE = 1e-9;
const PLACEHOLDER = /\{(\w+)\}/g;
/** Decimal units, as file managers show file sizes. */
const BYTES_PER_MEGABYTE = 1_000_000;
const BYTES_PER_GIGABYTE = 1_000_000_000;
/** From here a size rounds to 1,000 MB and reads better as GB. */
const GIGABYTE_FROM_MEGABYTES = 999.5;
const GIGABYTE_FRACTION_DIGITS = 1;
/** A true minus, not the hyphen-minus some locales format negative numbers with. */
const MINUS_SIGN = "−";

/** The first browser language the app speaks, English otherwise. */
export function pickLanguage(languages: readonly string[]): Language {
  for (const tag of languages) {
    const primary = tag.split("-")[0]?.toLowerCase();
    const supported = LANGUAGES.find((language) => language === primary);
    if (supported) {
      return supported;
    }
  }
  return FALLBACK_LANGUAGE;
}

export interface Translator {
  readonly language: Language;
  t<Key extends MessageKey>(key: Key, ...args: MessageArgs<Key>): string;
  /** `m:ss`, minutes unbounded. */
  formatDuration(seconds: number): string;
  /** `formatDuration`, prefixed "ca." while the length is only an estimate. */
  formatTotalDuration(seconds: number, approximate?: boolean): string;
  /** Seconds with at most one decimal in the locale and the unit, e.g. "4,5 s". */
  formatSeconds(seconds: number): string;
  /** Seconds with exactly one decimal in the locale and the unit, e.g. "5,0 s". */
  formatTenthSeconds(seconds: number): string;
  /** A date-time as dd.mm.yyyy (or the locale's order), read in UTC. */
  formatDate(isoDateTime: string): string;
  /** The time of a date-time with its seconds, read in UTC: "14:02:11". */
  formatTime(isoDateTime: string): string;
  /** In UTC: "14:02–14:03", or "14:02" when both fall in one minute. */
  formatMinuteRange(fromIsoDateTime: string, toIsoDateTime: string): string;
  /** A day heading from `YYYY-MM-DD`, with the weekday: "Sat, 12 July 2025". */
  formatDay(day: string): string;
  /** A month from `YYYY-MM`, abbreviated with its year: "Jul 2025". */
  formatMonth(month: string): string;
  /** A month's abbreviated name from `YYYY-MM`, without the year: "Jul". */
  formatMonthName(month: string): string;
  /** The days between two date-times, read in UTC, as compact as the locale allows. */
  formatDayRange(fromIsoDateTime: string, toIsoDateTime: string): string;
  /** A moment's day and month in the viewer's time zone: "2 Nov"; with the year unless it is `relativeTo`'s. */
  formatShortDate(isoDateTime: string, relativeTo: string): string;
  /** A Ken Burns zoom with two decimals in the locale: "1,20×". */
  formatZoom(zoom: number): string;
  /** `m:ss` and the tenth, cut off, with the locale's decimal sign: "0:02,4". */
  formatTenths(seconds: number): string;
  /** A file size in whole MB, from 1 GB in GB with one decimal: "184 MB", "2,1 GB". */
  formatBytes(bytes: number): string;
  /** Items joined as the locale does: "5 und 12", "5, 12 and 20". */
  formatList(items: readonly string[]): string;
  /** A signed dB amount, the sign a true minus: "+3 dB", "−4 dB". */
  formatVolumeDb(db: number): string;
}

/** `viewerTimeZone` is an IANA name; without one, the runtime's own zone. */
export function createTranslator(language: Language, viewerTimeZone?: string): Translator {
  const catalogue = CATALOGUES[language];
  const locale = LOCALES[language];
  const plurals = new Intl.PluralRules(locale);
  const lists = new Intl.ListFormat(locale, { type: "conjunction" });
  const numbers = new Intl.NumberFormat(locale);
  const decimals = new Intl.NumberFormat(locale, {
    maximumFractionDigits: SECONDS_FRACTION_DIGITS,
  });
  const tenths = new Intl.NumberFormat(locale, {
    minimumFractionDigits: SECONDS_FRACTION_DIGITS,
    maximumFractionDigits: SECONDS_FRACTION_DIGITS,
  });
  const zooms = new Intl.NumberFormat(locale, {
    minimumFractionDigits: ZOOM_FRACTION_DIGITS,
    maximumFractionDigits: ZOOM_FRACTION_DIGITS,
  });
  const decimalSign = decimals.formatToParts(0.5).find((part) => part.type === "decimal")?.value;
  const gigabytes = new Intl.NumberFormat(locale, {
    maximumFractionDigits: GIGABYTE_FRACTION_DIGITS,
  });
  const dates = new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  });
  const minutes = new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  });
  const times = new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  });

  const days = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const months = new Intl.DateTimeFormat(locale, {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const monthNames = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" });
  // A moment such as a creation time, unlike a capture date, is read in the viewer's time zone.
  const shortDay: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    timeZone: viewerTimeZone,
  };
  const shortDates = new Intl.DateTimeFormat(locale, shortDay);
  const shortDatesWithYear = new Intl.DateTimeFormat(locale, { ...shortDay, year: "numeric" });
  const viewerYears = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    timeZone: viewerTimeZone,
  });
  const dayRanges = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  function pick(key: MessageKey, message: Message, params: Readonly<Record<string, ParamValue>>) {
    if (typeof message === "string") {
      return message;
    }
    const count = params["count"];
    if (typeof count !== "number") {
      throw new Error(`message "${key}" is a plural and needs a numeric "count" parameter`);
    }
    return plurals.select(count) === "one" ? message.one : message.other;
  }

  function t<Key extends MessageKey>(key: Key, ...args: MessageArgs<Key>): string {
    const params: Readonly<Record<string, ParamValue>> = args[0] ?? {};
    const message = catalogue[key] as Message | undefined;
    if (message === undefined) {
      throw new Error(`unknown message "${key}"`);
    }
    return pick(key, message, params).replace(PLACEHOLDER, (_, name: string) => {
      const value = params[name];
      if (value === undefined) {
        throw new Error(`message "${key}" needs the parameter "${name}"`);
      }
      return typeof value === "number" ? numbers.format(value) : value;
    });
  }

  function formatDuration(seconds: number): string {
    const whole = Math.floor(seconds);
    const minutes = Math.floor(whole / SECONDS_PER_MINUTE);
    const rest = String(whole % SECONDS_PER_MINUTE).padStart(2, "0");
    return `${minutes}:${rest}`;
  }

  return {
    language,
    t,
    formatDuration,
    formatTotalDuration(seconds, approximate) {
      const duration = formatDuration(seconds);
      return approximate ? t("units.approximateDuration", { duration }) : duration;
    },
    formatZoom(zoom) {
      return t("units.zoom", { zoom: zooms.format(zoom) });
    },
    formatTenths(seconds) {
      const tenths = Math.floor(seconds * TENTHS_PER_SECOND + FLOAT_TOLERANCE);
      const whole = Math.floor(tenths / TENTHS_PER_SECOND);
      return `${formatDuration(whole)}${decimalSign ?? "."}${tenths % TENTHS_PER_SECOND}`;
    },
    formatSeconds(seconds) {
      return t("units.seconds", { seconds: decimals.format(seconds) });
    },
    formatTenthSeconds(seconds) {
      return t("units.seconds", { seconds: tenths.format(seconds) });
    },
    formatDate(isoDateTime) {
      return dates.format(parseDate(isoDateTime));
    },
    formatTime(isoDateTime) {
      return times.format(parseDate(isoDateTime));
    },
    formatShortDate(isoDateTime, relativeTo) {
      const date = parseDate(isoDateTime);
      const sameYear = viewerYears.format(date) === viewerYears.format(parseDate(relativeTo));
      return (sameYear ? shortDates : shortDatesWithYear).format(date);
    },
    formatMinuteRange(fromIsoDateTime, toIsoDateTime) {
      const from = minutes.format(parseDate(fromIsoDateTime));
      const to = minutes.format(parseDate(toIsoDateTime));
      return from === to ? from : `${from}–${to}`;
    },
    formatDay(day) {
      return days.format(parseDate(day));
    },
    formatMonth(month) {
      return months.format(parseDate(`${month}-01`));
    },
    formatMonthName(month) {
      return monthNames.format(parseDate(`${month}-01`));
    },
    formatDayRange(fromIsoDateTime, toIsoDateTime) {
      return dayRanges.formatRange(parseDate(fromIsoDateTime), parseDate(toIsoDateTime));
    },
    formatBytes(bytes) {
      const megabytes = bytes / BYTES_PER_MEGABYTE;
      if (megabytes >= GIGABYTE_FROM_MEGABYTES) {
        return t("units.gigabytes", { size: gigabytes.format(bytes / BYTES_PER_GIGABYTE) });
      }
      // A file under 1 MB still takes some: it never reads as 0 MB.
      const shown = bytes > 0 ? Math.max(1, Math.round(megabytes)) : 0;
      return t("units.megabytes", { size: numbers.format(shown) });
    },
    formatList(items) {
      return lists.format(items);
    },
    formatVolumeDb(db) {
      const sign = db > 0 ? "+" : db < 0 ? MINUS_SIGN : "";
      return t("units.decibels", { db: `${sign}${Math.abs(db)}` });
    },
  };
}

function parseDate(isoDateTime: string): Date {
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`cannot format "${isoDateTime}" as a date: expected ISO 8601`);
  }
  return date;
}
