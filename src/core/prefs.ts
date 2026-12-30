/** User preferences and the locally auto-saved document. */

export const PREFS_KEY = "mp.wenfu.dev/prefs";
export const DOC_KEY = "mp.wenfu.dev/document";

export type ThemeId = "system" | "light" | "dark";
export type FontId = "system" | "serif" | "sans" | "mono";
export type ViewMode = "edit" | "preview" | "split";

export interface Prefs {
  theme: ThemeId;
  font: FontId;
  /** Preview body font size in px. */
  fontSize: number;
  view: ViewMode;
  sidebar: boolean;
  scrollSync: boolean;
}

export const DEFAULT_PREFS: Prefs = {
  theme: "system",
  font: "system",
  fontSize: 16,
  view: "split",
  sidebar: true,
  scrollSync: true,
};

export const THEME_PRESETS: { id: ThemeId; label: string }[] = [
  { id: "system", label: "跟随系统" },
  { id: "light", label: "浅色" },
  { id: "dark", label: "深色" },
];

export const FONT_PRESETS: { id: FontId; label: string }[] = [
  { id: "system", label: "系统默认" },
  { id: "serif", label: "衬线" },
  { id: "sans", label: "黑体" },
  { id: "mono", label: "等宽" },
];

export const VIEW_PRESETS: { id: ViewMode; label: string }[] = [
  { id: "edit", label: "编辑" },
  { id: "split", label: "分栏" },
  { id: "preview", label: "预览" },
];

export const FONT_STACKS: Record<FontId, string> = {
  system:
    'system-ui, -apple-system, "Segoe UI", Roboto, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif',
  serif:
    '"Songti SC", "STSongti-SC-Regular", "Noto Serif SC", Georgia, "Times New Roman", serif',
  sans:
    '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
};

export const MIN_FONT_SIZE = 12;
export const MAX_FONT_SIZE = 24;

export function normalizeThemeId(value: unknown): ThemeId {
  return value === "light" || value === "dark" || value === "system" ? value : "system";
}

export function normalizeFontId(value: unknown): FontId {
  return value === "serif" || value === "sans" || value === "mono" || value === "system"
    ? value
    : "system";
}

export function normalizeViewMode(value: unknown): ViewMode {
  return value === "edit" || value === "preview" || value === "split" ? value : "split";
}

export function normalizeFontSize(value: unknown): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return DEFAULT_PREFS.fontSize;
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(num)));
}

export function normalizePrefs(value: unknown): Prefs {
  const raw = (value ?? {}) as Partial<Prefs>;
  return {
    theme: normalizeThemeId(raw.theme),
    font: normalizeFontId(raw.font),
    fontSize: normalizeFontSize(raw.fontSize),
    view: normalizeViewMode(raw.view),
    sidebar: raw.sidebar !== false,
    scrollSync: raw.scrollSync !== false,
  };
}

/** Resolve a theme preference to a concrete scheme. */
export function resolveTheme(theme: ThemeId, prefersDark: boolean): "light" | "dark" {
  if (theme === "light" || theme === "dark") return theme;
  return prefersDark ? "dark" : "light";
}

export function fontStack(font: FontId): string {
  return FONT_STACKS[normalizeFontId(font)];
}

export function readPrefs(storage: Storage | null = safeStorage()): Prefs {
  try {
    const raw = storage?.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    return normalizePrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function writePrefs(prefs: Prefs, storage: Storage | null = safeStorage()): boolean {
  try {
    storage?.setItem(PREFS_KEY, JSON.stringify(normalizePrefs(prefs)));
    return true;
  } catch {
    return false;
  }
}

export interface StoredDoc {
  name: string;
  source: string;
  updatedAt: number;
}

/** Read the auto-saved document from localStorage. */
export function readDoc(storage: Storage | null = safeStorage()): StoredDoc | null {
  try {
    const raw = storage?.getItem(DOC_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDoc>;
    if (typeof parsed.source !== "string") return null;
    return {
      name: typeof parsed.name === "string" && parsed.name ? parsed.name : "document.md",
      source: parsed.source,
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0,
    };
  } catch {
    return null;
  }
}

export function writeDoc(
  doc: StoredDoc,
  storage: Storage | null = safeStorage(),
): boolean {
  try {
    storage?.setItem(
      DOC_KEY,
      JSON.stringify({
        name: doc.name || "document.md",
        source: doc.source ?? "",
        updatedAt: doc.updatedAt ?? Date.now(),
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export function clearDoc(storage: Storage | null = safeStorage()): boolean {
  try {
    storage?.removeItem(DOC_KEY);
    return true;
  } catch {
    return false;
  }
}

/** localStorage throws in private-mode / sandboxed frames — degrade gracefully. */
export function safeStorage(): Storage | null {
  try {
    const probe = "__mp_probe__";
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return null;
  }
}
