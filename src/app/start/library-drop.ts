import { GLISSANDO_FILE_EXTENSION } from "../../glissando-file/export-slideshow";

const MEDIA_TYPE = /^(image|video)\//;

export interface LibraryDrop {
  /** The one file the open flow answers for: a Glissando file or anything that is no picture. */
  readonly open: File | null;
  /** The files that make a new slideshow; a Glissando file among them is left out. */
  readonly pictures: readonly File[];
  readonly leftOutGlissando: boolean;
}

const isGlissandoFile = (file: File): boolean =>
  file.name.toLowerCase().endsWith(GLISSANDO_FILE_EXTENSION);

/** What dropping `files` onto the library does. */
export function classifyLibraryDrop(files: readonly File[]): LibraryDrop {
  const [only] = files;
  if (
    files.length === 1 &&
    only !== undefined &&
    (isGlissandoFile(only) || !MEDIA_TYPE.test(only.type))
  ) {
    return { open: only, pictures: [], leftOutGlissando: false };
  }
  const pictures = files.filter((file) => !isGlissandoFile(file));
  return { open: null, pictures, leftOutGlissando: pictures.length < files.length };
}
