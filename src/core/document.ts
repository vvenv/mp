/** Shared building blocks for generated documents. */
import type { TocEntry } from "./render";

export interface DocumentMeta {
  title: string;
  generatedAt: Date;
}

/** Escape text for embedding inside a <script type="text/plain"> block. */
export function escapeScriptText(text: string): string {
  return String(text ?? "").replace(/</g, "\\u003c");
}

/** Prefer the first level-1 heading as the document title. */
export function documentTitle(toc: TocEntry[], fallback: string): string {
  const h1 = toc.find((entry) => entry.depth === 1);
  const first = h1 ?? toc[0];
  return (first?.title || fallback || "Markdown 文档").trim();
}

/** Render the table of contents block. */
export function tocHtml(toc: TocEntry[]): string {
  if (!toc.length) return "";
  const items = toc
    .map((entry) => {
      const level = Math.min(6, Math.max(1, entry.depth));
      return (
        '<li class="lv' + level + '"><a href="#' + entry.id + '">' + escapeText(entry.title) + "</a></li>"
      );
    })
    .join("");
  return (
    '<nav class="doc-toc"><div class="doc-toc-title">目录</div><ol>' + items + "</ol></nav>"
  );
}

function escapeText(text: string): string {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Render the trailing footer of a generated document. */
export function footerHtml(meta: DocumentMeta): string {
  const date = meta.generatedAt.toISOString().slice(0, 10);
  return (
    '<footer class="doc-footer"><div>' + escapeText(meta.title) + "</div>" +
    "<div>由 mp 生成 · " + date + "</div></footer>"
  );
}
