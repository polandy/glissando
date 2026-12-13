import { describe, expect, it } from "vitest";
import { bootstrapSettings } from "./bootstrap-settings";

function windowWith(stored: string | null, languages: readonly string[]): Window {
  const items = new Map<string, string>(stored === null ? [] : [["glissando.language", stored]]);
  const localStorage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
  return { localStorage, navigator: { languages } } as unknown as Window;
}

describe("bootstrapSettings", () => {
  it("sets the page language from the stored setting at once", () => {
    const root = document.createElement("html");
    root.lang = "de";

    bootstrapSettings(windowWith("en", ["de"]), root);

    expect(root.lang).toBe("en");
  });

  it("follows the browser language when nothing is stored", () => {
    const root = document.createElement("html");

    bootstrapSettings(windowWith(null, ["en-US"]), root);

    expect(root.lang).toBe("en");
  });
});
