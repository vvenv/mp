/** Heading anchors. Keeps CJK letters, drops punctuation. */

const PUNCTUATION = /[^\p{Letter}\p{Number}]+/gu;

/** Turn heading text into a URL fragment. Always returns a non-empty slug. */
export function slugify(text: string): string {
  const base = String(text ?? "")
    .trim()
    .toLowerCase()
    .replace(/<[^>]*>/g, "")
    .replace(PUNCTUATION, "-")
    .replace(/^-+|-+$/g, "");
  return base || "section";
}

/** Assigns unique slugs: the first "intro" stays "intro", the next becomes "intro-2". */
export function createSlugger(): (text: string) => string {
  const seen = new Map<string, number>();
  return (text: string) => {
    const base = slugify(text);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}-${count + 1}`;
  };
}
