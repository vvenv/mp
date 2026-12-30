/** Standalone, self-contained HTML export of a Markdown document. */
import { documentCss, printRules, type DocCssOptions } from "./doc-css";
import { documentTitle, escapeScriptText, footerHtml, tocHtml } from "./document";
import { renderMarkdown } from "./render";

export interface HtmlExportOptions {
  /** Fallback title when the document has no heading. */
  title: string;
  includeToc: boolean;
  includeSource: boolean;
  generatedAt?: Date;
  style?: Partial<DocCssOptions>;
}

/** Build a single-file HTML document with the rendered Markdown and inline CSS. */
export function buildHtmlDocument(source: string, options: HtmlExportOptions): string {
  const { html, toc } = renderMarkdown(source);
  const title = documentTitle(toc, options.title);
  const generatedAt = options.generatedAt ?? new Date();
  const style: DocCssOptions = {
    fontFamily:
      options.style?.fontFamily ??
      'system-ui, -apple-system, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif',
    fontSize: options.style?.fontSize ?? 16,
    lineHeight: options.style?.lineHeight ?? 1.75,
    colorScheme: options.style?.colorScheme ?? "light",
  };

  const sourceBlock = options.includeSource
    ? '<script type="text/plain" id="mp-source">' + escapeScriptText(source) + "</script>"
    : "";

  return [
    "<!DOCTYPE html>",
    '<html lang="zh-CN">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    "<title>" + title + "</title>",
    '<meta name="generator" content="mp">',
    "<style>",
    documentCss(style),
    "</style>",
    "<style>",
    printRules(),
    "</style>",
    "</head>",
    "<body>",
    '<article class="doc">',
    options.includeToc ? tocHtml(toc) : "",
    html,
    footerHtml({ title, generatedAt }),
    "</article>",
    sourceBlock,
    "</body>",
    "</html>",
    "",
  ].join("\n");
}
