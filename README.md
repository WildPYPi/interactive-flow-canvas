# Interactive Flow Canvas（交互式流程画板构建器）

[简体中文](./README.md) | [English](./README.en.md)

一套**零依赖、单文件、可编辑、可扩展、可无遮挡全屏演示**的交互式流程画板 HTML 模板与标准化 AI Skill。

适用于业务流程图、白板数字化、系统架构图、泳道图、As-Is / To-Be 线上迁移蓝图等可视化建模场景。

---

## 核心特性

- **零依赖单文件 HTML 画板**：双击浏览器直接打开，无需 Node / 构建环境，单文件发给同事即开即看。
- **沉浸式无遮挡全屏演示（`⛶ 全屏演示`）**：隐藏全部工具栏与面板；支持 **`←`/`→`、`PageUp`/`PageDown`、`1`–`9` 键盘翻页**及**鼠标贴底边缘自动浮出/移开隐藏的极简切页条**，配合鼠标滚轮缩放、左键自由拖拽平移、双击空白或按 `0`/`R` 重置视图、`Esc` 退出。
- **直观的在线编排**：
  - 独立第二行整宽视图页签栏，轻松承载多页签切换、新建、重命名与删除（全屏演示时自动隐藏）
  - 双击画布空白处新建节点，双击节点文字原位编辑；卡片标签自动继承主题色系，并支持 `标签:color` 独立上色
  - 拖拽节点排版（4px 网格吸附）、`Ctrl+Z` / `Ctrl+Y` 撤销重做
  - 可拖拽、可缩放的分组 / 泳道区域（Zone）；区域标题独立置顶并带磨砂底垫，穿行线条自动置底淡化不压字
  - 上下重叠节点自动垂直拉直连线，选中连线后拖动曲线中点**蓝色圆点**自由调整拐点与弧度（双击恢复直线）
- **聚合式单一导出菜单（`📤 导出 ▾`）**：
  1. `💾 保存独立新版 HTML (.html)`（`Ctrl+S`）— 打包全部修改为新独立文件，双击即最新版
  2. `📝 Markdown 文档 (.md)` — 含 Mermaid 代码块、分区说明、节点详情表与流转清单
  3. `🔀 Mermaid 源码 (.mmd)` — 兼容飞书 `/mermaid`、Notion、GitHub
  4. `🖼️ 高清 SVG 矢量图 (.svg)` — 保留自定义曲线拐点与布局
  5. `📦 JSON 存档 / 导入 (.json)` — 支持文件上传与粘贴导入，跨 AI 零误差复现

---

## 目录结构

```text
interactive-flow-canvas/
├── SKILL.md                                 # Antigravity / Agent 标准 Skill 主指令
├── README.md / README.en.md                 # 中英文项目说明
├── .gitattributes                           # GitHub Linguist 源码语言识别配置
├── src/                                     # 模块化源码（编辑入口）
│   ├── index.html                           # 页面结构骨架
│   ├── canvas.css                           # 样式、主题配色与全屏布局
│   └── canvas.js                            # 核心交互引擎与 5 合 1 导出器
├── scripts/
│   └── build.js                             # 零依赖打包脚本（构建单文件模板与便携 Skill）
├── references/
│   └── schema-and-examples.md               # 标准 JSON Schema 与防重叠排版公式
├── resources/
│   └── flow-canvas-template.html            # 自动打包生成的单文件纯净画板模板
└── portable/
    └── interactive-flow-canvas-skill.md     # 自动合并生成的跨 AI 单文件 Skill
```

修改 `src/` 源码或文档后，运行 `node scripts/build.js` 即可一键重新生成单文件模板并校验语法。

---

## 使用方式

### 1. 在 Antigravity 中安装为全局 Skill
将本仓库克隆到全局自动发现目录：

```bash
git clone https://github.com/WildPYPi/interactive-flow-canvas.git ~/.gemini/config/skills/interactive-flow-canvas
```

之后在任意新对话中说「用 `interactive-flow-canvas` 帮我画……」即可自动触发。

### 2. 直接作为本地空白画板使用
双击打开 `resources/flow-canvas-template.html` 即可开始绘制，编辑完成后按 `Ctrl+S` 保存为包含最新内容的独立新版 HTML。

### 3. 配合其他 AI（ChatGPT / Claude / Kimi / Cursor 等）使用
将 `portable/interactive-flow-canvas-skill.md` 发给任意 AI，让它按规范输出 JSON，再在空白画板中点击 **`📤 导出 ▾` → `📦 JSON 存档 / 导入`** 粘贴应用即可 100% 一致渲染。
