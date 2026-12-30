/** Build a .docx document (WordprocessingML) from the Markdown block model. */
import type { DocBlock } from "./blocks";
import { escapeXml, htmlToPlain } from "./html-util";
import type { InlineRun } from "./inline";
import { createSlugger } from "./slug";
import { zipStore, type Bytes, type ZipEntry } from "./zip";

const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";
const CT_NS = "http://schemas.openxmlformats.org/package/2006/content-types";
const APP_NS = "http://schemas.openxmlformats.org/officeDocument/2006/extended-properties";

/** MIME type of a Word document. */
export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export interface DocxOptions {
  /** Document title, stored in docProps/core.xml and used in the footer. */
  title?: string;
  creator?: string;
  /** ISO timestamp for the created/modified props. */
  timestamp?: string;
  /** Insert a linked table of contents before the content. Defaults to true. */
  includeToc?: boolean;
  /** Add a footer with the title and page numbers. Defaults to true. */
  includeFooter?: boolean;
}

/** A4 in twips, with one inch margins. */
const PAGE_WIDTH = 11906;
const PAGE_HEIGHT = 16838;
const PAGE_MARGIN = 1440;
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN * 2;

/** Border and fill of a code block, matching the HTML preview. */
const CODE_BORDER = "D0D7DE";
const CODE_FILL = "F6F8FA";
/** Inner padding of a code block, in twips. */
const CODE_PAD = 120;

interface Relationship {
  id: string;
  type: string;
  target: string;
  mode?: string;
}

interface DocxContext {
  options: DocxOptions;
  rels: Relationship[];
  /** href → relationship id, so the same link is declared only once. */
  linkIds: Map<string, string>;
  nextRelId: number;
  /** Heading slug → bookmark name. */
  bookmarks: Map<string, string>;
  nextBookmarkId: number;
  /** Ordered lists seen so far; each one restarts its numbering. */
  orderedLists: number;
}

/* ---------- relationships ---------- */

function addRel(ctx: DocxContext, type: string, target: string, mode?: string): string {
  const id = "rId" + ctx.nextRelId++;
  ctx.rels.push({ id, type, target, mode });
  return id;
}

function addLinkRel(ctx: DocxContext, href: string): string {
  const existing = ctx.linkIds.get(href);
  if (existing) return existing;
  const id = addRel(
    ctx,
    R_NS + "/hyperlink",
    href,
    "External",
  );
  ctx.linkIds.set(href, id);
  return id;
}

/* ---------- runs ---------- */

function runXml(run: InlineRun): string {
  const props: string[] = [];
  if (run.code) props.push('<w:rStyle w:val="CodeChar"/>');
  if (run.bold) props.push("<w:b/><w:bCs/>");
  if (run.italic) props.push("<w:i/><w:iCs/>");
  if (run.strike) props.push("<w:strike/>");
  const rPr = props.length ? "<w:rPr>" + props.join("") + "</w:rPr>" : "";

  const parts: string[] = [];
  const lines = String(run.text ?? "").split("\n");
  lines.forEach((line, index) => {
    if (index > 0) parts.push("<w:br/>");
    if (line) parts.push('<w:t xml:space="preserve">' + escapeXml(line) + "</w:t>");
  });
  return "<w:r>" + rPr + parts.join("") + "</w:r>";
}

/** Resolve a "#anchor" link to the bookmark of the matching heading. */
function internalAnchor(href: string, ctx: DocxContext): string {
  if (!href.startsWith("#")) return "";
  return ctx.bookmarks.get(href.slice(1)) ?? "";
}

