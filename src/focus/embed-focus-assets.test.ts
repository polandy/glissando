import { describe, expect, it } from "vitest";
import { embedFocusAssets } from "./embed-focus-assets";

describe("the embed's focus worker files", () => {
  it("names each file under the base URL", () => {
    expect(embedFocusAssets("https://host.example/apps/photos/glissando/")).toEqual({
      cascadeUrl: "https://host.example/apps/photos/glissando/facefinder.bin",
      objectsUrl: "https://host.example/apps/photos/glissando/yolox-nano.bin",
      kernelsUrl: "https://host.example/apps/photos/glissando/object-kernels.wasm",
    });
  });

  it("refuses a base URL that is not absolute", () => {
    expect(() => embedFocusAssets("/assets/")).toThrow(
      'assetBaseUrl is "/assets/"; give an absolute URL that ends in "/"',
    );
  });

  it("refuses a base URL that does not end in a slash", () => {
    expect(() => embedFocusAssets("https://host.example/assets")).toThrow(
      'assetBaseUrl is "https://host.example/assets"; give an absolute URL that ends in "/"',
    );
  });
});
