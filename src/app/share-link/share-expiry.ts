import type { MessageKey } from "../i18n/messages";

const SECONDS_PER_DAY = 86_400;

/** What the sheet offers for how long a link works; never is the default. */
export const SHARE_EXPIRY_CHOICES = [
  { id: "never", seconds: null, label: "share.expiryNever" },
  { id: "day", seconds: SECONDS_PER_DAY, label: "share.expiryDay" },
  { id: "week", seconds: 7 * SECONDS_PER_DAY, label: "share.expiryWeek" },
  { id: "month", seconds: 30 * SECONDS_PER_DAY, label: "share.expiryMonth" },
] as const satisfies readonly {
  readonly id: string;
  readonly seconds: number | null;
  readonly label: MessageKey;
}[];

export type ShareExpiryId = (typeof SHARE_EXPIRY_CHOICES)[number]["id"];

export const DEFAULT_SHARE_EXPIRY: ShareExpiryId = "never";

/** The seconds a new link works for under `id`; null for never. */
export function secondsOfExpiry(id: ShareExpiryId): number | null {
  return SHARE_EXPIRY_CHOICES.find((choice) => choice.id === id)?.seconds ?? null;
}
