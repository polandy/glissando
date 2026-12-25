import {
  editedSince,
  replaceAutomaticTitle,
  setPicturesAside,
} from "../../library/slideshow-edits-import";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { BLURRY, type SetAsideGroup } from "./picture-culling";
import type { RunningImport, SlideshowEdit } from "./running-import";
import type { RunningImportsPorts } from "./running-imports-ports";
import { videoNotes } from "./video-notes";

const READY_TOAST = { tone: "info" } as const;

/** Check, title, notices, toast; resolves with the picture count if the storage was full. */
export async function finishImport(
  run: RunningImport,
  ports: RunningImportsPorts,
  edit: (change: SlideshowEdit) => Promise<void>,
  endSaidAlready: () => boolean,
): Promise<number | null> {
  const { created, intake } = run;
  const groups = groupsToSetAside(run, await ports.store.getSlideshow(created.id));
  const aside = groups.flatMap(({ pictures }) => pictures.map(({ id }) => id));
  await edit((slideshow) => setPicturesAside(slideshow, aside));
  if (run.gone) return null;
  const checked = await ports.store.getSlideshow(created.id);
  const title = await ports.automaticTitle(checked);
  await edit((slideshow) => replaceAutomaticTitle(slideshow, created.title, title));
  if (run.gone) return null;
  await ports.setAside.keep(created.id, withoutThoseIn(checked, groups));
  const { skipped, storageFull, failed } = intake.pictures.state;
  const videos = videoNotes(skipped, checked.pictures, intake.maxVideoBytes);
  ports.skippedFiles.keep(created.id, skipped, videos);
  await intake.endClaim();
  if (run.gone) return null;
  const count = checked.pictures.length;
  if (!failed && !endSaidAlready())
    ports.toaster.show({ ...READY_TOAST, text: ports.readyText(count) });
  ports.focusPass.start();
  ports.deleteAbandonedMedia();
  return storageFull ? count : null;
}

/** What the check found, without the pictures the user has decided on meanwhile. */
function groupsToSetAside(
  { originals, touched, intake }: RunningImport,
  slideshow: StoredSlideshow,
): readonly SetAsideGroup[] {
  const present = new Map(slideshow.pictures.map((picture) => [picture.id, picture]));
  const removed = (id: string) => originals.has(id) && !present.has(id);
  return intake.culling.state.groups
    .filter((group) => group.kind === BLURRY || !removed(group.keptId))
    .map((group) => ({
      ...group,
      pictures: group.pictures.filter(({ id }) => {
        const original = originals.get(id);
        const current = present.get(id);
        if (touched.has(id) || removed(id)) return false;
        return original === undefined || current === undefined || !editedSince(original, current);
      }),
    }))
    .filter(({ pictures }) => pictures.length > 0);
}

/** A picture that stayed in the slideshow after all is not offered as set aside. */
function withoutThoseIn(
  slideshow: StoredSlideshow,
  groups: readonly SetAsideGroup[],
): readonly SetAsideGroup[] {
  const present = new Set(slideshow.pictures.map(({ id }) => id));
  return groups
    .map((group) => ({ ...group, pictures: group.pictures.filter(({ id }) => !present.has(id)) }))
    .filter(({ pictures }) => pictures.length > 0);
}
