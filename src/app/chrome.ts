/** Toolbar chrome: theme, font, view mode, menus, toasts. */
import {
  FONT_PRESETS,
  THEME_PRESETS,
  VIEW_PRESETS,
  fontStack,
  normalizeFontSize,
  resolveTheme,
  writePrefs,
  type FontId,
  type ThemeId,
  type ViewMode,
} from "../core";
import { app } from "./state";
import { renderNow } from "./preview";

/* ---------- segmented controls ---------- */

export function setSegValue(container: HTMLElement, value: string): void {
  const buttons = Array.from(container.querySelectorAll<HTMLElement>('[role="radio"]'));
  let matched = false;
  for (const button of buttons) {
    const on = button.dataset.value === value;
    if (on) matched = true;
    button.setAttribute("aria-checked", on ? "true" : "false");
    button.tabIndex = on ? 0 : -1;
  }
  if (!matched && buttons.length) {
    buttons[0].setAttribute("aria-checked", "true");
    buttons[0].tabIndex = 0;
  }
}

export function getSegValue(container: HTMLElement, fallback: string): string {
  const active = container.querySelector<HTMLElement>('[aria-checked="true"]');
  return active?.dataset.value || fallback;
}

export interface SegOption {
  id: string;
  label: string;
}

export function buildSegments(
  container: HTMLElement,
  options: SegOption[],
  value: string,
  onChange: (id: string) => void,
): void {
  container.textContent = "";
  for (const option of options) {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("role", "radio");
    button.setAttribute("aria-checked", option.id === value ? "true" : "false");
    button.dataset.value = option.id;
    button.textContent = option.label;
    button.tabIndex = option.id === value ? 0 : -1;
    button.addEventListener("click", () => {
      setSegValue(container, option.id);
      onChange(option.id);
    });
    container.appendChild(button);
  }
}

/* ---------- toast ---------- */

let toastTimer = 0;

export function toast(message: string): void {
  const el = app.els.toastEl;
  el.textContent = message;
  el.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el.classList.remove("show");
  }, 2400);
}

/* ---------- preferences ---------- */

function persist(): void {
  writePrefs(app.prefs);
}

export function applyTheme(theme: ThemeId, announce = false): void {
  app.prefs.theme = theme;
  const prefersDark =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  const resolved = resolveTheme(theme, prefersDark);
  document.documentElement.setAttribute("data-theme", resolved);
  document.documentElement.style.colorScheme = resolved;
  const meta = app.els.themeColorMeta;
  if (meta) {
    const color = getComputedStyle(document.documentElement)
      .getPropertyValue("--bg-soft")
      .trim();
    if (color) meta.setAttribute("content", color);
  }
  app.els.themeSelect.value = theme;
  persist();
  if (announce) {
    const preset = THEME_PRESETS.find((item) => item.id === theme);
    toast("主题：" + (preset ? preset.label : theme));
  }
}

export function applyFont(font: FontId, announce = false): void {
  app.prefs.font = font;
  document.documentElement.style.setProperty("--preview-font", fontStack(font));
  app.els.fontSelect.value = font;
  persist();
  if (announce) {
    const preset = FONT_PRESETS.find((item) => item.id === font);
    toast("字体：" + (preset ? preset.label : font));
  }
}

export function applyFontSize(size: number, announce = false): void {
  const value = normalizeFontSize(size);
  app.prefs.fontSize = value;
  document.documentElement.style.setProperty("--preview-size", value + "px");
  app.els.fontSizeInput.value = String(value);
  app.els.fontSizeOutput.value = String(value);
  persist();
  if (announce) toast("字号：" + value + "px");
}

export function applyScrollSync(enabled: boolean): void {
  app.prefs.scrollSync = enabled;
  app.els.syncScrollInput.checked = enabled;
  persist();
}

export function setView(view: ViewMode, announce = false): void {
  app.prefs.view = view;
  document.body.dataset.view = view;
  document.documentElement.setAttribute("data-view", view);
  setSegValue(app.els.viewSeg, view);
  persist();
  if (announce) {
    const preset = VIEW_PRESETS.find((item) => item.id === view);
    toast("视图：" + (preset ? preset.label : view));
  }
}

