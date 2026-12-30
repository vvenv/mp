/** Markdown → HTML with heading anchors, TOC collection and print-friendly markup. */
import { Marked, type Tokens } from "marked";
import { escapeAttr, escapeHtml } from "./html-util";
import { inlineToText } from "./inline";
import { createSlugger, slugify } from "./slug";

export interface TocEntry {
  /** 1–6 */
  depth: number;
  title: string;
  /** Anchor id, unique inside one document. */
  id: string;
  /** 1-based line of the heading in the source; 0 when it cannot be located. */
  line: number;
}

export interface RenderResult {
  html: string;
  toc: TocEntry[];
}

/** Shared marked instance — GFM tables, task lists and strikethrough on. */
export const md = new Marked({ gfm: true, breaks: false });

/** Per-render state. Rendering is synchronous, so a module-level slot is safe. */
let activeSlugger: ((text: string) => string) | null = null;
let activeToc: TocEntry[] | null = null;
let activeLineOf: ((raw: string) => number) | null = null;

function isExternal(href: string): boolean {
  return /^(?:https?:)?\/\//i.test(href);
}

md.use({
  renderer: {
    heading(token: Tokens.Heading): string {
      const title = inlineToText(token.tokens);
      const id = activeSlugger ? activeSlugger(title) : slugify(title);
      const line = activeLineOf ? activeLineOf(token.raw) : 0;
      activeToc?.push({ depth: token.depth, title, id, line });
      const inner = this.parser.parseInline(token.tokens);
      return `<h${token.depth} id="${escapeAttr(id)}">${inner}</h${token.depth}>\n`;
    },
    code(token: Tokens.Code): string {
      const lang = (token.lang || "").split(/\s+/)[0] || "";
      const label = lang ? `<span class="code-lang">${escapeHtml(lang)}</span>` : "";
      const attr = lang ? ` data-lang="${escapeAttr(lang)}"` : "";
      return `<pre class="code-block"${attr}>${label}<code>${escapeHtml(token.text)}</code></pre>\n`;
    },
    link(token: Tokens.Link): string {
      const href = token.href || "";
      const title = token.title ? ` title="${escapeAttr(token.title)}"` : "";
      const outer = isExternal(href) ? ' target="_blank" rel="noopener noreferrer"' : "";
      const inner = this.parser.parseInline(token.tokens);
      return `<a href="${escapeAttr(href)}"${title}${outer}>${inner}</a>`;
    },
    image(token: Tokens.Image): string {
      const title = token.title ? ` title="${escapeAttr(token.title)}"` : "";
      const alt = escapeAttr(token.text || "");
      return `<img src="${escapeAttr(token.href || "")}" alt="${alt}"${title} loading="lazy" />`;
    },
    table(token: Tokens.Table): string {
      const head = token.header
        .map((cell, i) => {
          const align = token.align[i];
          const style = align ? ` style="text-align:${align}"` : "";
          return `<th${style}>${this.parser.parseInline(cell.tokens)}</th>`;
        })
        .join("");
      const body = token.rows
        .map(
          (row) =>
            `<tr>${row
              .map((cell, i) => {
                const align = token.align[i];
                const style = align ? ` style="text-align:${align}"` : "";
                return `<td${style}>${this.parser.parseInline(cell.tokens)}</td>`;
              })
              .join("")}</tr>`,
        )
        .join("\n");
      return `<div class="table-wrap"><table>\n<thead><tr>${head}</tr></thead>\n<tbody>\n${body}\n</tbody>\n</table></div>\n`;
    },
  },
});

/** Byte offsets where each source line starts. */
function buildLineStarts(source: string): number[] {
  const starts = [0];
  for (let i = 0; i < source.length; i++) {
    if (source.charCodeAt(i) === 10) starts.push(i + 1);
  }
  return starts;
}

/** Binary search for the 1-based line holding a character offset. */
function lineAt(starts: number[], index: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= index) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

/** Render Markdown to HTML and collect the heading outline in one pass. */
export function renderMarkdown(source: string): RenderResult {
  const text = source ?? "";
  const slugger = createSlugger();
  const toc: TocEntry[] = [];
  const starts = buildLineStarts(text);
  let cursor = 0;

  activeSlugger = slugger;
  activeToc = toc;
  activeLineOf = (raw: string) => {
    if (!raw) return 0;
    const index = text.indexOf(raw, cursor);
    if (index < 0) return 0;
    cursor = index + raw.length;
    return lineAt(starts, index);
  };

  let html: string;
  try {
    html = md.parse(text, { async: false }) as string;
  } finally {
    activeSlugger = null;
    activeToc = null;
    activeLineOf = null;
  }
  return { html, toc };
}

/** Render a single inline fragment. */
export function renderInline(source: string): string {
  return md.parseInline(source ?? "") as string;
}
