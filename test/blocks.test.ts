import { describe, expect, it } from "vitest";
import { parseBlocks } from "../src/core/blocks";

const SOURCE = [
  "# 标题",
  "",
  "段落 **加粗** 与 `代码`。",
  "",
  "- 第一项",
  "  - 嵌套项",
  "- 第二项",
  "",
  "> 引用内容",
  "",
  "| 名称 | 数量 |",
  "| --- | ---: |",
  "| 苹果 | 3 |",
  "",
  "```js",
  "const a = 1;",
  "```",
  "",
  "---",
  "",
].join("\n");

describe("parseBlocks", () => {
  it("recognises every block kind", () => {
    const kinds = parseBlocks(SOURCE).map((block) => block.kind);
    expect(kinds).toEqual([
      "heading",
      "paragraph",
      "list",
      "quote",
      "table",
      "code",
      "rule",
    ]);
  });

  it("keeps the heading level and plain text", () => {
    const heading = parseBlocks(SOURCE)[0];
    expect(heading).toEqual({
      kind: "heading",
      depth: 1,
      text: "标题",
      runs: [{ text: "标题" }],
    });
  });

  it("strips inline markdown from paragraph text", () => {
    const paragraph = parseBlocks(SOURCE)[1];
    expect(paragraph).toMatchObject({
      kind: "paragraph",
      text: "段落 加粗 与 代码。",
    });
  });

  it("keeps the inline formatting of a paragraph", () => {
    const paragraph = parseBlocks(SOURCE)[1];
    expect(paragraph).toMatchObject({
      runs: [
        { text: "段落 " },
        { text: "加粗", bold: true },
        { text: " 与 " },
        { text: "代码", code: true },
        { text: "。" },
      ],
    });
  });

  it("flattens nested list items with their depth", () => {
    const list = parseBlocks(SOURCE)[2];
    expect(list).toMatchObject({
      kind: "list",
      ordered: false,
      items: [
        { text: "第一项", depth: 0 },
        { text: "嵌套项", depth: 1 },
        { text: "第二项", depth: 0 },
      ],
    });
  });

  it("reads table headers and rows", () => {
    const table = parseBlocks(SOURCE).find((block) => block.kind === "table");
    expect(table).toMatchObject({
      kind: "table",
      header: ["名称", "数量"],
      rows: [["苹果", "3"]],
    });
  });

  it("keeps the column alignment of a table", () => {
    const table = parseBlocks(SOURCE).find((block) => block.kind === "table");
    expect(table).toMatchObject({ align: [null, "right"] });
  });

  it("keeps code fences and their language", () => {
    const code = parseBlocks(SOURCE).find((block) => block.kind === "code");
    expect(code).toEqual({ kind: "code", lang: "js", text: "const a = 1;" });
  });

  it("marks ordered lists", () => {
    const list = parseBlocks("1. one\n2. two").find((block) => block.kind === "list");
    expect(list).toMatchObject({ ordered: true });
  });

  it("keeps the checkbox of a task list", () => {
    const list = parseBlocks("- [x] done\n- [ ] todo").find(
      (block) => block.kind === "list",
    );
    expect(list).toMatchObject({
      items: [
        { text: "[x] done" },
        { text: "[ ] todo" },
      ],
    });
  });

  it("returns an empty list for an empty document", () => {
    expect(parseBlocks("")).toEqual([]);
  });
});
