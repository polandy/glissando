import { CAPTION_FONT_NAME, CAPTION_FONT_WEIGHTS } from "../player/caption-layout";

/**
 * Makes the caption font available from the file at `url`; resolves with a function that takes it
 * out again. For a page whose styles carry no `@font-face` for it.
 */
export async function loadCaptionFontFile(
  url: string,
  fonts: FontFaceSet = document.fonts,
): Promise<() => void> {
  const face = new FontFace(CAPTION_FONT_NAME, `url("${url}")`, { weight: CAPTION_FONT_WEIGHTS });
  await face.load();
  fonts.add(face);
  return () => {
    fonts.delete(face);
  };
}
