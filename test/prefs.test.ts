import { describe, expect, it } from "vitest";
import {
  DEFAULT_PREFS,
  clearDoc,
  fontStack,
  normalizeFontSize,
  normalizePrefs,
  readDoc,
  readPrefs,
  resolveTheme,
  writeDoc,
  writePrefs,
} from "../src/core/prefs";

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    map,
  };
}

describe("normalizePrefs", () => {
  it("falls back to the defaults for unknown values", () => {
    expect(normalizePrefs({})).toEqual(DEFAULT_PREFS);
    expect(normalizePrefs({ theme: "neon", view: "hologram" })).toEqual(DEFAULT_PREFS);
  });

  it("keeps valid values", () => {
    expect(normalizePrefs({ theme: "dark", view: "edit" }).theme).toBe("dark");
    expect(normalizePrefs({ theme: "dark", view: "edit" }).view).toBe("edit");
  });

  it("clamps the font size", () => {
    expect(normalizeFontSize(4)).toBe(12);
    expect(normalizeFontSize(99)).toBe(24);
    expect(normalizeFontSize("18")).toBe(18);
    expect(normalizeFontSize("nope")).toBe(DEFAULT_PREFS.fontSize);
  });
});

describe("resolveTheme", () => {
  it("follows the system preference when set to system", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });

  it("honours an explicit theme", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
});

describe("fontStack", () => {
  it("returns a font stack for every preset", () => {
    expect(fontStack("mono")).toContain("monospace");
    expect(fontStack("serif")).toContain("serif");
  });
});

describe("prefs storage", () => {
  it("round-trips preferences", () => {
    const storage = memoryStorage();
    writePrefs({ ...DEFAULT_PREFS, theme: "dark", fontSize: 20 }, storage as never);
    const prefs = readPrefs(storage as never);
    expect(prefs.theme).toBe("dark");
    expect(prefs.fontSize).toBe(20);
  });

  it("returns the defaults when nothing is stored", () => {
    expect(readPrefs(memoryStorage() as never)).toEqual(DEFAULT_PREFS);
  });

  it("survives corrupted storage", () => {
    const storage = memoryStorage({ "mp.wenfu.dev/prefs": "{not json" });
    expect(readPrefs(storage as never)).toEqual(DEFAULT_PREFS);
  });
});

describe("document storage", () => {
  it("round-trips the saved document", () => {
    const storage = memoryStorage();
    writeDoc({ name: "a.md", source: "# hello", updatedAt: 1 }, storage as never);
    expect(readDoc(storage as never)).toEqual({
      name: "a.md",
      source: "# hello",
      updatedAt: 1,
    });
  });

  it("returns null when nothing is stored", () => {
    expect(readDoc(memoryStorage() as never)).toBeNull();
  });

  it("clears the saved document", () => {
    const storage = memoryStorage();
    writeDoc({ name: "a.md", source: "# hello", updatedAt: 1 }, storage as never);
    clearDoc(storage as never);
    expect(readDoc(storage as never)).toBeNull();
  });
});
