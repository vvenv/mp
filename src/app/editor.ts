/** Textarea behaviour: shortcuts, list continuation, indentation. */
import { app } from "./state";
import { scheduleRender } from "./preview";
import { cycleView } from "./chrome";
import { openExportDialog, openPrintDialog, saveMarkdown } from "./io";

const LIST_MARKER = /^(\s*)([-*+]|\d+[.)])(\s+)/;

function isMac(): boolean {
  return typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || "");
}

/** Wrap the selection (or insert a placeholder) with markdown syntax. */
export function wrapSelection(before: string, after: string, fallback: string): void {
  const editor = app.els.editor;
  const start = editor.selectionStart;
  const end = editor.selectionEnd;
  const selected = editor.value.slice(start, end);
  const text = selected || fallback;
  editor.setRangeText(before + text + after, start, end, "select");
  if (!selected) {
    editor.setSelectionRange(start + before.length, start + before.length + text.length);
  }
  editor.focus();
  scheduleRender();
}

/** Indent or outdent the current line / selected lines. */
export function indentSelection(outdent: boolean): void {
  const editor = app.els.editor;
  const value = editor.value;
  const start = editor.selectionStart;
  const end = editor.selectionEnd;
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  const lineEnd = value.indexOf("\n", end);
  const sliceEnd = lineEnd === -1 ? value.length : lineEnd;
  const slice = value.slice(lineStart, sliceEnd);
  const shifted = slice
    .split("\n")
    .map((line) => (outdent ? line.replace(/^ {1,2}/, "") : "  " + line))
    .join("\n");
  editor.setRangeText(shifted, lineStart, sliceEnd, "select");
  editor.focus();
  scheduleRender();
}

/** Continue the current list on Enter, or end the list when the item is empty. */
function continueList(event: KeyboardEvent): boolean {
  const editor = app.els.editor;
  if (editor.selectionStart !== editor.selectionEnd) return false;
  const cursor = editor.selectionStart;
  const lineStart = editor.value.lastIndexOf("\n", cursor - 1) + 1;
  const line = editor.value.slice(lineStart, cursor);
  const match = LIST_MARKER.exec(line);
  if (!match) return false;
  const indent = match[1];
  const marker = match[2];
  const content = line.slice(match[0].length);
  event.preventDefault();
  if (!content.trim()) {
    // Empty item → drop the marker and leave the list.
    editor.setRangeText("", lineStart, cursor, "end");
  } else {
    const next = /^\d/.test(marker)
      ? String(Number.parseInt(marker, 10) + 1) + marker.slice(-1)
      : marker;
    editor.setRangeText("\n" + indent + next + " ", cursor, cursor, "end");
  }
  scheduleRender();
  return true;
}

function isEditingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

/** Install textarea listeners. */
export function installEditor(): void {
  const editor = app.els.editor;

  editor.addEventListener("input", () => {
    scheduleRender();
  });

  editor.addEventListener("keydown", (event) => {
    const mod = event.metaKey || event.ctrlKey;

    if (mod && event.key.toLowerCase() === "s") {
      event.preventDefault();
      saveMarkdown();
      return;
    }
    if (mod && event.key.toLowerCase() === "e") {
      event.preventDefault();
      openExportDialog();
      return;
    }
    if (mod && event.key.toLowerCase() === "p") {
      event.preventDefault();
      openPrintDialog();
      return;
    }
    if (mod && event.key.toLowerCase() === "b") {
      event.preventDefault();
      wrapSelection("**", "**", "粗体");
      return;
    }
    if (mod && event.key.toLowerCase() === "i") {
      event.preventDefault();
      wrapSelection("*", "*", "斜体");
      return;
    }
    if (mod && event.key.toLowerCase() === "k") {
      event.preventDefault();
      wrapSelection("[", "](https://)", "链接文字");
      return;
    }
    if (mod && event.key === "`") {
      event.preventDefault();
      wrapSelection("`", "`", "代码");
      return;
    }
    if (mod && event.key === "\\") {
      event.preventDefault();
      cycleView();
      return;
    }
    if (event.key === "Tab") {
      event.preventDefault();
      indentSelection(event.shiftKey);
      return;
    }
    if (event.key === "Enter" && !event.shiftKey && !mod) {
      if (continueList(event)) return;
    }
  });

  // Global shortcuts that must work even when the editor is not focused.
  window.addEventListener("keydown", (event) => {
    const mod = event.metaKey || event.ctrlKey;
    if (!mod) return;
    if (isEditingTarget(event.target)) return;
    const key = event.key.toLowerCase();
    if (key === "p") {
      event.preventDefault();
      openPrintDialog();
    } else if (key === "e") {
      event.preventDefault();
      openExportDialog();
    } else if (key === "s") {
      event.preventDefault();
      saveMarkdown();
    }
  });
}

/** Hint text used by the status bar on the first visit. */
export const EDITOR_HINT = isMac() ? "⌘" : "Ctrl";