function runsXml(runs: InlineRun[], ctx: DocxContext): string {
  const out: string[] = [];
  let index = 0;
  while (index < runs.length) {
    const href = runs[index].href ?? "";
    if (!href) {
      out.push(runXml(runs[index]));
      index += 1;
      continue;
    }
    const group: InlineRun[] = [];
    while (index < runs.length && (runs[index].href ?? "") === href) {
      group.push(runs[index]);
      index += 1;
    }
    const inner = group.map(runXml).join("");
    const anchor = internalAnchor(href, ctx);
    if (anchor) {
      out.push('<w:hyperlink w:anchor="' + escapeXml(anchor) + '" w:history="1">' + inner + "</w:hyperlink>");
    } else {
      out.push('<w:hyperlink r:id="' + addLinkRel(ctx, href) + '" w:history="1">' + inner + "</w:hyperlink>");
    }
  }
  return out.join("");
}

/* ---------- paragraphs ---------- */

interface ParagraphOptions {
  style?: string;
  align?: string;
  numId?: number;
  level?: number;
  border?: string;
  spacing?: string;
  bookmark?: { id: number; name: string };
}

function paragraphXml(
  runs: InlineRun[],
  ctx: DocxContext,
  options: ParagraphOptions = {},
): string {
  const props: string[] = [];
  if (options.style) props.push('<w:pStyle w:val="' + options.style + '"/>');
  if (options.numId !== undefined) {
    props.push(
      '<w:numPr><w:ilvl w:val="' +
        (options.level ?? 0) +
        '"/><w:numId w:val="' +
        options.numId +
        '"/></w:numPr>',
    );
  }
  if (options.border) props.push(options.border);
  if (options.spacing) props.push(options.spacing);
  if (options.align) props.push('<w:jc w:val="' + options.align + '"/>');

  const pPr = props.length ? "<w:pPr>" + props.join("") + "</w:pPr>" : "";
  const bookmarkStart = options.bookmark
    ? '<w:bookmarkStart w:id="' +
      options.bookmark.id +
      '" w:name="' +
      escapeXml(options.bookmark.name) +
      '"/>'
    : "";
  const bookmarkEnd = options.bookmark
    ? '<w:bookmarkEnd w:id="' + options.bookmark.id + '"/>'
    : "";
  return (
    "<w:p>" + pPr + bookmarkStart + runsXml(runs, ctx) + bookmarkEnd + "</w:p>"
  );
}

function runsOf(runs: InlineRun[] | undefined, text: string): InlineRun[] {
  if (runs && runs.length) return runs;
  return text ? [{ text }] : [];
}

/** Split a run list at line breaks, so each line becomes its own paragraph. */
function splitRuns(runs: InlineRun[]): InlineRun[][] {
  const groups: InlineRun[][] = [[]];
  for (const run of runs) {
    const parts = String(run.text ?? "").split("\n");
    parts.forEach((part, index) => {
      if (index > 0) groups.push([]);
      if (part) groups[groups.length - 1].push({ ...run, text: part });
    });
  }
  return groups.filter((group) => group.length);
}

/* ---------- blocks ---------- */

function headingXml(
  block: Extract<DocBlock, { kind: "heading" }>,
  ctx: DocxContext,
  bookmark: { id: number; name: string },
): string {
  const level = Math.min(6, Math.max(1, block.depth));
  return paragraphXml(runsOf(block.runs, block.text), ctx, {
    style: "Heading" + level,
    bookmark,
  });
}

function listXml(block: Extract<DocBlock, { kind: "list" }>, ctx: DocxContext): string {
  let numId = 1; // numId 1 is the shared bullet list
  if (block.ordered) {
    ctx.orderedLists += 1;
    numId = ctx.orderedLists + 1;
  }
  return block.items
    .map((item) =>
      paragraphXml(runsOf(item.runs, item.text), ctx, {
        style: "ListParagraph",
        numId,
        level: Math.min(8, Math.max(0, item.depth)),
      }),
    )
    .join("");
}

function quoteXml(block: Extract<DocBlock, { kind: "quote" }>, ctx: DocxContext): string {
  return splitRuns(runsOf(block.runs, block.text))
    .map((group) => paragraphXml(group, ctx, { style: "Quote" }))
    .join("");
}

