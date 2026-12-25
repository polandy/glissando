import { GLISSANDO_FILE_EXTENSION } from "../../glissando-file/export-slideshow";

const MEDIA_TYPE_PREFIXES = ["image/", "video/"];

export type LibraryDrop =
  /** One file that is a Glissando file or no picture or video: the open flow answers. */
  | { readonly kind: "open"; readonly file: File }
  /** Files for a new slideshow; `leftOutGlissando` when a Glissando file was among them. */
  | {
      readonly kind: "pictures";
      readonly files: readonly File[];
      readonly leftOutGlissando: boolean;
    };

const isGlissandoFile = (file: File): boolean =>
  file.name.toLowerCase().endsWith(GLISSANDO_FILE_EXTENSION);

const isMedia = (file: File): boolean =>
  MEDIA_TYPE_PREFIXES.some((prefix) => file.type.startsWith(prefix));

/** What dropping `files` onto the library does. */
export function classifyLibraryDrop(files: readonly File[]): LibraryDrop {
  const [only] = files;
  if (files.length === 1 && only !== undefined && (isGlissandoFile(only) || !isMedia(only))) {
    return { kind: "open", file: only };
  }
  const rest = files.filter((file) => !isGlissandoFile(file));
  return { kind: "pictures", files: rest, leftOutGlissando: rest.length < files.length };
}
