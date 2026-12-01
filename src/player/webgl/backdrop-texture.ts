import type { PixelPicture } from "../browser/pixel-loader";
import { blurBackdrop } from "../backdrop-blur";
import { shrinkPixels } from "../shrink-pixels";

/** Small enough to blur on the CPU within a frame; the blur hides the coarseness. */
const BACKDROP_LONG_SIDE = 96;

/** Blurred once on the CPU, since the backdrop never moves on its own (ADR-0028). */
export function createBackdropTexture(
  gl: WebGL2RenderingContext,
  picture: PixelPicture,
): WebGLTexture {
  const scale = BACKDROP_LONG_SIDE / Math.max(picture.width, picture.height);
  const width = Math.max(1, Math.round(picture.width * scale));
  const height = Math.max(1, Math.round(picture.height * scale));
  const blurred = blurBackdrop(shrinkPixels(picture, width, height));
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA8,
    width,
    height,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    blurred.data,
  );
  return texture;
}