/**
 * A code block is a one-cell table: WordprocessingML paragraph borders hug the
 * text and paragraph shading stops at the text edge, so neither can express
 * inner padding. Cell margins (w:tcMar) pad the content and the table border
 * frames it, which is what the HTML/PDF preview shows.
 */
function codeXml(block: Extract<DocBlock, { kind: "code" }>): string {
  const lines = String(block.text ?? "").replace(/\n+$/, "").split("\n");
  const paragraphs = lines
    .map((line) =>
      line
        ? '<w:p><w:pPr><w:pStyle w:val="Code"/></w:pPr>' +
          '<w:r><w:t xml:space="preserve">' +
          escapeXml(line) +
          "</w:t></w:r></w:p>"
        : '<w:p><w:pPr><w:pStyle w:val="Code"/></w:pPr></w:p>',
    )
    .join("");

  const edge = (name: string) =>
    "<w:" + name + ' w:val="single" w:sz="6" w:space="0" w:color="' + CODE_BORDER + '"/>';
  const margin = (name: string, value: number) =>
    "<w:" + name + ' w:w="' + value + '" w:type="dxa"/>';
  const padding = (side: string) => margin(side, CODE_PAD);

  return (
    "<w:tbl>" +
    "<w:tblPr>" +
    '<w:tblW w:w="' +
    CONTENT_WIDTH +
    '" w:type="dxa"/>' +
    '<w:tblInd w:w="0" w:type="dxa"/>' +
    "<w:tblBorders>" +
    edge("top") +
    edge("left") +
    edge("bottom") +
    edge("right") +
    '<w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>' +
    '<w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>' +
    "</w:tblBorders>" +
    '<w:tblLayout w:type="fixed"/>' +
    "<w:tblCellMar>" +
    padding("top") +
    padding("left") +
    padding("bottom") +
    padding("right") +
    "</w:tblCellMar>" +
    '<w:tblLook w:val="0000" w:firstRow="0" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="1" w:noVBand="1"/>' +
    "</w:tblPr>" +
    '<w:tblGrid><w:gridCol w:w="' +
    CONTENT_WIDTH +
    '"/></w:tblGrid>' +
    "<w:tr>" +
    "<w:tc>" +
    "<w:tcPr>" +
    '<w:tcW w:w="' +
    CONTENT_WIDTH +
    '" w:type="dxa"/>' +
    '<w:shd w:val="clear" w:color="auto" w:fill="' + CODE_FILL + '"/>' +
    "<w:tcMar>" +
    padding("top") +
    padding("left") +
    padding("bottom") +
    padding("right") +
    "</w:tcMar>" +
    '<w:vAlign w:val="top"/>' +
    "</w:tcPr>" +
    paragraphs +
    "</w:tc>" +
    "</w:tr>" +
    "</w:tbl>" +
    // Word needs a paragraph after a table, otherwise two tables merge.
    "<w:p/>"
  );
}

function ruleXml(): string {
  return (
    "<w:p><w:pPr>" +
    '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="D0D7DE"/></w:pBdr>' +
    '<w:spacing w:after="120"/>' +
    "</w:pPr></w:p>"
  );
}

function htmlXml(block: Extract<DocBlock, { kind: "html" }>, ctx: DocxContext): string {
  const text = htmlToPlain(block.text).trim();
  if (!text) return "";
  return paragraphXml([{ text }], ctx);
}

