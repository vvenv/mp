<div align="center">

# mp

**Markdown 预览、打印与导出。**

纯客户端 · 可离线 · 无账号 · 纯静态托管

</div>

## 特性

- **实时预览**：左边写 Markdown，右边出结果；GFM 表格、任务列表、删除线、代码块都支持
- **目录导航**：自动提取标题层级，侧边栏点击跳转，滚动位置高亮
- **打印排版**：A4 / Letter / A5、横纵向、页边距、正文字号都能调；标题、表格、代码块不跨页断开
- **导出 PDF**：走浏览器原生打印管线，文字保持矢量，中文不会变成方块
- **导出 DOCX**：Word 文档，标题、列表、代码块与表格都保留结构，还带可点击的目录；纯前端生成，不经过服务器
- **导出 HTML**：单个文件、内嵌样式、带目录，离线打开或直接发给别人都能看
- **本地自动保存**：内容与偏好写在浏览器 `localStorage`，不上传任何地方
- **PWA 离线**：首次打开后可安装到桌面，断网照常用
- **主题与字体**：浅色 / 深色 / 跟随系统，四套字体预设与字号调节
- **纯客户端**：没有后端、没有账号、没有遥测，所有转换都在浏览器里完成

## 使用

打开页面即可，没有文档时会显示内置示例。左侧直接改 Markdown，右侧实时预览。

- **导入**：菜单「导入 Markdown」，或把 `.md` 文件拖进窗口
- **打印**：菜单「打印…」设置纸张后调出打印对话框
- **导出**：菜单「导出…」选择 HTML / DOCX / PDF / Markdown

### 常用操作

| 操作 | 快捷键 | 说明 |
| --- | --- | --- |
| 打印 | ⌘P / Ctrl+P | 打开打印设置 |
| 导出 | ⌘E / Ctrl+E | 打开导出对话框 |
| 保存源文件 | ⌘S / Ctrl+S | 导出当前 Markdown |
| 加粗 | ⌘B / Ctrl+B | 选中文字后加粗 |
| 斜体 | ⌘I / Ctrl+I | 选中文字后斜体 |
| 插入链接 | ⌘K / Ctrl+K | 选中文字或定位光标 |
| 切换视图 | ⌘\\ / Ctrl+\\ | 编辑 / 分栏 / 预览 |
| 缩进 | Tab / ⇧Tab | 当前行或选中行缩进 / 反缩进 |
| 续行 | Enter | 在列表项里回车会自动续上序号 |

### PDF 是怎么导出的

PDF 走的是浏览器自己的打印引擎。点「导出 PDF」先弹出打印设置（纸张、方向、页边距、字号、
是否带目录和页码），确认后调起浏览器打印对话框，在对话框的目标位置选 **「另存为 PDF」** 即可拿到文件。

这样做的好处是文字始终是矢量的（放大不糊）、中文字体由系统提供（不会出现缺字方块）、
文件体积小，而且不需要往应用里塞几 MB 的字体文件。代价是要多在打印对话框里点一次。

导出 PDF 默认用 **A4 + 纵向**，每次打开导出面板都会回到这个设置；纸张、方向、页边距和字号
都可以在面板里改，改动会写进 `@page` 规则，浏览器按这个尺寸出图。

打印排版本身由 `src/styles/print.css` 控制：打印时隐藏工具栏、侧栏和编辑器，只留预览内容，
深色主题会被强制换成白底黑字，标题与表格用 `break-inside: avoid` 保证不被切断。

### DOCX 里都有什么

导出的 Word 文档按这个结构组织：

| 部分 | 内容 |
| --- | --- |
| 目录 | 文档里所有标题及其层级，点击可跳到对应章节 |
| 正文 | 标题、段落、列表、引用、代码块与表格，按 Markdown 结构一一对应 |

几个细节：

- 标题套用 Word 内置的「标题 1～6」样式，导航窗格和目录都能直接用
- 表格保留列对齐，表头加粗并设为跨页重复
- 列表保留嵌套层级，每个有序列表各自从 1 重新编号
- 行内格式（粗体、斜体、删除线、行内代码、链接）都会带过去
- 代码块用等宽字体加浅灰底纹和边框，与网页预览的观感一致
- 页脚有文档标题和页码

文档在浏览器里直接拼出来：`src/core/docx.ts` 生成 WordprocessingML，`src/core/zip.ts` 把它封成
ZIP，所以不依赖任何第三方 Word 库。

## 本地开发

用 **Vite + TypeScript** 构建：

```sh
pnpm install
pnpm dev          # http://localhost:4174
```

生产构建产物在 `dist/`（纯静态，可直接托管）：

```sh
pnpm build
pnpm preview      # 预览 dist/
```

其它脚本：

```sh
pnpm test         # Vitest 单元测试（core）
pnpm test:e2e     # Playwright 冒烟
pnpm typecheck
pnpm lint
```

## 目录

```
index.html              # Vite 入口（FOUC 主题脚本 + 壳 markup）
src/
  core/                 # 纯逻辑，可单测，不碰 DOM
    render.ts           # marked 渲染：标题锚点、目录、表格、代码块
    blocks.ts           # Markdown → 扁平块模型（导出 DOCX 用）
    docx.ts             # 生成 .docx（WordprocessingML）
    zip.ts              # 最小 ZIP 写入器
    export-html.ts      # 单文件 HTML 导出
    doc-css.ts          # 导出文档的样式与打印规则
    prefs.ts            # 主题、字体、偏好与本地存储
  app/                  # 页面 UI：main / bootstrap / editor / preview / chrome / io
  styles/               # tokens / app / print
  sw.ts                 # Service Worker（vite-plugin-pwa injectManifest）
public/                 # 静态资源：icon、manifest
test/                   # Vitest
e2e/                    # Playwright
```

## 自行部署

`pnpm build` 后把 `dist/` 同步到任意静态托管即可，不需要任何服务端能力。

## 许可

[MIT](LICENSE)
