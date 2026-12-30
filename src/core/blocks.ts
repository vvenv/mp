/** Markdown → flat block model. Pure, DOM-free, unit-testable. */
import type { Token, Tokens } from "marked";
import { inlineRuns, inlineToText, type InlineRun } from "./inline";
import { md } from "./render";

export interface ListEntry {
  text: string;
  /** 0 for the first level, 1 for nested lists, … */
  depth: number;
  /** Styled runs; falls back to `text` when empty. */
  runs?: InlineRun[];
}

export type DocBlock =
  | { kind: "heading"; depth: number; text: string; runs?: InlineRun[] }
  | { kind: "paragraph"; text: string; runs?: InlineRun[] }
  | { kind: "list"; ordered: boolean; items: ListEntry[] }
  | { kind: "quote"; text: string; runs?: InlineRun[] }
  | { kind: "code"; lang: string; text: string }
  | {
      kind: "table";
      header: string[];
      rows: string[][];
      /** Per-column alignment: "left" | "center" | "right" | null. */
      align?: (string | null)[];
      headerRuns?: InlineRun[][];
      rowRuns?: InlineRun[][][];
    }
  | { kind: "rule" }
  | { kind: "html"; text: string };

type Loose = Token & { tokens?: Token[]; items?: Tokens.ListItem[] };

/** Drop the whitespace around a run list so it matches the plain text. */
function trimRuns(runs: InlineRun[]): InlineRun[] {
  const out = runs.map((run) => ({ ...run }));
  while (out.length && !out[0].text.trim()) out.shift();
  while (out.length && !out[out.length - 1].text.trim()) out.pop();
  if (!out.length) return out;
  out[0] = { ...out[0], text: out[0].text.replace(/^\s+/, "") };
  const last = out.length - 1;
  out[last] = { ...out[last], text: out[last].text.replace(/\s+$/, "") };
  return out.filter((run) => run.text !== "");
}

/** Join run groups with a line break between them. */
function joinRunGroups(groups: InlineRun[][]): InlineRun[] {
  const out: InlineRun[] = [];
  groups.forEach((group, index) => {
    if (index > 0) out.push({ text: "\n" });
    out.push(...group);
  });
  return out;
}

/** Task list marker for GFM checkboxes: "[x] " or "[] ". */
function taskMarker(item: Tokens.ListItem): string {
  if (item.checked === undefined || item.checked === null) return "";
  return item.checked ? "[x] " : "[ ] ";
}

function listEntryText(item: Tokens.ListItem): string {
  const parts: string[] = [];
  for (const raw of item.tokens ?? []) {
    const token = raw as Loose;
    if (token.type === "text") parts.push(inlineToText(token.tokens ?? []));
    else if (token.type === "paragraph")
      parts.push(inlineToText((token as Tokens.Paragraph).tokens ?? []));
  }
  return taskMarker(item) + parts.join("\n").trim();
}

function listEntryRuns(item: Tokens.ListItem): InlineRun[] {
  const groups: InlineRun[][] = [];
  for (const raw of item.tokens ?? []) {
    const token = raw as Loose;
    if (token.type === "text") groups.push(inlineRuns(token.tokens));
    else if (token.type === "paragraph")
      groups.push(inlineRuns((token as Tokens.Paragraph).tokens));
  }
  const marker = taskMarker(item);
  if (marker) groups.unshift([{ text: marker }]);
  return joinRunGroups(groups);
}

function flattenList(list: Tokens.List, depth = 0, out: ListEntry[] = []): ListEntry[] {
  for (const item of list.items ?? []) {
    out.push({
      text: listEntryText(item),
      depth,
      runs: trimRuns(listEntryRuns(item)),
    });
    for (const raw of item.tokens ?? []) {
      const token = raw as Loose;
      if (token.type === "list") flattenList(token as Tokens.List, depth + 1, out);
    }
  }
  return out;
}

function tablePlain(table: Tokens.Table): string {
  const head = table.header.map((cell) => inlineToText(cell.tokens)).join(" | ");
  const body = table.rows.map((row) => row.map((cell) => inlineToText(cell.tokens)).join(" | "));
  return [head, ...body].join("\n");
}