function tableXml(block: Extract<DocBlock, { kind: "table" }>, ctx: DocxContext): string {
  const headerRuns: InlineRun[][] =
    block.headerRuns ?? block.header.map((cell): InlineRun[] => [{ text: cell }]);
  const rowRuns: InlineRun[][][] =
    block.rowRuns ??
    block.rows.map((row) => row.map((cell): InlineRun[] => [{ text: cell }]));
  const align = block.align ?? [];
  const columns = Math.max(
    1,
    block.header.length,
    ...block.rows.map((row) => row.length),
  );
  const columnWidth = Math.floor(CONTENT_WIDTH / columns);

  const cell = (runs: InlineRun[], column: number, header: boolean): string => {
    const value = align[column];
    const jc =
      value === "left" || value === "center" || value === "right"
        ? '<w:jc w:val="' + value + '"/>'
        : "";
    const shading = header ? '<w:shd w:val="clear" w:color="auto" w:fill="F6F8FA"/>' : "";
    const content = header ? runs.map((run) => ({ ...run, bold: true })) : runs;
    return (
      "<w:tc><w:tcPr>" +
      '<w:tcW w:w="' +
      columnWidth +
      '" w:type="dxa"/>' +
      shading +
      '<w:vAlign w:val="center"/>' +
      "</w:tcPr><w:p>" +
      (jc ? "<w:pPr>" + jc + "</w:pPr>" : "") +
      runsXml(content, ctx) +
      "</w:p></w:tc>"
    );
  };

  const grid =
    "<w:tblGrid>" +
    Array.from(
      { length: columns },
      () => '<w:gridCol w:w="' + columnWidth + '"/>',
    ).join("") +
    "</w:tblGrid>";

  const head =
    "<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>" +
    headerRuns.map((runs, column) => cell(runs, column, true)).join("") +
    "</w:tr>";

  const body = block.rows
    .map((row, rowIndex) => {
      const cells: InlineRun[][] =
        rowRuns[rowIndex] ?? row.map((value): InlineRun[] => [{ text: value }]);
      return (
        "<w:tr>" +
        cells.map((runs, column) => cell(runs, column, false)).join("") +
        "</w:tr>"
      );
    })
    .join("");

  const borders =
    "<w:tblBorders>" +
    ["top", "left", "bottom", "right", "insideH", "insideV"]
      .map(
        (edge) =>
          '<w:' + edge + ' w:val="single" w:sz="4" w:space="0" w:color="D0D7DE"/>',
      )
      .join("") +
    "</w:tblBorders>";

  const table =
    "<w:tbl><w:tblPr>" +
    '<w:tblStyle w:val="TableGrid"/>' +
    '<w:tblW w:w="' +
    CONTENT_WIDTH +
    '" w:type="dxa"/>' +
    borders +
    '<w:tblLayout w:type="fixed"/>' +
    '<w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/>' +
    "</w:tblPr>" +
    grid +
    head +
    body +
    "</w:tbl>";

  // Word needs a paragraph after a table, otherwise two tables merge.
  return table + "<w:p/>";
}

/* ---------- table of contents ---------- */

interface TocEntry {
  depth: number;
  text: string;
  bookmark: string;
}

function tocXml(entries: TocEntry[]): string {
  const title =
    '<w:p><w:pPr><w:pStyle w:val="TocTitle"/></w:pPr><w:r><w:t>目录</w:t></w:r></w:p>';
  const items = entries
    .map((entry) => {
      const level = Math.min(3, Math.max(1, entry.depth));
      return (
        '<w:p><w:pPr><w:pStyle w:val="TOC' +
        level +
        '"/></w:pPr>' +
        '<w:hyperlink w:anchor="' +
        escapeXml(entry.bookmark) +
        '" w:history="1">' +
        '<w:r><w:rPr><w:rStyle w:val="Hyperlink"/></w:rPr>' +
        '<w:t xml:space="preserve">' +
        escapeXml(entry.text) +
        "</w:t></w:r></w:hyperlink></w:p>"
      );
    })
    .join("");
  return title + items;
}

/* ---------- parts ---------- */

function documentXml(body: string, footerRelId: string): string {
  const footer = footerRelId
    ? '<w:footerReference w:type="default" r:id="' + footerRelId + '"/>'
    : "";
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="' +
    W_NS +
    '" xmlns:r="' +
    R_NS +
    '"><w:body>' +
    body +
    "<w:sectPr>" +
    footer +
    '<w:pgSz w:w="' +
    PAGE_WIDTH +
    '" w:h="' +
    PAGE_HEIGHT +
    '"/>' +
    '<w:pgMar w:top="' +
    PAGE_MARGIN +
    '" w:right="' +
    PAGE_MARGIN +
    '" w:bottom="' +
    PAGE_MARGIN +
    '" w:left="' +
    PAGE_MARGIN +
    '" w:header="851" w:footer="992" w:gutter="0"/>' +
    '<w:cols w:space="425"/>' +
    '<w:docGrid w:linePitch="312"/>' +
    "</w:sectPr></w:body></w:document>"
  );
}

