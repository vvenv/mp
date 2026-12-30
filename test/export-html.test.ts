import { describe, expect, it } from "vitest";
import { buildHtmlDocument } from "../src/core/export-html";
import { printRules } from "../src/core/doc-css";

const SOURCE = [
  "# 报告",
  "",
  "正文段落。",
  "",
  "| 名称 | 数量 |",
  "| --- | --- |",
  "| 苹果 | 3 |",
  "",
].join("\n");

describe("buildHtmlDocument", () => {
  const html = buildHtmlDocument(SOURCE, {
    title: "报告",
    includeToc: true,
    includeSource: true,
    generatedAt: new Date("2026-01-02T03:04:05Z"),
  });

  it("is a complete standalone document", () => {
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).toContain("<title>报告</title>");
    expect(html.trimEnd().endsWith("</html>")).toBe(true);
  });

  it("embeds the stylesheet inline", () => {
    expect(html).toContain("<style>");
    expect(html).not.toContain("<link rel=\"stylesheet\"");
  });

  it("includes the rendered content", () => {
    expect(html).toContain("<h1 id=\"报告\">报告</h1>");
    expect(html).toContain("<td>苹果</td>");
  });

  it("includes a table of contents", () => {
    expect(html).toContain("doc-toc");
    expect(html).toContain('href="#报告"');
  });

  it("omits the table of contents when disabled", () => {
    const plain = buildHtmlDocument(SOURCE, {
      title: "报告",
      includeToc: false,
      includeSource: false,
    });
    expect(plain).not.toContain('<nav class="doc-toc"');
  });

  it("embeds the source in a plain-text script block", () => {
    expect(html).toContain('id="mp-source"');
    expect(html).toContain("正文段落。");
  });

  it("escapes angle brackets in the embedded source", () => {
    const risky = buildHtmlDocument("a < b && c", {
      title: "x",
      includeToc: false,
      includeSource: true,
    });
    expect(risky).not.toContain("a < b");
  });

  it("embeds print rules so the export can be printed directly", () => {
    expect(html).toContain("size: A4 portrait");
    expect(html).toContain("@page {");
    expect(html).toContain("break-after: avoid");
  });
});

describe("printRules", () => {
  const css = printRules();

  it("sets A4 page geometry with a margin", () => {
    expect(css).toContain("size: A4 portrait");
    expect(css).toContain("margin: 18mm");
  });

  it("numbers the pages", () => {
    expect(css).toContain("counter(page)");
    expect(css).toContain("@bottom-center");
  });

  it("keeps headings and tables from splitting across pages", () => {
    expect(css).toContain("break-after: avoid");
    expect(css).toContain("break-inside: avoid");
    expect(css).toContain("table-header-group");
  });
});