/** Flatten block-level tokens (used for blockquotes, which nest arbitrary blocks). */
function tokensToPlain(tokens: Token[]): string {
  const parts: string[] = [];
  for (const raw of tokens) {
    const token = raw as Loose;
    switch (token.type) {
      case "paragraph":
        parts.push(inlineToText((token as Tokens.Paragraph).tokens ?? []));
        break;
      case "text":
        parts.push(inlineToText(token.tokens ?? []));
        break;
      case "heading":
        parts.push(inlineToText((token as Tokens.Heading).tokens ?? []));
        break;
      case "list":
        parts.push(
          flattenList(token as Tokens.List)
            .map((entry) => `${"  ".repeat(entry.depth)}- ${entry.text}`)
            .join("\n"),
        );
        break;
      case "blockquote":
        parts.push(tokensToPlain(token.tokens ?? []));
        break;
      case "code":
        parts.push((token as Tokens.Code).text);
        break;
      case "table":
        parts.push(tablePlain(token as Tokens.Table));
        break;
      case "html":
        parts.push((token as Tokens.HTML).text);
        break;
      default:
        break;
    }
  }
  return parts.join("\n").trim();
}

/** Same flattening as tokensToPlain, but keeping the inline formatting. */
function tokensToRuns(tokens: Token[]): InlineRun[] {
  const groups: InlineRun[][] = [];
  for (const raw of tokens) {
    const token = raw as Loose;
    switch (token.type) {
      case "paragraph":
        groups.push(inlineRuns((token as Tokens.Paragraph).tokens ?? []));
        break;
      case "text":
        groups.push(inlineRuns(token.tokens));
        break;
      case "heading":
        groups.push(inlineRuns((token as Tokens.Heading).tokens ?? []));
        break;
      case "list": {
        const items = flattenList(token as Tokens.List);
        const runs: InlineRun[] = [];
        items.forEach((entry, index) => {
          if (index > 0) runs.push({ text: "\n" });
          runs.push({ text: "  ".repeat(entry.depth) + "- " });
          runs.push(...(entry.runs ?? []));
        });
        groups.push(runs);
        break;
      }
      case "blockquote":
        groups.push(tokensToRuns(token.tokens ?? []));
        break;
      case "code":
        groups.push([{ text: (token as Tokens.Code).text, code: true }]);
        break;
      case "table":
        groups.push([{ text: tablePlain(token as Tokens.Table) }]);
        break;
      case "html":
        groups.push([{ text: (token as Tokens.HTML).text }]);
        break;
      default:
        break;
    }
  }
  return joinRunGroups(groups);
}

/** Parse a Markdown document into a flat list of blocks. */
export function parseBlocks(source: string): DocBlock[] {
  // Note: marked's lexer() replaces (not merges) instance options, so no
  // options object may be passed here — doing so would silently disable GFM.
  const tokens = md.lexer(source ?? "") as Token[];
  const blocks: DocBlock[] = [];
  for (const raw of tokens) {
    const token = raw as Loose;
    switch (token.type) {
      case "heading": {
        const heading = token as Tokens.Heading;
        blocks.push({
          kind: "heading",
          depth: heading.depth,
          text: inlineToText(heading.tokens),
          runs: trimRuns(inlineRuns(heading.tokens)),
        });
        break;
      }
      case "paragraph": {
        const paragraph = token as Tokens.Paragraph;
        blocks.push({
          kind: "paragraph",
          text: inlineToText(paragraph.tokens),
          runs: trimRuns(inlineRuns(paragraph.tokens)),
        });
        break;
      }
      case "list": {
        const list = token as Tokens.List;
        blocks.push({
          kind: "list",
          ordered: !!list.ordered,
          items: flattenList(list),
        });
        break;
      }
      case "blockquote": {
        blocks.push({
          kind: "quote",
          text: tokensToPlain(token.tokens ?? []),
          runs: trimRuns(tokensToRuns(token.tokens ?? [])),
        });
        break;
      }
      case "code": {
        const code = token as Tokens.Code;
        blocks.push({ kind: "code", lang: (code.lang || "").split(/\s+/)[0] || "", text: code.text });
        break;
      }
      case "table": {
        const table = token as Tokens.Table;
        blocks.push({
          kind: "table",
          header: table.header.map((cell) => inlineToText(cell.tokens)),
          rows: table.rows.map((row) => row.map((cell) => inlineToText(cell.tokens))),
          align: table.align ?? [],
          headerRuns: table.header.map((cell) => trimRuns(inlineRuns(cell.tokens))),
          rowRuns: table.rows.map((row) =>
            row.map((cell) => trimRuns(inlineRuns(cell.tokens))),
          ),
        });
        break;
      }
      case "hr":
        blocks.push({ kind: "rule" });
        break;
      case "html": {
        blocks.push({ kind: "html", text: (token as Tokens.HTML).text });
        break;
      }
      default:
        break;
    }
  }
  return blocks;
}
