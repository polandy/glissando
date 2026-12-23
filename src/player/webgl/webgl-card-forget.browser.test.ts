import { afterEach, describe, expect, it } from "vitest";
import { baseCard, setUpCardRenderer } from "./testing/card-render-fixtures";

/** The sharp texture and `focus`'s blurred copy. */
const TEXTURES_PER_FOCUS_CARD = 2;

let box: HTMLElement;
afterEach(() => box.remove());

describe("WebGlRenderer.forgetCard", () => {
  it("deletes the card's sharp and blurred textures", async () => {
    const support = setUpCardRenderer();
    box = support.box;
    const { renderer, gl } = support;
    await renderer.cardFontLoaded("modern");
    const created: WebGLTexture[] = [];
    const deleted: (WebGLTexture | null)[] = [];
    const createTexture = gl.createTexture.bind(gl);
    gl.createTexture = () => {
      const texture = createTexture();
      created.push(texture);
      return texture;
    };
    const deleteTexture = gl.deleteTexture.bind(gl);
    gl.deleteTexture = (texture) => {
      deleted.push(texture);
      deleteTexture(texture);
    };
    const card = baseCard({ entrance: "focus" });
    renderer.prepare({ ground: "#101010", card });
    expect(created).toHaveLength(TEXTURES_PER_FOCUS_CARD);

    renderer.forgetCard(card);

    // By identity: WebGL objects have no fields, so a deep comparison holds any two equal.
    expect(deleted).toHaveLength(TEXTURES_PER_FOCUS_CARD);
    for (const texture of created) {
      expect(deleted.includes(texture)).toBe(true);
    }
  });
});
