/** Import, export, print and local persistence. */
import {
  buildDocx,
  buildHtmlDocument,
  DOCX_MIME,
  documentTitle,
  parseBlocks,
  renderMarkdown,
} from "../core";
import { app } from "./state";
import { getSegValue, setSegValue, toast } from "./chrome";
import { renderNow, renderPrintFooter } from "./preview";

interface ExportFormat {
  id: string;
  label: string;
  ext: string;
  hint: string;
}

const EXPORT_FORMATS: ExportFormat[] = [
  {
    id: "html",
    label: "HTML",
    ext: ".html",
    hint: "单个 HTML 文件，内嵌样式与目录，可离线打开或直接发给别人。",
  },
  {
    id: "docx",
    label: "DOCX",
    ext: ".docx",
    hint: "Word 文档：标题、段落、列表、代码块与表格都保留结构，可在 Word 里继续编辑。",
  },
  {
    id: "pdf",
    label: "PDF",
    ext: ".pdf",
    hint: "用打印排版输出，在打印对话框中选择「另存为 PDF」。",
  },
  {
    id: "markdown",
    label: "Markdown",
    ext: ".md",
    hint: "原始 Markdown 源文件。",
  },
];

const SAVE_EXT = "md|markdown|txt|html|docx|pdf";

/* ---------- helpers ---------- */

