/** Stylesheet for generated documents (the standalone HTML export). */

export interface DocCssOptions {
  fontFamily: string;
  /** Body font size in px. */
  fontSize: number;
  lineHeight: number;
  colorScheme: "light" | "dark";
}

const LIGHT = {
  fg: "#1f2328",
  muted: "#59636e",
  faint: "#8b949e",
  bg: "#ffffff",
  surface: "#f6f8fa",
  border: "#d0d7de",
  link: "#0969da",
  codeBg: "#f6f8fa",
  rowAlt: "#fafbfc",
  rule: "#d8dee4",
  shadow: "rgba(31, 35, 40, 0.08)",
};

const DARK = {
  fg: "#e6edf3",
  muted: "#9198a1",
  faint: "#6e7681",
  bg: "#0d1117",
  surface: "#161b22",
  border: "#30363d",
  link: "#4493f8",
  codeBg: "#161b22",
  rowAlt: "#12181f",
  rule: "#30363d",
  shadow: "rgba(1, 4, 9, 0.5)",
};

function palette(scheme: "light" | "dark") {
  return scheme === "dark" ? DARK : LIGHT;
}

function tokens(scheme: "light" | "dark"): string {
  const c = palette(scheme);
  return [
    "--doc-fg: " + c.fg + ";",
    "--doc-muted: " + c.muted + ";",
    "--doc-faint: " + c.faint + ";",
    "--doc-bg: " + c.bg + ";",
    "--doc-surface: " + c.surface + ";",
    "--doc-border: " + c.border + ";",
    "--doc-link: " + c.link + ";",
    "--doc-code-bg: " + c.codeBg + ";",
    "--doc-row-alt: " + c.rowAlt + ";",
    "--doc-rule: " + c.rule + ";",
    "--doc-shadow: " + c.shadow + ";",
  ].join("\n  ");
}

/** Rules shared by the exported HTML page and the print layout. */
function sharedRules(): string {
  return [
    "* { box-sizing: border-box; }",
    "html { -webkit-text-size-adjust: 100%; }",
    "body {",
    "  margin: 0;",
    "  padding: 0;",
    "  color: var(--doc-fg);",
    "  background: var(--doc-bg);",
    "  font-family: var(--doc-font);",
    "  overflow-wrap: break-word;",
    "}",
    "a { color: var(--doc-link); text-decoration: underline; }",
    "h1, h2, h3, h4, h5, h6 {",
    "  margin: 1.9em 0 0.6em;",
    "  font-weight: 650;",
    "  line-height: 1.3;",
    "  letter-spacing: -0.01em;",
    "}",
    "h1 { font-size: 1.9em; margin-top: 0; }",
    "h2 { font-size: 1.45em; }",
    "h3 { font-size: 1.2em; }",
    "h4 { font-size: 1.05em; }",
    "h5, h6 { font-size: 1em; color: var(--doc-muted); }",
    "p { margin: 0 0 1.05em; }",
    "ul, ol { margin: 0 0 1.05em; padding-left: 1.6em; }",
    "li { margin: 0.22em 0; }",
    "li > ul, li > ol { margin: 0.22em 0; }",
    "li > p { margin: 0 0 0.4em; }",
    "blockquote {",
    "  margin: 1.2em 0;",
    "  padding: 0.1em 0 0.1em 1.1em;",
    "  border-left: 3px solid var(--doc-border);",
    "  color: var(--doc-muted);",
    "}",
    "blockquote > :last-child { margin-bottom: 0; }",
    "code {",
    "  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, \"Liberation Mono\", monospace;",
    "  font-size: 0.88em;",
    "  background: var(--doc-code-bg);",
    "  padding: 0.16em 0.38em;",
    "  border-radius: 4px;",
    "}",
    "pre.code-block {",
    "  position: relative;",
    "  margin: 0 0 1.2em;",
    "  padding: 0.95em 1.05em;",
    "  background: var(--doc-code-bg);",
    "  border: 1px solid var(--doc-border);",
    "  border-radius: 8px;",
    "  overflow-x: auto;",
    "  line-height: 1.55;",
    "}",
    "pre.code-block code {",
    "  background: none;",
    "  padding: 0;",
    "  border-radius: 0;",
    "  font-size: 0.86em;",
    "  white-space: pre;",
    "}",
    ".code-lang {",
    "  position: absolute;",
    "  top: 0.35em;",
    "  right: 0.6em;",
    "  font-size: 0.72em;",
    "  color: var(--doc-faint);",
    "  font-family: var(--doc-font);",
    "  letter-spacing: 0.04em;",
    "}",
    ".table-wrap { overflow-x: auto; margin: 0 0 1.2em; }",
    "table {",
    "  border-collapse: collapse;",
    "  width: 100%;",
    "  font-size: 0.94em;",
    "}",
    "th, td {",
    "  border: 1px solid var(--doc-border);",
    "  padding: 0.45em 0.7em;",
    "  text-align: left;",
    "  vertical-align: top;",
    "}",
    "th { background: var(--doc-surface); font-weight: 650; }",
    "tbody tr:nth-child(even) td { background: var(--doc-row-alt); }",
    "img { max-width: 100%; height: auto; }",
    "hr { border: 0; border-top: 1px solid var(--doc-rule); margin: 2em 0; }",
    ".task-list-item { list-style: none; margin-left: -1.35em; }",
    ".task-list-item input { margin-right: 0.45em; }",
    ".doc-toc {",
    "  margin: 0 0 2.2em;",
    "  padding: 1em 1.2em;",
    "  background: var(--doc-surface);",
    "  border: 1px solid var(--doc-border);",
    "  border-radius: 8px;",
    "}",
    ".doc-toc-title { margin: 0 0 0.55em; font-size: 0.95em; font-weight: 650; }",
    ".doc-toc ol { list-style: none; margin: 0; padding: 0; }",
    ".doc-toc li { margin: 0.16em 0; }",
    ".doc-toc a { color: inherit; text-decoration: none; }",
    ".doc-toc a:hover { text-decoration: underline; }",
    ".doc-toc .lv2 { padding-left: 1.2em; }",
    ".doc-toc .lv3 { padding-left: 2.4em; }",
    ".doc-toc .lv4 { padding-left: 3.6em; }",
    ".doc-toc .lv5 { padding-left: 4.8em; }",
    ".doc-toc .lv6 { padding-left: 6em; }",
    ".doc-footer {",
    "  margin-top: 3em;",
    "  padding-top: 1em;",
    "  border-top: 1px solid var(--doc-rule);",
    "  color: var(--doc-faint);",
    "  font-size: 0.82em;",
    "}",
  ].join("\n");
}