function headingStyle(level: number, size: number, color: string, before: number): string {
  return (
    '<w:style w:type="paragraph" w:styleId="Heading' +
    level +
    '">' +
    '<w:name w:val="heading ' +
    level +
    '"/>' +
    '<w:basedOn w:val="Normal"/>' +
    '<w:next w:val="Normal"/>' +
    '<w:uiPriority w:val="9"/>' +
    "<w:qFormat/>" +
    "<w:pPr><w:keepNext/><w:keepLines/>" +
    '<w:spacing w:before="' +
    before +
    '" w:after="120"/>' +
    '<w:outlineLvl w:val="' +
    (level - 1) +
    '"/></w:pPr>' +
    "<w:rPr><w:b/><w:bCs/>" +
    '<w:color w:val="' +
    color +
    '"/>' +
    '<w:sz w:val="' +
    size +
    '"/><w:szCs w:val="' +
    size +
    '"/></w:rPr>' +
    "</w:style>"
  );
}

function stylesXml(): string {
  const headings = [
    headingStyle(1, 36, "1F2328", 360),
    headingStyle(2, 32, "1F2328", 320),
    headingStyle(3, 28, "1F2328", 280),
    headingStyle(4, 26, "57606A", 240),
    headingStyle(5, 24, "57606A", 200),
    headingStyle(6, 22, "57606A", 200),
  ].join("");

  const tocStyles = [1, 2, 3]
    .map((level) => {
      const indent = (level - 1) * 220;
      return (
        '<w:style w:type="paragraph" w:styleId="TOC' +
        level +
        '">' +
        '<w:name w:val="toc ' +
        level +
        '"/>' +
        '<w:basedOn w:val="Normal"/>' +
        '<w:next w:val="Normal"/>' +
        '<w:uiPriority w:val="39"/>' +
        "<w:unhideWhenUsed/>" +
        '<w:pPr><w:spacing w:after="60"/>' +
        (indent ? '<w:ind w:left="' + indent + '"/>' : "") +
        "</w:pPr></w:style>"
      );
    })
    .join("");

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:styles xmlns:w="' +
    W_NS +
    '">' +
    "<w:docDefaults><w:rPrDefault><w:rPr>" +
    '<w:rFonts w:ascii="Calibri" w:eastAsia="Microsoft YaHei" w:hAnsi="Calibri" w:cs="Calibri"/>' +
    '<w:sz w:val="22"/><w:szCs w:val="22"/>' +
    '<w:lang w:val="en-US" w:eastAsia="zh-CN" w:bidi="ar-SA"/>' +
    "</w:rPr></w:rPrDefault>" +
    '<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="288" w:lineRule="auto"/></w:pPr></w:pPrDefault>' +
    "</w:docDefaults>" +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal">' +
    '<w:name w:val="Normal"/><w:qFormat/></w:style>' +
    '<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont">' +
    '<w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/><w:unhideWhenUsed/></w:style>' +
    '<w:style w:type="table" w:default="1" w:styleId="TableNormal">' +
    '<w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/>' +
    '<w:tblPr><w:tblInd w:w="0" w:type="dxa"/>' +
    '<w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/>' +
    '<w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
    headings +
    '<w:style w:type="paragraph" w:styleId="Quote">' +
    '<w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>' +
    '<w:uiPriority w:val="29"/><w:qFormat/>' +
    '<w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="10" w:color="D0D7DE"/></w:pBdr>' +
    '<w:spacing w:before="120" w:after="120"/><w:ind w:left="360"/></w:pPr>' +
    '<w:rPr><w:i/><w:iCs/><w:color w:val="57606A"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Code">' +
    '<w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>' +
    '<w:uiPriority w:val="30"/><w:qFormat/>' +
    // The frame, fill and padding come from the enclosing one-cell table;
    // this style only sets the code font and keeps lines tight.
    '<w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>' +
    '<w:rPr><w:rFonts w:ascii="Consolas" w:eastAsia="Microsoft YaHei" w:hAnsi="Consolas" w:cs="Consolas"/>' +
    '<w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>' +
    '<w:style w:type="character" w:styleId="CodeChar">' +
    '<w:name w:val="Code Char"/><w:basedOn w:val="DefaultParagraphFont"/>' +
    '<w:uiPriority w:val="30"/><w:qFormat/>' +
    '<w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>' +
    '<w:shd w:val="clear" w:color="auto" w:fill="F6F8FA"/>' +
    '<w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="ListParagraph">' +
    '<w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/>' +
    '<w:uiPriority w:val="34"/><w:qFormat/>' +
    '<w:pPr><w:spacing w:after="60"/><w:contextualSpacing/></w:pPr></w:style>' +
    '<w:style w:type="character" w:styleId="Hyperlink">' +
    '<w:name w:val="Hyperlink"/><w:basedOn w:val="DefaultParagraphFont"/>' +
    '<w:uiPriority w:val="99"/><w:unhideWhenUsed/>' +
    '<w:rPr><w:color w:val="0969DA"/><w:u w:val="single"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="TocTitle">' +
    '<w:name w:val="TOC Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>' +
    '<w:uiPriority w:val="39"/><w:qFormat/>' +
    '<w:pPr><w:keepNext/><w:spacing w:before="120" w:after="120"/></w:pPr>' +
    '<w:rPr><w:b/><w:bCs/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>' +
    tocStyles +
    '<w:style w:type="paragraph" w:styleId="Footer">' +
    '<w:name w:val="footer"/><w:basedOn w:val="Normal"/>' +
    '<w:uiPriority w:val="99"/><w:unhideWhenUsed/>' +
    '<w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>' +
    '<w:rPr><w:color w:val="8B949E"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr></w:style>' +
    '<w:style w:type="table" w:styleId="TableGrid">' +
    '<w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:uiPriority w:val="39"/>' +
    "<w:tblPr>" +
    "<w:tblBorders>" +
    ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
      .map(
        (edge) =>
          '<w:' + edge + ' w:val="single" w:sz="4" w:space="0" w:color="D0D7DE"/>',
      )
      .join("") +
    "</w:tblBorders></w:tblPr></w:style>" +
    "</w:styles>"
  );
}

