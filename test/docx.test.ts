import { describe, expect, it } from "vitest";
import { parseBlocks } from "../src/core/blocks";
import { buildDocx } from "../src/core/docx";

/** Read back a STORE-only ZIP archive. */
function readZip(bytes: Uint8Array): Map<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entries = new Map<string, string>();
  let offset = 0;
  while (offset + 30 <= bytes.length) {
    if (view.getUint32(offset, true) !== 0x04034b50) break;
    const method = view.getUint16(offset + 8, true);
    const size = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const name = new TextDecoder().decode(bytes.subarray(offset + 30, offset + 30 + nameLen));
    const start = offset + 30 + nameLen + extraLen;
    if (method !== 0) throw new Error("unexpected compression method " + method);
    entries.set(name, new TextDecoder().decode(bytes.subarray(start, start + size)));
    offset = start + size;
  }
  return entries;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const SOURCE = [
  "# 标题",
  "",
  "## 二级标题",
  "",
  "段落 **加粗** 与 `代码`，还有 [链接](https://example.com)。",
  "",
  "- 第一项",
  "  - 嵌套项",
  "",
  "1. 有序一",
  "2. 有序二",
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

describe("buildDocx", () => {
  const bytes = buildDocx(parseBlocks(SOURCE), {
    title: "测试文档",
    creator: "mp",
    timestamp: "2026-01-01T00:00:00Z",
  });
  const entries = readZip(bytes);
  const document = entries.get("word/document.xml") ?? "";

  it("produces a ZIP archive with the expected parts", () => {
    expect([...entries.keys()]).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "docProps/core.xml",
      "docProps/app.xml",
      "word/document.xml",
      "word/_rels/document.xml.rels",
      "word/styles.xml",
      "word/numbering.xml",
      "word/footer1.xml",
    ]);
  });

  it("writes a valid end-of-central-directory record", () => {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const eocd = bytes.length - 22;
    expect(view.getUint32(eocd, true)).toBe(0x06054b50);
    expect(view.getUint16(eocd + 8, true)).toBe(9);
    expect(view.getUint16(eocd + 10, true)).toBe(9);
  });

  it("checksums every entry with CRC-32", () => {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 0;
    let checked = 0;
    while (offset + 30 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
      const crc = view.getUint32(offset + 14, true);
      const size = view.getUint32(offset + 18, true);
      const nameLen = view.getUint16(offset + 26, true);
      const extraLen = view.getUint16(offset + 28, true);
      const start = offset + 30 + nameLen + extraLen;
      expect(crc32(bytes.subarray(start, start + size))).toBe(crc);
      offset = start + size;
      checked += 1;
    }
    expect(checked).toBe(9);
  });

  it("declares every part in the content types", () => {
    const types = entries.get("[Content_Types].xml") ?? "";
    expect(types).toContain("wordprocessingml.document.main+xml");
    expect(types).toContain("/word/styles.xml");
    expect(types).toContain("/word/numbering.xml");
    expect(types).toContain("/word/footer1.xml");
    expect(types).toContain("/docProps/core.xml");
  });

  it("maps headings to the built-in heading styles", () => {
    expect(document).toContain('<w:pStyle w:val="Heading1"/>');
    expect(document).toContain('<w:pStyle w:val="Heading2"/>');
    expect(document).toContain("标题");
  });

  it("links the table of contents to heading bookmarks", () => {
    expect(document).toContain('<w:pStyle w:val="TocTitle"/>');
    expect(document).toContain('<w:hyperlink w:anchor="_Toc000001"');
    expect(document).toContain('<w:bookmarkStart w:id="1" w:name="_Toc000001"/>');
  });

  it("keeps the inline formatting", () => {
    expect(document).toContain("<w:b/>");
    expect(document).toContain('<w:rStyle w:val="CodeChar"/>');
  });

  it("declares external links as relationships", () => {
    const rels = entries.get("word/_rels/document.xml.rels") ?? "";
    expect(document).toContain("<w:hyperlink r:id=");
    expect(rels).toContain('Target="https://example.com"');
    expect(rels).toContain('TargetMode="External"');
  });

  it("resolves internal links to heading bookmarks", () => {
    const linked = buildDocx(parseBlocks("# 标题\n\n[跳转](#标题)"));
    const parts = readZip(linked);
    const body = parts.get("word/document.xml") ?? "";
    expect(body).toContain('<w:hyperlink w:anchor="_Toc000001"');
  });

  it("numbers lists and restarts every ordered list", () => {
    expect(document).toContain('<w:numId w:val="1"/>');
    expect(document).toContain('<w:numId w:val="2"/>');
    const numbering = entries.get("word/numbering.xml") ?? "";
    expect(numbering).toContain('<w:num w:numId="2">');
    expect(numbering).toContain('<w:startOverride w:val="1"/>');
    expect(numbering).toContain('<w:numFmt w:val="bullet"/>');
    expect(numbering).toContain('<w:numFmt w:val="decimal"/>');
  });

  it("keeps the nesting level of list items", () => {
    expect(document).toContain('<w:ilvl w:val="1"/>');
  });

  it("turns tables into real Word tables", () => {
    expect(document).toContain("<w:tbl>");
    expect(document).toContain("<w:tblHeader/>");
    expect(document).toContain('<w:jc w:val="right"/>');
    expect(document).toContain("苹果");
  });

  it("styles code blocks and quotes", () => {
    expect(document).toContain('<w:pStyle w:val="Code"/>');
    expect(document).toContain('<w:pStyle w:val="Quote"/>');
    expect(document).toContain("const a = 1;");
  });

  it("gives code blocks a border and inner padding", () => {
    // The frame and the padding live on a one-cell table: a paragraph border
    // hugs the text, so it cannot express inner padding.
    expect(document).toContain("<w:tbl>");
    expect(document).toContain("<w:tblBorders>");
    expect(document).toContain('<w:top w:val="single" w:sz="6"');
    expect(document).toContain('<w:left w:val="single" w:sz="6"');
    expect(document).toContain('<w:bottom w:val="single" w:sz="6"');
    expect(document).toContain('<w:right w:val="single" w:sz="6"');
    expect(document).toContain("<w:tcMar>");
    expect(document).toContain('<w:top w:w="120" w:type="dxa"/>');
    expect(document).toContain('<w:left w:w="120" w:type="dxa"/>');
    expect(document).toContain('w:fill="F6F8FA"');
  });

  it("gives every code line its own paragraph inside the table", () => {
    const twoLines = buildDocx(parseBlocks("\u0060\u0060\u0060js\nconst a = 1;\nconst b = 2;\n\u0060\u0060\u0060"));
    const parts = readZip(twoLines);
    const body = parts.get("word/document.xml") ?? "";
    const cell = body.slice(body.indexOf("<w:tc>"), body.indexOf("</w:tc>"));
    expect(cell.match(/<w:pStyle w:val="Code"\/>/g)).toHaveLength(2);
    expect(cell).toContain("const a = 1;");
    expect(cell).toContain("const b = 2;");
  });

  it("draws a rule as a paragraph border", () => {
    expect(document).toContain("<w:pBdr>");
  });

  it("adds a footer with page numbers", () => {
    const footer = entries.get("word/footer1.xml") ?? "";
    expect(footer).toContain("PAGE");
    expect(footer).toContain("NUMPAGES");
    expect(document).toContain("<w:footerReference");
  });

  it("escapes XML special characters", () => {
    const escaped = buildDocx(parseBlocks("a & b < c > d"));
    const parts = readZip(escaped);
    const body = parts.get("word/document.xml") ?? "";
    expect(body).toContain("a &amp; b &lt; c &gt; d");
  });

  it("keeps the title in the document properties", () => {
    const core = entries.get("docProps/core.xml") ?? "";
    expect(core).toContain("<dc:title>测试文档</dc:title>");
    expect(core).toContain("2026-01-01T00:00:00Z");
  });

  it("omits the table of contents when asked to", () => {
    const plain = buildDocx(parseBlocks(SOURCE), { includeToc: false });
    const parts = readZip(plain);
    const body = parts.get("word/document.xml") ?? "";
    expect(body).not.toContain('<w:pStyle w:val="TocTitle"/>');
  });

  it("still produces a valid package for an empty document", () => {
    const empty = buildDocx([]);
    const parts = readZip(empty);
    const body = parts.get("word/document.xml") ?? "";
    expect(parts.has("word/document.xml")).toBe(true);
    expect(body).toContain("<w:p/>");
    expect(body).toContain("<w:sectPr>");
  });
});
