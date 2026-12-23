import type { CardFontFile } from "../player/card-fonts";

/**
 * Makes the font available from the file at `url`; resolves with a function that takes it out
 * again. For a page whose styles carry no `@font-face` for it.
 */
export async function loadFontFile(
  file: Pick<CardFontFile, "family" | "weight" | "style">,
  url: string,
  fonts: FontFaceSet = document.fonts,
): Promise<() => void> {
  const face = new FontFace(file.family, `url("${url}")`, {
    weight: file.weight,
    style: file.style,
  });
  await face.load();
  fonts.add(face);
  return () => {
    fonts.delete(face);
  };
}