const BULLET_LEVELS = [
  { text: "\uF0B7", font: "Symbol" },
  { text: "o", font: "Courier New" },
  { text: "\uF0A7", font: "Wingdings" },
  { text: "\uF0B7", font: "Symbol" },
];

const ORDERED_LEVELS = [
  { fmt: "decimal", text: "%1." },
  { fmt: "lowerLetter", text: "%2)" },
  { fmt: "lowerRoman", text: "%3." },
  { fmt: "decimal", text: "%4." },
  { fmt: "decimal", text: "%5." },
  { fmt: "decimal", text: "%6." },
  { fmt: "decimal", text: "%7." },
  { fmt: "decimal", text: "%8." },
  { fmt: "decimal", text: "%9." },
];

function levelXml(
  ilvl: number,
  fmt: string,
  text: string,
  font: string | null,
): string {
  const rPr = font
    ? '<w:rPr><w:rFonts w:ascii="' + font + '" w:hAnsi="' + font + '" w:hint="default"/></w:rPr>'
    : "";
  return (
    '<w:lvl w:ilvl="' +
    ilvl +
    '"><w:start w:val="1"/><w:numFmt w:val="' +
    fmt +
    '"/><w:lvlText w:val="' +
    escapeXml(text) +
    '"/><w:lvlJc w:val="left"/>' +
    '<w:pPr><w:ind w:left="' +
    (720 + ilvl * 720) +
    '" w:hanging="360"/></w:pPr>' +
    rPr +
    "</w:lvl>"
  );
}

