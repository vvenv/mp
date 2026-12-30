/** Shared DOM references and mutable application state. */
import type { Prefs, TocEntry } from "../core";
import { DEFAULT_PREFS } from "../core";

export interface AppElements {
  editor: HTMLTextAreaElement;
  preview: HTMLElement;
  printToc: HTMLElement;
  printFooter: HTMLElement;
  printStyle: HTMLStyleElement;
  editorPane: HTMLElement;
  previewPane: HTMLElement;
  outline: HTMLElement;
  outlineCount: HTMLElement;
  sidebarBtn: HTMLButtonElement;
  viewSeg: HTMLElement;
  docName: HTMLElement;
  statChars: HTMLElement;
  statLines: HTMLElement;
  statHeadings: HTMLElement;
  statTables: HTMLElement;
  statSaved: HTMLElement;
  toastEl: HTMLElement;
  fileMenuBtn: HTMLButtonElement;
  fileMenu: HTMLElement;
  importBtn: HTMLButtonElement;
  exportBtn: HTMLButtonElement;
  exportBtnTop: HTMLButtonElement;
  printBtn: HTMLButtonElement;
  resetBtn: HTMLButtonElement;
  settingsBtn: HTMLButtonElement;
  settingsPanel: HTMLElement;
  themeSelect: HTMLSelectElement;
  fontSelect: HTMLSelectElement;
  fontSizeInput: HTMLInputElement;
  fontSizeOutput: HTMLOutputElement;
  syncScrollInput: HTMLInputElement;
  exportModal: HTMLElement;
  exportName: HTMLInputElement;
  exportFormat: HTMLElement;
  exportHint: HTMLElement;
  exportCancel: HTMLButtonElement;
  exportOk: HTMLButtonElement;
  printModal: HTMLElement;
  printTitle: HTMLElement;
  printHint: HTMLElement;
  printPaper: HTMLElement;
  printOrient: HTMLElement;
  printMargin: HTMLInputElement;
  printMarginOutput: HTMLOutputElement;
  printFontSize: HTMLInputElement;
  printFontSizeOutput: HTMLOutputElement;
  printTocInput: HTMLInputElement;
  printNumbersInput: HTMLInputElement;
  printFooterInput: HTMLInputElement;
  printCancel: HTMLButtonElement;
  printOk: HTMLButtonElement;
  confirmModal: HTMLElement;
  confirmTitle: HTMLElement;
  confirmText: HTMLElement;
  confirmCancel: HTMLButtonElement;
  confirmOk: HTMLButtonElement;
  fileInput: HTMLInputElement;
  dropHint: HTMLElement;
  themeColorMeta: HTMLMetaElement;
}

export interface AppState {
  prefs: Prefs;
  printOptions: PrintOptionsState;
  printMode: "print" | "pdf";
  docName: string;
  toc: TocEntry[];
  els: AppElements;
}

export interface PrintOptionsState {
  paper: "a4" | "letter" | "a5";
  orientation: "portrait" | "landscape";
  /** Page margin in mm. */
  margin: number;
  /** Body font size in pt. */
  fontSizePt: number;
  lineHeight: number;
  showToc: boolean;
  showPageNumbers: boolean;
  showFooter: boolean;
}

export const app: AppState = {
  prefs: { ...DEFAULT_PREFS },
  printOptions: {
    paper: "a4",
    orientation: "portrait",
    margin: 18,
    fontSizePt: 11,
    lineHeight: 1.6,
    showToc: true,
    showPageNumbers: true,
    showFooter: true,
  },
  printMode: "print",
  docName: "document.md",
  toc: [],
  els: {} as AppElements,
};

/** Look up a required element — a missing id means the shell and code disagree. */
export function requireEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error("缺少元素 #" + id);
  return el as T;
}

/** Collect every element the app talks to. */
export function collectElements(): AppElements {
  return {
    editor: requireEl<HTMLTextAreaElement>("editor"),
    preview: requireEl("preview"),
    printToc: requireEl("printToc"),
    printFooter: requireEl("printFooter"),
    printStyle: requireEl<HTMLStyleElement>("printOptions"),
    editorPane: requireEl("editorPane"),
    previewPane: requireEl("previewPane"),
    outline: requireEl("outline"),
    outlineCount: requireEl("outlineCount"),
    sidebarBtn: requireEl<HTMLButtonElement>("sidebarBtn"),
    viewSeg: requireEl("viewSeg"),
    docName: requireEl("docName"),
    statChars: requireEl("statChars"),
    statLines: requireEl("statLines"),
    statHeadings: requireEl("statHeadings"),
    statTables: requireEl("statTables"),
    statSaved: requireEl("statSaved"),
    toastEl: requireEl("toast"),
    fileMenuBtn: requireEl<HTMLButtonElement>("fileMenuBtn"),
    fileMenu: requireEl("fileMenu"),
    importBtn: requireEl<HTMLButtonElement>("importBtn"),
    exportBtn: requireEl<HTMLButtonElement>("exportBtn"),
    exportBtnTop: requireEl<HTMLButtonElement>("exportBtnTop"),
    printBtn: requireEl<HTMLButtonElement>("printBtn"),
    resetBtn: requireEl<HTMLButtonElement>("resetBtn"),
    settingsBtn: requireEl<HTMLButtonElement>("settingsBtn"),
    settingsPanel: requireEl("settingsPanel"),
    themeSelect: requireEl<HTMLSelectElement>("themeSelect"),
    fontSelect: requireEl<HTMLSelectElement>("fontSelect"),
    fontSizeInput: requireEl<HTMLInputElement>("fontSizeInput"),
    fontSizeOutput: requireEl<HTMLOutputElement>("fontSizeOutput"),
    syncScrollInput: requireEl<HTMLInputElement>("syncScrollInput"),
    exportModal: requireEl("exportModal"),
    exportName: requireEl<HTMLInputElement>("exportName"),
    exportFormat: requireEl("exportFormat"),
    exportHint: requireEl("exportHint"),
    exportCancel: requireEl<HTMLButtonElement>("exportCancel"),
    exportOk: requireEl<HTMLButtonElement>("exportOk"),
    printModal: requireEl("printModal"),
    printTitle: requireEl("printTitle"),
    printHint: requireEl("printHint"),
    printPaper: requireEl("printPaper"),
    printOrient: requireEl("printOrient"),
    printMargin: requireEl<HTMLInputElement>("printMargin"),
    printMarginOutput: requireEl<HTMLOutputElement>("printMarginOutput"),
    printFontSize: requireEl<HTMLInputElement>("printFontSize"),
    printFontSizeOutput: requireEl<HTMLOutputElement>("printFontSizeOutput"),
    printTocInput: requireEl<HTMLInputElement>("printTocInput"),
    printNumbersInput: requireEl<HTMLInputElement>("printNumbersInput"),
    printFooterInput: requireEl<HTMLInputElement>("printFooterInput"),
    printCancel: requireEl<HTMLButtonElement>("printCancel"),
    printOk: requireEl<HTMLButtonElement>("printOk"),
    confirmModal: requireEl("confirmModal"),
    confirmTitle: requireEl("confirmTitle"),
    confirmText: requireEl("confirmText"),
    confirmCancel: requireEl<HTMLButtonElement>("confirmCancel"),
    confirmOk: requireEl<HTMLButtonElement>("confirmOk"),
    fileInput: requireEl<HTMLInputElement>("fileInput"),
    dropHint: requireEl("dropHint"),
    themeColorMeta: requireEl<HTMLMetaElement>("themeColor"),
  };
}
