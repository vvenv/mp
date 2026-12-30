export {
  inlineRuns,
  inlineToText,
  type InlineRun,
} from "./inline";

export {
  escapeAttr,
  escapeHtml,
  escapeXml,
  htmlToPlain,
} from "./html-util";

export { createSlugger, slugify } from "./slug";

export {
  md,
  renderInline,
  renderMarkdown,
  type RenderResult,
  type TocEntry,
} from "./render";

export {
  parseBlocks,
  type DocBlock,
  type ListEntry,
} from "./blocks";

export {
  buildDocx,
  DOCX_MIME,
  type DocxOptions,
} from "./docx";

export { zipStore, type Bytes, type ZipEntry } from "./zip";

export { documentCss, printRules, type DocCssOptions } from "./doc-css";

export {
  documentTitle,
  escapeScriptText,
  footerHtml,
  tocHtml,
  type DocumentMeta,
} from "./document";

export { buildHtmlDocument, type HtmlExportOptions } from "./export-html";

export {
  clearDoc,
  DEFAULT_PREFS,
  FONT_PRESETS,
  FONT_STACKS,
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
  normalizeFontId,
  normalizeFontSize,
  normalizePrefs,
  normalizeThemeId,
  normalizeViewMode,
  readDoc,
  readPrefs,
  resolveTheme,
  fontStack,
  safeStorage,
  THEME_PRESETS,
  VIEW_PRESETS,
  writeDoc,
  writePrefs,
  type FontId,
  type Prefs,
  type StoredDoc,
  type ThemeId,
  type ViewMode,
} from "./prefs";

export { SAMPLE_NAME, SAMPLE_SOURCE } from "./sample";
