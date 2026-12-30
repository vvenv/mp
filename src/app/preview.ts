/** Live preview rendering, outline and status bar. */
import DOMPurify from "dompurify";
import { renderMarkdown, type TocEntry } from "../core";
import { app } from "./state";
import { animateScrollTop, cancelScrollAnimation } from "./scroll";

const SANITIZE_OPTIONS = {
  USE_PROFILES: { html: true },
  ADD_ATTR: ["target", "rel", "id"],
};

let renderTimer = 0;
/** Timestamp until which editor→preview scroll sync is ignored. */
let syncSuppressedUntil = 0;
/** Duration of the scroll animation, in ms. */
const SCROLL_ANIMATION_MS = 320;

/** Render the Markdown source into the preview pane. */
export function renderPreview(source: string): TocEntry[] {
  const { html, toc } = renderMarkdown(source);
  app.els.preview.innerHTML = DOMPurify.sanitize(html, SANITIZE_OPTIONS);
  app.toc = toc;
  return toc;
}

/** Rebuild the sidebar outline from the collected headings. */
export function renderOutline(toc: TocEntry[]): void {
  const outline = app.els.outline;
  outline.textContent = "";
  app.els.outlineCount.textContent = toc.length ? String(toc.length) : "";
  for (const entry of toc) {
    const link = document.createElement("a");
    link.href = "#" + entry.id;
    link.className = "lv" + Math.min(6, Math.max(1, entry.depth));
    link.textContent = entry.title || "(无标题)";
    link.dataset.id = entry.id;
    outline.appendChild(link);
  }
}

/** Build the table of contents that is only shown on paper. */
export function renderPrintToc(toc: TocEntry[]): void {
  const nav = app.els.printToc;
  nav.textContent = "";
  if (!toc.length) return;
  const heading = document.createElement("div");
  heading.className = "doc-toc-title";
  heading.textContent = "目录";
  nav.appendChild(heading);
  const list = document.createElement("ol");
  for (const entry of toc) {
    const item = document.createElement("li");
    item.className = "lv" + Math.min(6, Math.max(1, entry.depth));
    item.textContent = entry.title || "(无标题)";
    list.appendChild(item);
  }
  nav.appendChild(list);
}

/** Build the footer that is only shown on paper. */
export function renderPrintFooter(title: string, date: Date): void {
  app.els.printFooter.textContent =
    title + " · 由 mp 生成 · " + date.toISOString().slice(0, 10);
}

/** Update the counters in the status bar. */
export function updateStats(source: string, toc: TocEntry[]): void {
  const text = source ?? "";
  const chars = text.replace(/\s/g, "").length;
  const lines = text ? text.split("\n").length : 0;
  // Count the rendered tables — the preview DOM is the source of truth.
  const tables = app.els.preview.querySelectorAll("table").length;
  app.els.statChars.textContent = chars + " 字";
  app.els.statLines.textContent = lines + " 行";
  app.els.statHeadings.textContent = toc.length + " 标题";
  app.els.statTables.textContent = tables + " 表格";
}

/** Re-render everything that depends on the editor content. */
export function renderNow(): void {
  const source = app.els.editor.value;
  const toc = renderPreview(source);
  renderOutline(toc);
  renderPrintToc(toc);
  updateStats(source, toc);
}

/** Debounced re-render — keeps typing smooth on long documents. */
export function scheduleRender(delay = 120): void {
  window.clearTimeout(renderTimer);
  renderTimer = window.setTimeout(() => {
    renderNow();
  }, delay);
}

/** Scroll the preview to a heading anchor and the editor to its source line. */
export function scrollToHeading(id: string): void {
  const target = app.els.preview.querySelector('[id="' + cssEscape(id) + '"]');
  if (target) {
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    highlightOutline(id);
  }
  const entry = app.toc.find((item) => item.id === id);
  if (entry) scrollEditorToLine(entry.line);
}

/** Bring a source line into view in the editor, with the same easing as the preview. */
export function scrollEditorToLine(line: number): void {
  if (!line) return;
  const editor = app.els.editor;
  const styles = window.getComputedStyle(editor);
  const lineHeight = parseFloat(styles.lineHeight) || 22;
  const paddingTop = parseFloat(styles.paddingTop) || 0;
  // Park the line about a quarter down the viewport.
  const target = paddingTop + (line - 1) * lineHeight - editor.clientHeight * 0.25;
  suppressScrollSync(SCROLL_ANIMATION_MS + 120);
  animateScrollTop(editor, target);
}

/**
 * Stop the editor→preview scroll sync for a moment, so a programmatic scroll
 * in one pane does not drag the other one along.
 */
export function suppressScrollSync(duration = 400): void {
  syncSuppressedUntil = Date.now() + duration;
}

function highlightOutline(id: string): void {
  const links = app.els.outline.querySelectorAll("a");
  links.forEach((link) => {
    link.classList.toggle("active", (link as HTMLElement).dataset.id === id);
  });
}

function cssEscape(value: string): string {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") return CSS.escape(value);
  return value.replace(/([^\w-])/g, "\\$1");
}

/** Wire outline clicks and keep the preview and editor scrolling in step. */
export function installPreviewEvents(): void {
  // Any manual interaction cancels a running scroll animation.
  const cancel = () => cancelScrollAnimation();
  app.els.editor.addEventListener("wheel", cancel, { passive: true });
  app.els.editor.addEventListener("touchstart", cancel, { passive: true });
  app.els.editor.addEventListener("pointerdown", cancel);
  app.els.editor.addEventListener("keydown", cancel);

  app.els.outline.addEventListener("click", (event) => {
    const link = (event.target as HTMLElement).closest("a");
    if (!link) return;
    event.preventDefault();
    const id = link.dataset.id;
    if (id) scrollToHeading(id);
  });

  let locked = false;
  app.els.editor.addEventListener("scroll", () => {
    if (!app.prefs.scrollSync || locked || Date.now() < syncSuppressedUntil) return;
    locked = true;
    const editor = app.els.editor;
    const pane = app.els.previewPane;
    const max = editor.scrollHeight - editor.clientHeight;
    const ratio = max > 0 ? editor.scrollTop / max : 0;
    pane.scrollTop = ratio * (pane.scrollHeight - pane.clientHeight);
    window.requestAnimationFrame(() => {
      locked = false;
    });
  });
}
