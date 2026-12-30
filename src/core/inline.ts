/** Flatten marked inline tokens into plain text or styled runs. */
import type { Token, Tokens } from "marked";

type AnyToken = Token & {
  tokens?: Token[];
  text?: string;
};

/** A stretch of inline text with its formatting. */
export interface InlineRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  /** Inline code, e.g. backtick-wrapped text. */
  code?: boolean;
  /** Link target; missing or empty means plain text. */
  href?: string;
}

/** Concatenate the visible text of a list of inline tokens. */
export function inlineToText(tokens: Token[] | undefined | null): string {
  if (!tokens || !tokens.length) return "";
  let out = "";
  for (const raw of tokens) {
    const token = raw as AnyToken;
    switch (token.type) {
      case "text":
        // Block-context text tokens wrap the inline tokens they contain.
        out += token.tokens ? inlineToText(token.tokens) : (token.text ?? "");
        break;
      case "escape":
      case "codespan":
        out += token.text ?? "";
        break;
      case "br":
        out += "\n";
        break;
      case "strong":
      case "em":
      case "del":
      case "link":
        out += inlineToText(token.tokens);
        break;
      case "image":
        out += token.text ?? "";
        break;
      case "html":
        out += token.text ?? "";
        break;
      default:
        if (token.tokens) out += inlineToText(token.tokens);
        else if (typeof token.text === "string") out += token.text;
    }
  }
  return out;
}

/**
 * Convert inline tokens into styled runs. Mirrors inlineToText, but keeps the
 * formatting (bold / italic / strike / code / link) instead of flattening it.
 */
export function inlineRuns(tokens: Token[] | undefined | null): InlineRun[] {
  const runs: InlineRun[] = [];

  const push = (text: string, style: Omit<InlineRun, "text">): void => {
    if (!text) return;
    runs.push({ ...style, text });
  };

  const walk = (list: Token[] | undefined | null, style: Omit<InlineRun, "text">): void => {
    if (!list) return;
    for (const raw of list) {
      const token = raw as AnyToken;
      switch (token.type) {
        case "text":
          if (token.tokens) walk(token.tokens, style);
          else push(token.text ?? "", style);
          break;
        case "escape":
          push(token.text ?? "", style);
          break;
        case "codespan":
          push(token.text ?? "", { ...style, code: true });
          break;
        case "br":
          push("\n", style);
          break;
        case "strong":
          walk(token.tokens, { ...style, bold: true });
          break;
        case "em":
          walk(token.tokens, { ...style, italic: true });
          break;
        case "del":
          walk(token.tokens, { ...style, strike: true });
          break;
        case "link":
          walk(token.tokens, { ...style, href: (token as Tokens.Link).href || "" });
          break;
        case "image":
          // Alt text only — images are not embedded in the document.
          push((token as Tokens.Image).text ?? "", style);
          break;
        case "html":
          push(token.text ?? "", style);
          break;
        default:
          if (token.tokens) walk(token.tokens, style);
          else if (typeof token.text === "string") push(token.text, style);
      }
    }
  };

  walk(tokens, {});
  return runs;
}
