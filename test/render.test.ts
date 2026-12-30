import { describe, expect, it } from "vitest";
import { renderMarkdown } from "../src/core/render";
import { createSlugger, slugify } from "../src/core/slug";

describe("slugify", () => {
  it("keeps CJK letters", () => {
    expect(slugify("第一章 开始")).toBe("第一章-开始");
  });

  it("drops punctuation", () => {
    expect(slugify("Hello, World!")).toBe("hello-world");
  });

  it("falls back to a usable slug", () => {
    expect(slugify("!!!")).toBe("section");
    expect(slugify("")).toBe("section");
  });
});

describe("createSlugger", () => {
  it("deduplicates repeated headings", () => {
    const slugger = createSlugger();
    expect(slugger("Intro")).toBe("intro");
    expect(slugger("Intro")).toBe("intro-2");
    expect(slugger("Intro")).toBe("intro-3");
    expect(slugger("Other")).toBe("other");
  });
});

describe("renderMarkdown", () => {
  it("renders a heading with an anchor and collects the outline", () => {
    const { html, toc } = renderMarkdown("# 标题\n\n正文");
    expect(html).toContain('<h1 id="标题">标题</h1>');
    expect(toc).toEqual([{ depth: 1, title: "标题", id: "标题", line: 1 }]);
  });

  it("records the source line of every heading", () => {
    const source = ["引言", "", "## 第一章", "", "正文", "", "### 小节", "", "## 第二章"].join("\n");
    const { toc } = renderMarkdown(source);
    expect(toc.map((entry) => entry.line)).toEqual([3, 7, 9]);
  });

  it("tracks repeated headings to their own line", () => {
    const source = ["# A", "", "内容", "", "# A"].join("\n");
    const { toc } = renderMarkdown(source);
    expect(toc.map((entry) => entry.line)).toEqual([1, 5]);
  });

  it("gives duplicate headings unique anchors", () => {
    const { html, toc } = renderMarkdown("# Intro\n\n# Intro");
    expect(html).toContain('id="intro"');
    expect(html).toContain('id="intro-2"');
    expect(toc.map((entry) => entry.id)).toEqual(["intro", "intro-2"]);
  });

  it("renders GFM tables", () => {
    const { html } = renderMarkdown("| a | b |\n| --- | --- |\n| 1 | 2 |");
    expect(html).toContain("<table>");
    expect(html).toContain("<th>a</th>");
    expect(html).toContain("<td>1</td>");
  });

  it("renders fenced code with a language label", () => {
    const { html } = renderMarkdown("```js\nconst a = 1;\n```");
    expect(html).toContain('class="code-block"');
    expect(html).toContain('data-lang="js"');
    expect(html).toContain("const a = 1;");
  });

  it("escapes HTML inside code blocks", () => {
    const { html } = renderMarkdown("```\n<script>alert(1)</script>\n```");
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("opens external links in a new tab", () => {
    const { html } = renderMarkdown("[站点](https://example.com)");
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it("keeps relative links in the same tab", () => {
    const { html } = renderMarkdown("[站内](./other.md)");
    expect(html).not.toContain('target="_blank"');
  });

  it("collects nested headings in document order", () => {
    const { toc } = renderMarkdown("# A\n\n## B\n\n### C\n\n## D");
    expect(toc.map((entry) => entry.depth)).toEqual([1, 2, 3, 2]);
    expect(toc.map((entry) => entry.title)).toEqual(["A", "B", "C", "D"]);
  });

  it("renders task lists", () => {
    const { html } = renderMarkdown("- [x] done\n- [ ] todo");
    expect(html).toContain('type="checkbox"');
  });

  it("handles an empty document", () => {
    const { html, toc } = renderMarkdown("");
    expect(html.trim()).toBe("");
    expect(toc).toEqual([]);
  });
});