function numberingXml(orderedLists: number): string {
  const bullets = Array.from({ length: 9 }, (_, ilvl) => {
    const level = BULLET_LEVELS[ilvl % BULLET_LEVELS.length];
    return levelXml(ilvl, "bullet", level.text, level.font);
  }).join("");

  const ordered = ORDERED_LEVELS.map((level, ilvl) =>
    levelXml(ilvl, level.fmt, level.text, null),
  ).join("");

  const nums = ['<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>'];
  const overrides = ORDERED_LEVELS.map(
    (_, ilvl) =>
      '<w:lvlOverride w:ilvl="' +
      ilvl +
      '"><w:startOverride w:val="1"/></w:lvlOverride>',
  ).join("");
  for (let index = 0; index < orderedLists; index++) {
    nums.push(
      '<w:num w:numId="' +
        (index + 2) +
        '"><w:abstractNumId w:val="1"/>' +
        overrides +
        "</w:num>",
    );
  }

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:numbering xmlns:w="' +
    W_NS +
    '">' +
    '<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>' +
    bullets +
    "</w:abstractNum>" +
    '<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="multilevel"/>' +
    ordered +
    "</w:abstractNum>" +
    nums.join("") +
    "</w:numbering>"
  );
}

function footerXml(title: string): string {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:ftr xmlns:w="' +
    W_NS +
    '" xmlns:r="' +
    R_NS +
    '">' +
    '<w:p><w:pPr><w:pStyle w:val="Footer"/><w:jc w:val="center"/></w:pPr>' +
    '<w:r><w:t xml:space="preserve">' +
    escapeXml(title) +
    " · </w:t></w:r>" +
    '<w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple>' +
    '<w:r><w:t xml:space="preserve"> / </w:t></w:r>' +
    '<w:fldSimple w:instr=" NUMPAGES "><w:r><w:t>1</w:t></w:r></w:fldSimple>' +
    "</w:p></w:ftr>"
  );
}

function contentTypesXml(withFooter: boolean): string {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="' +
    CT_NS +
    '">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' +
    (withFooter
      ? '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>'
      : "") +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
    '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
    "</Types>"
  );
}

function rootRelsXml(): string {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="' +
    REL_NS +
    '">' +
    '<Relationship Id="rId1" Type="' +
    R_NS +
    '/officeDocument" Target="word/document.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
    '<Relationship Id="rId3" Type="' +
    R_NS +
    '/extended-properties" Target="docProps/app.xml"/>' +
    "</Relationships>"
  );
}

function documentRelsXml(rels: Relationship[]): string {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="' +
    REL_NS +
    '">' +
    rels
      .map(
        (rel) =>
          '<Relationship Id="' +
          rel.id +
          '" Type="' +
          rel.type +
          '" Target="' +
          escapeXml(rel.target) +
          '"' +
          (rel.mode ? ' TargetMode="' + rel.mode + '"' : "") +
          "/>",
      )
      .join("") +
    "</Relationships>"
  );
}

function coreXml(options: DocxOptions, timestamp: string): string {
  const creator = options.creator || "mp";
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
    'xmlns:dc="http://purl.org/dc/elements/1.1/" ' +
    'xmlns:dcterms="http://purl.org/dc/terms/" ' +
    'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    "<dc:title>" +
    escapeXml(options.title || "Markdown 导出") +
    "</dc:title>" +
    "<dc:creator>" +
    escapeXml(creator) +
    "</dc:creator>" +
    "<cp:lastModifiedBy>" +
    escapeXml(creator) +
    "</cp:lastModifiedBy>" +
    '<dcterms:created xsi:type="dcterms:W3CDTF">' +
    timestamp +
    "</dcterms:created>" +
    '<dcterms:modified xsi:type="dcterms:W3CDTF">' +
    timestamp +
    "</dcterms:modified>" +
    "</cp:coreProperties>"
  );
}