/** Screen stylesheet for the standalone HTML export. */
export function documentCss(options: DocCssOptions): string {
  return [
    ":root {",
    "  color-scheme: " + options.colorScheme + ";",
    "  --doc-font: " + options.fontFamily + ";",
    "  --doc-size: " + options.fontSize + "px;",
    "  --doc-leading: " + options.lineHeight + ";",
    "  " + tokens(options.colorScheme),
    "}",
    "body { font-size: var(--doc-size); line-height: var(--doc-leading); }",
    ".doc {",
    "  max-width: 820px;",
    "  margin: 0 auto;",
    "  padding: 48px 28px 96px;",
    "}",
    "@media (max-width: 640px) { .doc { padding: 28px 18px 64px; } }",
    sharedRules(),
  ].join("\n");
}

/**
 * Print rules embedded in exported documents, so opening an exported HTML file
 * and hitting Ctrl/Cmd+P already produces a sane paginated layout.
 */
export function printRules(): string {
  return [
    "@page {",
    "  size: A4 portrait;",
    "  margin: 18mm;",
    "  @bottom-center {",
    '    content: counter(page) " / " counter(pages);',
    "    font-family: var(--doc-font);",
    "    font-size: 9pt;",
    "    color: var(--doc-faint);",
    "  }",
    "}",
    "@media print {",
    "  body { background: #fff; }",
    "  .doc { max-width: none; padding: 0; }",
    "  h1, h2, h3, h4, h5, h6 { break-after: avoid; page-break-after: avoid; }",
    "  p, li, blockquote, figure, img, pre.code-block { break-inside: avoid; page-break-inside: avoid; }",
    "  pre.code-block { white-space: pre-wrap; word-break: break-word; }",
    "  .table-wrap { overflow: visible; }",
    "  thead { display: table-header-group; }",
    "  tfoot { display: table-footer-group; }",
    "  tr { break-inside: avoid; page-break-inside: avoid; }",
    "  a { color: inherit; }",
    "  .doc-footer { break-before: avoid; page-break-before: avoid; }",
    "}",
  ].join("\n");
}