export function cycleView(): void {
  const order: ViewMode[] = ["edit", "split", "preview"];
  const index = order.indexOf(app.prefs.view);
  setView(order[(index + 1) % order.length], true);
}

export function toggleSidebar(): void {
  app.prefs.sidebar = !app.prefs.sidebar;
  document.body.dataset.sidebar = app.prefs.sidebar ? "on" : "off";
  app.els.sidebarBtn.setAttribute("aria-pressed", app.prefs.sidebar ? "true" : "false");
  persist();
}

/* ---------- panels ---------- */

function closePanels(): void {
  app.els.fileMenu.classList.remove("show");
  app.els.fileMenuBtn.setAttribute("aria-expanded", "false");
  app.els.settingsPanel.classList.remove("show");
  app.els.settingsBtn.setAttribute("aria-expanded", "false");
}

function toggleFileMenu(): void {
  const open = app.els.fileMenu.classList.toggle("show");
  app.els.fileMenuBtn.setAttribute("aria-expanded", open ? "true" : "false");
  if (open) app.els.settingsPanel.classList.remove("show");
}

function toggleSettings(): void {
  const open = app.els.settingsPanel.classList.toggle("show");
  app.els.settingsBtn.setAttribute("aria-expanded", open ? "true" : "false");
  if (open) app.els.fileMenu.classList.remove("show");
}

/** Populate the chrome and wire every control. */
export function installChrome(): void {
  app.els.themeSelect.textContent = "";
  for (const preset of THEME_PRESETS) {
    const option = document.createElement("option");
    option.value = preset.id;
    option.textContent = preset.label;
    app.els.themeSelect.appendChild(option);
  }
  app.els.fontSelect.textContent = "";
  for (const preset of FONT_PRESETS) {
    const option = document.createElement("option");
    option.value = preset.id;
    option.textContent = preset.label;
    app.els.fontSelect.appendChild(option);
  }

  buildSegments(app.els.viewSeg, VIEW_PRESETS, app.prefs.view, (id) => {
    setView(id as ViewMode, true);
  });

  applyTheme(app.prefs.theme);
  applyFont(app.prefs.font);
  applyFontSize(app.prefs.fontSize);
  applyScrollSync(app.prefs.scrollSync);
  document.body.dataset.sidebar = app.prefs.sidebar ? "on" : "off";
  app.els.sidebarBtn.setAttribute("aria-pressed", app.prefs.sidebar ? "true" : "false");
  document.body.dataset.view = app.prefs.view;

  app.els.themeSelect.addEventListener("change", () => {
    applyTheme(app.els.themeSelect.value as ThemeId, true);
  });
  app.els.fontSelect.addEventListener("change", () => {
    applyFont(app.els.fontSelect.value as FontId, true);
  });
  app.els.fontSizeInput.addEventListener("input", () => {
    applyFontSize(Number(app.els.fontSizeInput.value));
  });
  app.els.syncScrollInput.addEventListener("change", () => {
    applyScrollSync(app.els.syncScrollInput.checked);
  });
  app.els.sidebarBtn.addEventListener("click", () => toggleSidebar());

  app.els.fileMenuBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    toggleFileMenu();
  });
  app.els.settingsBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    toggleSettings();
  });

  document.addEventListener("click", (event) => {
    const target = event.target as Node;
    if (
      !app.els.fileMenu.contains(target) &&
      !app.els.fileMenuBtn.contains(target) &&
      !app.els.settingsPanel.contains(target) &&
      !app.els.settingsBtn.contains(target)
    ) {
      closePanels();
    }
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closePanels();
  });

  if (typeof window.matchMedia === "function") {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (app.prefs.theme === "system") applyTheme("system");
    };
    if (typeof query.addEventListener === "function") query.addEventListener("change", onChange);
    else if (typeof query.addListener === "function") query.addListener(onChange);
  }

  // Keep the preview in step with theme-only changes.
  renderNow();
}
