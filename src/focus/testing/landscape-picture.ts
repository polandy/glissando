/** A blue sky over textured grass, 960 × 640: scenery, drawn so that no photo is involved. */
const WIDTH = 960;
const HEIGHT = 640;
const SKY_SHARE = 0.4;
const BLADE = 4;
const BLADE_GREENS = ["#2f7d24", "#5aa838", "#1f5c1c", "#86c24a"];

export async function landscapePicture(): Promise<Blob> {
  const canvas = new OffscreenCanvas(WIDTH, HEIGHT);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No 2D canvas to draw a landscape on");
  context.fillStyle = "#6ea0e6";
  context.fillRect(0, 0, WIDTH, HEIGHT);
  let state = 7;
  for (let y = HEIGHT * SKY_SHARE; y < HEIGHT; y += BLADE) {
    for (let x = 0; x < WIDTH; x += BLADE) {
      state = (state * 9301 + 49297) % 233280;
      context.fillStyle = BLADE_GREENS[state % BLADE_GREENS.length] ?? "";
      context.fillRect(x, y, BLADE, BLADE);
    }
  }
  return canvas.convertToBlob({ type: "image/png" });
}
