/** Application start-up: load state, wire events, register the service worker. */
import { SAMPLE_NAME, SAMPLE_SOURCE, readDoc, readPrefs } from "../core";
import { app, collectElements } from "./state";
import { installChrome } from "./chrome";
import { installEditor } from "./editor";
import { installPreviewEvents, renderNow, renderPrintFooter, scheduleRender } from "./preview";
import {
  closeExportDialog,
  closePrintDialog,
  confirmPrint,
  importFiles,
  openExportDialog,
  openPrintDialog,
  requestReset,
  runExport,
  saveLocal,
  scheduleSave,
} from "./io";
import { getSegValue } from "./chrome";
import { renderMarkdown, documentTitle } from "../core";

function updateDocumentTitle(): void {
  const { toc } = renderMarkdown(app.els.editor.value);
  document.title = documentTitle(toc, app.docName) + " · mp";
}

function installFileEvents(): void {
  app.els.importBtn.addEventListener("click", () => {
    app.els.fileInput.click();
  });

  app.els.fileInput.addEventListener("change", () => {
    if (app.els.fileInput.files && app.els.fileInput.files.length) {
      void importFiles(app.els.fileInput.files);
    }
    app.els.fileInput.value = "";
  });

  let dragDepth = 0;
  window.addEventListener("dragenter", (event) => {
    event.preventDefault();
    dragDepth += 1;
    document.body.classList.add("dragging-file");
  });
  window.addEventListener("dragover", (event) => {
    event.preventDefault();
  });
  window.addEventListener("dragleave", (event) => {
    event.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) document.body.classList.remove("dragging-file");
  });
  window.addEventListener("drop", (event) => {
    event.preventDefault();
    dragDepth = 0;
    document.body.classList.remove("dragging-file");
    const files = event.dataTransfer?.files;
    if (files && files.length) void importFiles(files);
  });
}

function installActionEvents(): void {
  app.els.exportBtn.addEventListener("click", openExportDialog);
  app.els.exportBtnTop.addEventListener("click", openExportDialog);
  app.els.printBtn.addEventListener("click", () => openPrintDialog("print"));
  app.els.resetBtn.addEventListener("click", () => void requestReset());

  app.els.exportCancel.addEventListener("click", closeExportDialog);
  app.els.exportOk.addEventListener("click", () => {
    const format = getSegValue(app.els.exportFormat, "html");
    closeExportDialog();
    runExport(format);
  });

  app.els.printCancel.addEventListener("click", closePrintDialog);
  app.els.printOk.addEventListener("click", confirmPrint);

  app.els.editor.addEventListener("input", () => {
    scheduleSave();
    updateDocumentTitle();
  });

  window.addEventListener("beforeunload", () => {
    saveLocal();
  });
}

function registerServiceWorker(): void {
  if (!("serviceWorker" in navigator)) return;
  if (!import.meta.env.PROD) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* offline support is optional */
    });
  });
}

/** Boot the application. */
export function boot(): void {
  app.els = collectElements();
  app.prefs = readPrefs();

  const stored = readDoc();
  app.docName = stored ? stored.name : SAMPLE_NAME;
  app.els.editor.value = stored ? stored.source : SAMPLE_SOURCE;
  app.els.docName.textContent = app.docName;

  installChrome();
  installPreviewEvents();
  installEditor();
  installFileEvents();
  installActionEvents();

  renderNow();
  updateDocumentTitle();
  renderPrintFooter(documentTitle(renderMarkdown(app.els.editor.value).toc, app.docName), new Date());
  if (!stored) scheduleRender(0);
  registerServiceWorker();
}
