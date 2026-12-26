import type { Translator } from "../i18n/translator";
import type { ShareSubject } from "./share-subject";

/** What the link sheet promises: who can watch, with music or without. */
export function sharePromise(
  { t }: Pick<Translator, "t">,
  { title, hasMusic }: Pick<ShareSubject, "title" | "hasMusic">,
): string {
  return t(hasMusic ? "share.promise" : "share.promiseSilent", { title });
}

/** The line under a share sheet's heading: title, pictures, duration and whether it has music. */
export function shareSummary(
  { t, formatTotalDuration }: Pick<Translator, "t" | "formatTotalDuration">,
  subject: ShareSubject,
): string {
  return t("share.summary", {
    title: subject.title,
    pictures: t("units.pictures", { count: subject.pictureCount }),
    duration: formatTotalDuration(subject.durationSeconds, subject.durationApproximate),
    music: subject.hasMusic ? t("htmlExport.withMusic") : t("htmlExport.withoutMusic"),
  });
}
