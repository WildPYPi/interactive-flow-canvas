# Interactive Flow Canvas（交互式流程画板构建器）

一套**零依赖、单文件、可编辑、可扩展、可无遮挡全屏演示**的交互式流程画板 HTML 模板与标准化 AI Skill。

适用于业务流程图、白板数字化、系统架构图、泳道图、As-Is / To-Be 线上迁移蓝图等可视化建模场景。

---

## 核心特性

- **零依赖单文件 HTML 画板**：双击浏览器直接打开，无需 Node / 构建环境，单文件发给同事即开即看。
- **沉浸式无遮挡全屏演示（`⛶ 全屏演示`）**：隐藏全部工具栏与面板，支持鼠标滚轮以光标为中心缩放、左键自由拖拽平移、双击空白或按 `0`/`R` 重置视图、`Esc` 退出。
- **直观的在线编排**：
  - 双击画布空白处新建节点，双击节点文字原位编辑
  - 拖拽节点排版（4px 网格吸附）、多视图页签管理、`Ctrl+Z` / `Ctrl+Y` 撤销重做
  - 可拖拽、可缩放的分组 / 泳道区域（Zone）
  - 选中连线后拖动曲线中点**蓝色圆点**自由调整拐点与弧度（双击恢复直线）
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
├── README.md                                # 项目说明
├── references/
│   └── schema-and-examples.md               # 标准 JSON Schema 与防重叠排版公式
├── resources/
│   └── flow-canvas-template.html            # 纯净空白可复用交互画板模板
└── portable/
    └── interactive-flow-canvas-skill.md     # 合并版单文件 Skill（适合直接发给任意网页 AI）
```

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
