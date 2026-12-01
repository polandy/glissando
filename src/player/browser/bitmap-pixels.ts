import type { PixelPicture } from "./pixel-loader";

/** Closes `bitmap`; a CPU canvas, as WebKit mixes up same-size bitmaps and GPU readback stalls. */
export function pixelsOf(bitmap: ImageBitmap): PixelPicture {
  const { width, height } = bitmap;
  const context = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
  if (context === null) {
    throw new Error("no 2D canvas context to read a decoded picture's pixels");
  }
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  return { width, height, data: context.getImageData(0, 0, width, height).data };
}