export function normalizeBaseName(name: string): string {
  const raw = String(name || "document").trim() || "document";
  const base = raw.replace(new RegExp("\\.(?:" + SAVE_EXT + ")$", "i"), "");
  const safe = base.replace(/[\\/:*?"<>|]+/g, "-").trim() || "document";
  return safe;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Ask the user to confirm an action. Resolves false when dismissed. */
export function confirmAction(title: string, text: string, okLabel = "确定"): Promise<boolean> {
  return new Promise((resolve) => {
    app.els.confirmTitle.textContent = title;
    app.els.confirmText.textContent = text;
    app.els.confirmOk.textContent = okLabel;
    app.els.confirmModal.classList.add("show");

    const finish = (result: boolean) => {
      app.els.confirmModal.classList.remove("show");
      app.els.confirmOk.removeEventListener("click", onOk);
      app.els.confirmCancel.removeEventListener("click", onCancel);
      resolve(result);
    };
    const onOk = () => finish(true);
    const onCancel = () => finish(false);
    app.els.confirmOk.addEventListener("click", onOk);
    app.els.confirmCancel.addEventListener("click", onCancel);
  });
}

/* ---------- local persistence ---------- */

let saveTimer = 0;

export function saveLocal(): void {
  try {
    localStorage.setItem(
      "mp.wenfu.dev/document",
      JSON.stringify({
        name: app.docName,
        source: app.els.editor.value,
        updatedAt: Date.now(),
      }),
    );
    app.els.statSaved.textContent = "已保存到本地";
  } catch {
    app.els.statSaved.textContent = "本地存储不可用";
  }
}

export function scheduleSave(): void {
  window.clearTimeout(saveTimer);
  app.els.statSaved.textContent = "编辑中…";
  saveTimer = window.setTimeout(saveLocal, 600);
}

/* ---------- document source ---------- */

export function applySource(source: string, name?: string): void {
  app.els.editor.value = source;
  if (name) {
    app.docName = name.replace(/\.(markdown)$/i, ".md");
    app.els.docName.textContent = app.docName;
  }
  const { toc } = renderMarkdown(source);
  document.title = documentTitle(toc, app.docName) + " · mp";
  renderNow();
  renderPrintFooter(documentTitle(toc, app.docName), new Date());
  saveLocal();
}

export async function importFile(file: File): Promise<void> {
  const name = file.name || "document.md";
  if (!/\.(md|markdown|txt)$/i.test(name) && !/^text\//.test(file.type)) {
    toast("请选择 Markdown 或纯文本文件");
    return;
  }
  const source = await file.text();
  const current = app.els.editor.value.trim();
  if (current && current !== source.trim()) {
    const ok = await confirmAction(
      "覆盖当前文档？",
      "导入「" + name + "」会替换编辑器里的内容。",
      "覆盖导入",
    );
    if (!ok) return;
  }
  applySource(source, name);
  toast("已导入 " + name);
}

export async function importFiles(files: FileList | File[]): Promise<void> {
  const list = Array.from(files);
  if (!list.length) return;
  await importFile(list[0]);
}

export async function requestReset(): Promise<void> {
  const ok = await confirmAction(
    "重置文档？",
    "会清除本地保存的文档并恢复到示例内容，此操作不可撤销。",
    "重置",
  );
  if (!ok) return;
  try {
    localStorage.removeItem("mp.wenfu.dev/document");
  } catch {
    /* storage unavailable */
  }
  applySource("", "document.md");
  toast("已重置");
}

/* ---------- export ---------- */

function buildExportSegments(): void {
  const container = app.els.exportFormat;
  if (container.childElementCount) return;
  for (const format of EXPORT_FORMATS) {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("role", "radio");
    button.dataset.value = format.id;
    button.textContent = format.label;
    button.tabIndex = -1;
    button.addEventListener("click", () => {
      setSegValue(container, format.id);
      updateExportHint(format.id);
    });
    container.appendChild(button);
  }
}

function updateExportHint(id: string): void {
  const format = EXPORT_FORMATS.find((item) => item.id === id);
  app.els.exportHint.textContent = format ? format.hint : "";
}

export function openExportDialog(): void {
  buildExportSegments();
  app.els.exportName.value = normalizeBaseName(app.docName);
  setSegValue(app.els.exportFormat, "html");
  updateExportHint("html");
  app.els.exportModal.classList.add("show");
  app.els.exportName.focus();
  app.els.exportName.select();
}

export function closeExportDialog(): void {
  app.els.exportModal.classList.remove("show");
}

/** Produce the requested export and hand it to the browser. */
export function runExport(id: string): void {
  const format = EXPORT_FORMATS.find((item) => item.id === id);
  if (!format) return;
  const base = normalizeBaseName(app.els.exportName.value || app.docName);
  const source = app.els.editor.value;

  if (format.id === "markdown") {
    downloadBlob(
      new Blob([source], { type: "text/markdown;charset=utf-8" }),
      base + format.ext,
    );
    toast("已导出 " + base + format.ext);
    return;
  }

  if (format.id === "html") {
    const html = buildHtmlDocument(source, {
      title: base,
      includeToc: true,
      includeSource: true,
    });
    downloadBlob(new Blob([html], { type: "text/html;charset=utf-8" }), base + format.ext);
    toast("已导出 " + base + format.ext);
    return;
  }

  if (format.id === "docx") {
    const blocks = parseBlocks(source);
    if (!blocks.length) {
      toast("文档里没有可导出的内容");
      return;
    }
    const bytes = buildDocx(blocks, { title: base });
    downloadBlob(new Blob([bytes], { type: DOCX_MIME }), base + format.ext);
    toast("已导出 " + base + format.ext);
    return;
  }

  if (format.id === "pdf") {
    openPrintDialog("pdf");
  }
}

/** Save the raw Markdown source. */
export function saveMarkdown(): void {
  const base = normalizeBaseName(app.docName);
  downloadBlob(
    new Blob([app.els.editor.value], { type: "text/markdown;charset=utf-8" }),
    base + ".md",
  );
  toast("已导出 " + base + ".md");
}

/* ---------- print ---------- */

/** Write the @page geometry and print typography into the live stylesheet. */
export function applyPrintOptionsStyle(): void {
  const options = app.printOptions;
  const lines = [
    "@page {",
    "  size: " + options.paper + " " + options.orientation + ";",
    "  margin: " + options.margin + "mm;",
  ];
  if (options.showPageNumbers) {
    lines.push('  @bottom-center { content: counter(page) " / " counter(pages); font-size: 9pt; color: #8b949e; }');
  }
  lines.push("}");
  lines.push(
    ":root { --print-size: " + options.fontSizePt + "pt; --print-leading: " + options.lineHeight + "; }",
  );
  app.els.printStyle.textContent = lines.join("\n");
}

export function openPrintDialog(mode: "print" | "pdf" = "print"): void {
  app.printMode = mode;
  if (mode === "pdf") {
    // A PDF export always starts from A4 portrait.
    app.printOptions.paper = "a4";
    app.printOptions.orientation = "portrait";
  }
  app.els.printTitle.textContent = mode === "pdf" ? "导出 PDF" : "打印设置";
  app.els.printOk.textContent = mode === "pdf" ? "导出 PDF" : "打印";
  app.els.printHint.textContent =
    mode === "pdf"
      ? "用浏览器自带的打印管线生成：点「导出 PDF」后在打印对话框里把目标选为「另存为 PDF」。"
      : "用浏览器自带的打印管线输出，文字保持矢量、中文不会缺字。";
  buildPrintSegments();
  app.els.printMargin.value = String(app.printOptions.margin);
  app.els.printMarginOutput.value = app.printOptions.margin + "mm";
  app.els.printFontSize.value = String(app.printOptions.fontSizePt);
  app.els.printFontSizeOutput.value = app.printOptions.fontSizePt + "pt";
  app.els.printTocInput.checked = app.printOptions.showToc;
  app.els.printNumbersInput.checked = app.printOptions.showPageNumbers;
  app.els.printFooterInput.checked = app.printOptions.showFooter;
  app.els.printModal.classList.add("show");
}

export function closePrintDialog(): void {
  app.els.printModal.classList.remove("show");
}

function buildPrintSegments(): void {
  const papers = [
    { id: "a4", label: "A4" },
    { id: "letter", label: "Letter" },
    { id: "a5", label: "A5" },
  ];
  const orientations = [
    { id: "portrait", label: "纵向" },
    { id: "landscape", label: "横向" },
  ];
  if (!app.els.printPaper.childElementCount) {
    for (const option of papers) {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("role", "radio");
      button.dataset.value = option.id;
      button.textContent = option.label;
      button.tabIndex = -1;
      button.addEventListener("click", () => {
        setSegValue(app.els.printPaper, option.id);
        app.printOptions.paper = option.id as typeof app.printOptions.paper;
      });
      app.els.printPaper.appendChild(button);
    }
    for (const option of orientations) {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("role", "radio");
      button.dataset.value = option.id;
      button.textContent = option.label;
      button.tabIndex = -1;
      button.addEventListener("click", () => {
        setSegValue(app.els.printOrient, option.id);
        app.printOptions.orientation = option.id as typeof app.printOptions.orientation;
      });
      app.els.printOrient.appendChild(button);
    }
  }
  // Mark the current value only after the buttons exist, so the default
  // (A4 / 纵向) is actually highlighted instead of leaving the row empty.
  setSegValue(app.els.printPaper, app.printOptions.paper);
  setSegValue(app.els.printOrient, app.printOptions.orientation);
}

/** Read the settings form into the print options. */
export function readPrintOptions(): void {
  app.printOptions.margin = Number(app.els.printMargin.value);
  app.printOptions.fontSizePt = Number(app.els.printFontSize.value);
  app.printOptions.showToc = app.els.printTocInput.checked;
  app.printOptions.showPageNumbers = app.els.printNumbersInput.checked;
  app.printOptions.showFooter = app.els.printFooterInput.checked;
  app.printOptions.paper = getSegValue(
    app.els.printPaper,
    app.printOptions.paper,
  ) as typeof app.printOptions.paper;
  app.printOptions.orientation = getSegValue(
    app.els.printOrient,
    app.printOptions.orientation,
  ) as typeof app.printOptions.orientation;
}

export function confirmPrint(): void {
  readPrintOptions();
  closePrintDialog();
  doPrint();
}

/**
 * Print the live preview through the browser's own print pipeline.
 * Called straight from a click handler so the print dialog is never blocked.
 */
export function doPrint(): void {
  applyPrintOptionsStyle();
  const { toc } = renderMarkdown(app.els.editor.value);
  app.els.printToc.classList.toggle("show", app.printOptions.showToc && toc.length > 0);
  app.els.printFooter.classList.toggle("show", app.printOptions.showFooter);
  renderPrintFooter(documentTitle(toc, app.docName), new Date());
  window.print();
}