function appXml(): string {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Properties xmlns="' +
    APP_NS +
    '" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">' +
    "<Application>mp</Application>" +
    "<DocSecurity>0</DocSecurity>" +
    "<ScaleCrop>false</ScaleCrop>" +
    "<LinksUpToDate>false</LinksUpToDate>" +
    "<SharedDoc>false</SharedDoc>" +
    "<HyperlinksChanged>false</HyperlinksChanged>" +
    "<AppVersion>16.0000</AppVersion>" +
    "</Properties>"
  );
}

/* ---------- entry point ---------- */

/** Package a Markdown document into a .docx byte stream. */
export function buildDocx(blocks: DocBlock[], options: DocxOptions = {}): Bytes {
  const ctx: DocxContext = {
    options,
    rels: [],
    linkIds: new Map(),
    nextRelId: 1,
    bookmarks: new Map(),
    nextBookmarkId: 1,
    orderedLists: 0,
  };

  // Headings first: their slugs and bookmarks are needed by the TOC and by
  // internal "#anchor" links.
  const slugger = createSlugger();
  const tocEntries: TocEntry[] = [];
  const headingBookmarks: { id: number; name: string }[] = [];
  for (const block of blocks) {
    if (block.kind !== "heading") continue;
    const id = slugger(block.text);
    const name = "_Toc" + String(ctx.nextBookmarkId++).padStart(6, "0");
    ctx.bookmarks.set(id, name);
    headingBookmarks.push({ id: ctx.nextBookmarkId - 1, name });
    tocEntries.push({ depth: block.depth, text: block.text, bookmark: name });
  }

  const parts: string[] = [];
  if (ctx.options.includeToc !== false && tocEntries.length) {
    parts.push(tocXml(tocEntries));
  }

  let headingIndex = 0;
  for (const block of blocks) {
    switch (block.kind) {
      case "heading":
        parts.push(headingXml(block, ctx, headingBookmarks[headingIndex++]));
        break;
      case "paragraph":
        parts.push(paragraphXml(runsOf(block.runs, block.text), ctx));
        break;
      case "list":
        parts.push(listXml(block, ctx));
        break;
      case "quote":
        parts.push(quoteXml(block, ctx));
        break;
      case "code":
        parts.push(codeXml(block));
        break;
      case "table":
        parts.push(tableXml(block, ctx));
        break;
      case "rule":
        parts.push(ruleXml());
        break;
      case "html":
        parts.push(htmlXml(block, ctx));
        break;
    }
  }

  const body = parts.join("") || "<w:p/>";

  addRel(ctx, R_NS + "/styles", "styles.xml");
  addRel(ctx, R_NS + "/numbering", "numbering.xml");
  const withFooter = ctx.options.includeFooter !== false;
  const footerId = withFooter ? addRel(ctx, R_NS + "/footer", "footer1.xml") : "";

  const entries: ZipEntry[] = [
    { name: "[Content_Types].xml", data: contentTypesXml(withFooter) },
    { name: "_rels/.rels", data: rootRelsXml() },
    {
      name: "docProps/core.xml",
      data: coreXml(
        ctx.options,
        ctx.options.timestamp || new Date().toISOString().replace(/\.\d+Z$/, "Z"),
      ),
    },
    { name: "docProps/app.xml", data: appXml() },
    { name: "word/document.xml", data: documentXml(body, footerId) },
    { name: "word/_rels/document.xml.rels", data: documentRelsXml(ctx.rels) },
    { name: "word/styles.xml", data: stylesXml() },
    { name: "word/numbering.xml", data: numberingXml(ctx.orderedLists) },
  ];
  if (withFooter) {
    entries.push({ name: "word/footer1.xml", data: footerXml(ctx.options.title || "Markdown 导出") });
  }
  return zipStore(entries);
}
