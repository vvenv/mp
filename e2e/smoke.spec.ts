import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.waitForSelector("#preview h1");
});

test("renders the sample document with tables and an outline", async ({ page }) => {
  await expect(page.locator("#preview h1")).toHaveText(/欢迎使用 mp/);
  await expect(page.locator("#preview table").first()).toBeVisible();
  await expect(page.locator("#preview pre.code-block").first()).toBeVisible();
  await expect(page.locator("#outline a").first()).toBeVisible();
  await expect(page.locator("#outline a").first()).toHaveText(/欢迎使用 mp/);
});

test("typing re-renders the preview", async ({ page }) => {
  await page.locator("#editor").fill("# 新标题\n\n正文段落。");
  await expect(page.locator("#preview h1")).toHaveText("新标题");
  await expect(page.locator("#preview p").first()).toHaveText("正文段落。");
  await expect(page.locator("#outline a").first()).toHaveText("新标题");
});

test("switches between editor and preview views", async ({ page }) => {
  await expect(page.locator("#editorPane")).toBeVisible();
  await page.locator('#viewSeg button[data-value="preview"]').click();
  await expect(page.locator("body")).toHaveAttribute("data-view", "preview");
  await expect(page.locator("#editorPane")).toBeHidden();
  await expect(page.locator("#previewPane")).toBeVisible();
  await page.locator('#viewSeg button[data-value="edit"]').click();
  await expect(page.locator("#previewPane")).toBeHidden();
});

test("clicking an outline entry scrolls the preview", async ({ page }) => {
  const links = page.locator("#outline a");
  await links.nth(1).click();
  await expect(page.locator("#outline a.active")).toHaveCount(1);
});

test("clicking an outline entry scrolls the editor to the same line", async ({ page }) => {
  const filler = Array.from({ length: 60 }, (_, i) => "第 " + (i + 1) + " 行");
  await page
    .locator("#editor")
    .fill(["# 标题", "", ...filler, "", "## 第二标题", "", "第二段"].join("\n"));
  await expect(page.locator("#preview h1")).toHaveText("标题");
  await expect(page.locator("#preview h2")).toHaveText("第二标题");
  await page.locator("#outline a").nth(1).click();
  await expect(page.locator("#outline a.active")).toHaveText("第二标题");
  // The editor must have scrolled down to the heading's source line.
  await expect
    .poll(async () => page.locator("#editor").evaluate((el) => el.scrollTop), { timeout: 5000 })
    .toBeGreaterThan(0);
});

test("scrolls the editor smoothly, not in one jump", async ({ page }) => {
  const filler = Array.from({ length: 60 }, (_, i) => "第 " + (i + 1) + " 行");
  await page
    .locator("#editor")
    .fill(["# 标题", "", ...filler, "", "## 第二标题", "", "第二段"].join("\n"));
  await expect(page.locator("#preview h1")).toHaveText("标题");
  await expect(page.locator("#preview h2")).toHaveText("第二标题");
  await page.locator("#outline a").nth(1).click();
  const samples = await page.evaluate(async () => {
    const el = document.getElementById("editor") as HTMLTextAreaElement;
    const values: number[] = [];
    const start = performance.now();
    return new Promise<number[]>((resolve) => {
      const tick = () => {
        values.push(el.scrollTop);
        if (performance.now() - start < 600) requestAnimationFrame(tick);
        else resolve(values);
      };
      requestAnimationFrame(tick);
    });
  });
  // A single jump would produce one distinct value; an animation produces many.
  expect(new Set(samples.map((value) => Math.round(value))).size).toBeGreaterThan(5);
  expect(samples[samples.length - 1]).toBeGreaterThan(0);
});

test("exports a standalone HTML file", async ({ page }) => {
  await page.locator("#exportBtnTop").click();
  await expect(page.locator("#exportModal")).toHaveClass(/show/);
  await page.locator('#exportFormat button[data-value="html"]').click();
  const waitForDownload = page.waitForEvent("download");
  await page.locator("#exportOk").click();
  const download = await waitForDownload;
  expect(download.suggestedFilename()).toMatch(/\.html$/);
});

test("exports a Word document", async ({ page }) => {
  await page.locator("#exportBtnTop").click();
  await page.locator('#exportFormat button[data-value="docx"]').click();
  const waitForDownload = page.waitForEvent("download");
  await page.locator("#exportOk").click();
  const download = await waitForDownload;
  expect(download.suggestedFilename()).toMatch(/\.docx$/);
});

test("prints the preview with the chosen page setup", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __printed?: number }).__printed = 0;
    window.print = () => {
      (window as unknown as { __printed?: number }).__printed =
        ((window as unknown as { __printed?: number }).__printed ?? 0) + 1;
    };
  });
  await page.reload();
  await page.waitForSelector("#preview h1");
  await page.locator("#fileMenuBtn").click();
  await page.locator("#printBtn").click();
  await expect(page.locator("#printModal")).toHaveClass(/show/);
  // A4 and 纵向 are the defaults and must be highlighted.
  await expect(page.locator('#printPaper button[data-value="a4"]')).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.locator('#printOrient button[data-value="portrait"]')).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await page.locator('#printPaper button[data-value="a5"]').click();
  await page.locator("#printOk").click();
  const printed = await page.evaluate(
    () => (window as unknown as { __printed?: number }).__printed,
  );
  expect(printed).toBe(1);
  const css = await page.locator("#printOptions").textContent();
  expect(css).toContain("size: a5");
  await expect(page.locator("#printToc")).toHaveClass(/show/);
});

test("exports PDF with A4 portrait", async ({ page }) => {
  await page.addInitScript(() => {
    window.print = () => {
      /* the browser print dialog is not available in tests */
    };
  });
  await page.reload();
  await page.waitForSelector("#preview h1");

  // Pick another paper first — the PDF export must fall back to A4 portrait.
  await page.locator("#fileMenuBtn").click();
  await page.locator("#printBtn").click();
  await page.locator('#printPaper button[data-value="a5"]').click();
  await page.locator('#printOrient button[data-value="landscape"]').click();
  await page.locator("#printCancel").click();

  await page.locator("#exportBtnTop").click();
  await page.locator('#exportFormat button[data-value="pdf"]').click();
  await page.locator("#exportOk").click();
  await expect(page.locator("#printModal")).toHaveClass(/show/);
  await expect(page.locator('#printPaper button[data-value="a4"]')).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.locator('#printOrient button[data-value="portrait"]')).toHaveAttribute(
    "aria-checked",
    "true",
  );
});

test("imports a Markdown file from disk", async ({ page }) => {
  await page.setInputFiles("#fileInput", {
    name: "导入测试.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("# 导入的文档\n\n导入正文。", "utf-8"),
  });
  // The sample document is still loaded, so overwriting asks for confirmation.
  await expect(page.locator("#confirmModal")).toHaveClass(/show/);
  await page.locator("#confirmOk").click();
  await expect(page.locator("#preview h1")).toHaveText("导入的文档");
  await expect(page.locator("#docName")).toHaveText("导入测试.md");
});

test("stores the document locally and restores it", async ({ page }) => {
  await page.locator("#editor").fill("# 持久化测试\n\n内容");
  await page.waitForTimeout(900);
  await page.reload();
  await expect(page.locator("#editor")).toHaveValue(/# 持久化测试/);
});
