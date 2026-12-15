---
name: interactive-flow-canvas
description: >-
  Build editable, extensible, zero-dependency interactive HTML flowcharts, business
  process maps, system architecture diagrams, and migration blueprints using a
  standardized reusable canvas template. Use whenever the user asks to visualize
  workflows, whiteboards, business prototypes, As-Is/To-Be migration diagrams,
  system-vs-offline process flows, swimlane diagrams, or reusable interactive
  flow boards.
---

# Interactive Flow Canvas（交互式流程画板构建器）

本 Skill 定义了一套**零依赖、单文件、可编辑、可扩展、可无遮挡全屏演示**的可视化流程画板标准。无论是在 Antigravity 的任意新对话中，还是被复制到其他 AI（ChatGPT、Claude、Cursor、Kimi 等）中使用，都必须严格遵循本规范，确保产出的画板在外观、交互和导出能力上完全一致。

---

## 一、调用方式（两种模式，保证 100% 一致性）

### 模式 A：有本地文件访问能力（Antigravity / Cursor / Claude Code 等，首选）

1. **直接复用内置引擎模板**：复制本 Skill 目录下的纯净模板 `./resources/flow-canvas-template.html` 到目标项目目录（例如 `index.html`）。**不要重写画板核心 HTML/CSS/JS 引擎**，以确保交互、样式、导出与全屏体验 100% 像素级一致。
2. **构造标准状态 JSON**：根据用户提供的业务流程、白板图片或需求文档，严格按照 [Schema 与排版规范](./references/schema-and-examples.md) 生成完整的状态 JSON（支持多视图，如「现状 As-Is」+「目标 To-Be」）。
3. **注入内嵌数据**：
   - 将 `<title>...</title>` 改为当前项目标题。
   - 将构造好的 JSON 写入 `<script id="embeddedState" type="application/json">...</script>` 标签内（注意如文本含 `</`，需转义为 `<\/`）。
4. **校验输出**：运行 `node` 脚本校验 HTML 中的 `<script>` 语法与 `#embeddedState` 的 JSON 合法性。

### 模式 B：纯对话 AI（无本地文件访问能力时）

若用户只把本 `SKILL.md` 粘贴给网页版 AI：
- **推荐做法（零误差）**：AI 直接严格按下方「三、标准 JSON 数据结构」输出一份完整的 JSON 代码块，用户打开本地空白模板 `flow-canvas-template.html` → 点击右上角 **`📤 导出 ▾` → `📦 JSON 存档 / 导入`** 粘贴并应用，即可 100% 一致渲染，并可点击 **`💾 保存独立新版 HTML`** 固化。
- **独立生成 HTML 时**：必须完整实现下方「二、核心功能与交互契约」的全部条目，不得阉割功能。

---

## 二、核心功能与交互契约（强制标准）

任何使用本 Skill 产出的画板必须具备以下能力：

1. **沉浸式无遮挡全屏演示（`⛶ 全屏演示`）**
   - 触发浏览器全屏（`requestFullscreen()`）并**隐藏全部 UI 元素**（顶部栏、第二行视图页签栏、右侧属性面板、左下角缩放条、选中边框、连线手柄等），做到画面 **100% 零遮挡**。
   - 仅在进入全屏或切换视图页时顶部短暂浮现 1.5–2.6 秒提示胶囊后自动彻底消失。
   - 全屏下必须支持：
     - **视图切页**：`→` / `PageDown` 下一页、`←` / `PageUp` 上一页、`1`–`9` 跳转指定页；**鼠标贴屏幕底部边缘时自动浮出极简半透明切页条，移开立刻隐藏**（平时 100% 零遮挡）。
     - **自由视图操控**：鼠标滚轮以光标为中心无级缩放、鼠标左键拖拽自由平移、双击空白处或按 `0`/`R` 一键适应画面/重置视图、`+`/`-` 缩放、`Esc` 退出全屏演示。
2. **核心在线编排与扩展能力**
   - **独立整宽多视图页签栏（`.viewbar`）**：位于顶栏下方独立第二行（占满 100% 屏宽），支持流畅展示 6～10+ 个视图页签、新建视图、双击重命名与删除视图；进入全屏演示时自动一并隐藏。
   - **节点交互与彩色标签**：拖拽排版（4px 网格吸附）、**双击节点标题或副标题直接原位改字**、双击画布空白处快速新建节点；卡片下方标签默认**自动继承所属卡片主题色系**，并支持 `标签名:color`（`blue|cyan|green|amber|purple|red|slate`）单标签独立上色（导出 Markdown/Mermaid/SVG 时自动隐藏颜色后缀）。
   - **分组/泳道区域（Zone）与防压字分层**：支持新增、拖拽标题移动、拖拽右下角缩放、修改主题色与标题；**区域背景（`z-index: 1`）< 连线层（`z-index: 3`）< 区域标题磨砂顶层（`z-index: 5`）< 节点层（`z-index: 6`）**，任何穿过区域顶部的连线都会自然从标题下方穿过并柔和淡化，绝不压字。
   - **精准连线与拐点拖拽**：上下节点水平存在重叠且未设置 `offsetX` 时，自动沿重叠区**垂直拉直**避免斜扯；支持连线模式创建连线、双击改标签、**选中连线后拖动蓝色圆点自由调节拐点与弯曲度**（双击恢复直线）、支持并行双向偏移（`offsetX`）。
   - **撤销与重做**：支持 `Ctrl+Z` / `Ctrl+Y`（或工具栏按钮）。
3. **聚合式单一导出入口（`📤 导出 ▾`）**
   - 严禁把多个导出按钮平铺在顶栏，必须聚合在同一个 **`📤 导出 ▾`** 下拉菜单中，包含以下 5 项：
     1. **`💾 保存独立新版 HTML (.html)`**（快捷键 `Ctrl+S`）：克隆纯净 DOM 并将最新状态写入 `#embeddedState`，导出后双击即开、发给同事即最新版，无需二次导入。
     2. **`📝 Markdown 文档 (.md)`**：导出包含所有视图的 Mermaid 代码块、分区清单、节点详情表格、角色备注与流转关系的完整 Markdown。
     3. **`🔀 Mermaid 源码 (.mmd)`**：导出当前视图的纯净 Mermaid 流程图源码（兼容飞书 `/mermaid`、Notion、GitHub）。
     4. **`🖼️ 高清 SVG 矢量图 (.svg)`**：完整保留分区、节点、自定义曲线拐点与文字标签的矢量图。
     5. **`📦 JSON 存档 / 导入 (.json)`**：支持导出/复制 JSON、直接选择本地 `.json` 文件上传或粘贴 JSON 一键导入。
4. **建模严谨性原则**
   - **不替用户脑补未定型的技术选型**：若用户未明确说明目标系统或工具载体（例如未确定用多维表格、自建应用还是低代码），应在 `carrier` 中标注「载体待定」，严禁强行写死具体产品形态。
   - **有歧义先提问**：面对手写白板、模糊缩写、未知符号或未说明的角色归属，先向用户核对确认后再生成正式画板。

---

## 三、标准 JSON 数据结构（Schema 摘要）

完整字段说明与排版坐标建议见 [references/schema-and-examples.md](./references/schema-and-examples.md)。

```json
{
  "schemaVersion": "1.0",
  "version": 1,
  "savedAt": 1733900000000,
  "meta": {
    "badge": "FC",
    "title": "项目流程画板标题",
    "subtitle": "一句话副标题说明"
  },
  "activeViewId": "v_asis",
  "views": [
    {
      "id": "v_asis",
      "name": "现状流程（As-Is）",
      "zones": [
        {
          "id": "z_1",
          "title": "区域名称",
          "subtitle": "区域说明",
          "theme": "blue",
          "x": 40, "y": 40, "w": 440, "h": 620
        }
      ],
      "groups": [
        {
          "id": "g_1",
          "nodeIds": ["n_2", "n_3"],
          "targetNodeIds": ["n_4"],
          "label": "跨区汇总映射"
        }
      ],
      "nodes": [
        {
          "id": "n_1",
          "title": "节点标题",
          "subtitle": "简要职责说明",
          "role": "负责人 · 角色",
          "roleColor": "green",
          "theme": "blue",
          "carrier": "系统/载体（未定写载体待定）",
          "badgeText": "",
          "zone": "z_1",
          "tags": ["标签A", "标签B"],
          "notes": "详细备注（会完整写入导出的 Markdown）",
          "x": 100, "y": 100, "w": 300, "h": 88
        }
      ],
      "edges": [
        {
          "id": "e_1",
          "from": "n_1",
          "to": "n_2",
          "label": "流转说明",
          "style": "flow",
          "labelStyle": "",
          "offsetX": 0,
          "ctrlOffset": { "dx": 0, "dy": 0 }
        }
      ]
    }
  ]
}
```

### 枚举值速查
- **Zone `theme`**：`blue` | `amber` | `feishu` | `purple` | `green` | `slate`
- **Node `theme`**：`blue`（系统/核心）| `amber`（线下/手工）| `feishu`（目标/线上化）| `purple`（预测/辅助）| `green`（完成/确认）| `danger`（痛点/拟取消，支持红色悬浮 `badgeText`）| `slate`（通用）
- **Node `roleColor`**：`blue` | `green` | `amber` | `purple` | `cyan`
- **Edge `style`**：`flow`（实线箭头）| `dashed`（虚线回调）| `mapping`（跨区双线箭头 `⇒`）| `accent`（高亮同步虚线）| `plus`（无箭头组合线）
- **Edge `labelStyle`**：`""` | `boxed`（蓝色高亮框）| `mapping-pill` | `feishu-pill` | `plus-pill`
- **Node `tags` 颜色语法**：默认继承卡片 `theme` 色系；若需突出单个标签，可写成 `"标签名:cyan"`（支持 `blue` | `cyan` | `green` | `amber` | `purple` | `red` | `slate`），导出文档时会自动去除后缀。

---

## 四、生成与验证清单

完成 HTML 生成后，按以下 4 项验证：
1. 确认 `<script id="embeddedState" type="application/json">` 内 JSON 可被 `JSON.parse()` 正常解析，且每个 `edge.from` / `edge.to` 均指向存在的 `node.id`。
2. 确认同一区域内纵向节点间距 ≥ `28px`（带标签连线间距 ≥ `76px`），跨区水平间距 ≥ `110px`，无卡片重叠。
3. **跨区域顶边安全通道与几何碰撞校验**：凡有带文字标签的纵向连线跨越某 Zone 顶部（标题栏位于 `zone.y + 10..42`）时，必须满足 `zone.y - 上方节点底边 >= 120px`（使标签自然落在开放通道中），并用脚本校验**所有连线标签框与所有区域标题框、节点框、其他连线标签框零重叠**。
4. 使用 Node 校验内嵌 `<script>` 无语法错误。

---

## 五、本 Skill 自身维护与 GitHub 同步约定

- **GitHub 仓库**：`https://github.com/WildPYPi/interactive-flow-canvas`
- **本地主仓库目录**：`~/.gemini/config/skills/interactive-flow-canvas`
- **同步触发规则**：每当对本 Skill 本身（包括 `SKILL.md`、`src/` 源码、`references/schema-and-examples.md` 或 `README*.md`）完成**确定性更改**时：
  1. 运行 `node scripts/build.js`，自动从 `src/` 重新打包单文件模板 `resources/flow-canvas-template.html` 并更新 `portable/interactive-flow-canvas-skill.md`（如有本地便携副本也同步更新）。
  2. 向用户简要列出本次改动摘要，**明确询问用户是否同意同步推送到 GitHub**。
  3. **只有在获得用户明确同意后**，才执行 `git add`、`git commit` 与 `git push`；严禁未经同意自动推送。

---

# Interactive Flow Canvas — Schema & 排版布局参考手册

本文档提供 `interactive-flow-canvas` Skill 的完整 JSON Schema 字段说明、自动排版坐标公式与最小可用示例，供 AI 在构建复杂业务流程图、架构图或双视图迁移方案时精准参考。

---

## 1. 字段详细定义

### 顶层对象
| 字段 | 类型 | 必填 | 说明 |
| :--- | :--- | :--- | :--- |
| `schemaVersion` | `string` | 是 | 固定 `"1.0"` |
| `version` | `number` | 否 | 文档递增版本号，默认 `1` |
| `savedAt` | `number` | 否 | 毫秒级时间戳，保存新版 HTML 时自动更新 |
| `meta.badge` | `string` | 否 | 左上角 2 字母徽标（如 `"SJ"`, `"FC"`） |
| `meta.title` | `string` | 是 | 画板主标题（同时用作页面 `<title>` 与导出文件名） |
| `meta.subtitle` | `string` | 否 | 顶部副标题 |
| `activeViewId` | `string` | 是 | 默认打开的视图 ID |
| `views` | `View[]` | 是 | 视图数组，至少包含 1 个视图 |

### View 视图对象
- `id`: 唯一字符串（仅字母、数字、下划线，便于 Mermaid 导出）
- `name`: 顶部页签显示名称（如 `"现状流程（As-Is）"`、`"线上迁移蓝图（To-Be）"`）
- `zones`: 泳道 / 分区背景框数组
- `groups`: 可选的大括号聚合映射数组（适合左侧多节点通过 `}` + `⇒` 对应右侧节点）
- `nodes`: 业务节点数组
- `edges`: 连线数组

### Node 节点对象
- `id`: 唯一标识符
- `title`: 节点主标题（简洁明确）
- `subtitle`: 一句话职责或输入输出说明
- `role`: 负责人/角色名（留空则不显示角色胶囊）
- `roleColor`: `"blue"` | `"green"` | `"amber"` | `"purple"` | `"cyan"`
- `theme`: `"blue"` | `"amber"` | `"feishu"` | `"purple"` | `"green"` | `"danger"` | `"slate"`
- `carrier`: 右上角载体/形态标签（如 `"ERP"`, `"线下 Excel"`, `"载体待定"`；留空隐藏）
- `badgeText`: 仅当 `theme === "danger"` 时生效，右上角红色悬浮徽章（如 `"⊗ 拟取消 / 合并"`）
- `zone`: 所属 `zone.id`（用于 Mermaid `subgraph` 分组，可省略，引擎也会按空间坐标自动归属）
- `tags`: 字符串数组（用于展示车间名、关键特性、改造标记）。默认自动继承所属卡片 `theme` 的柔和色系；如需单标签独立高亮，可使用 `"标签文字:color"` 语法（支持 `blue` | `cyan` | `green` | `amber` | `purple` | `red` | `slate`，如 `"#2号车间 Cleanroom:cyan"`），导出 Markdown / Mermaid / SVG 时会自动剥离 `:color` 后缀。
- `notes`: 详细业务备注（在右侧属性栏查看，导出 Markdown 时自动进入节点清单表）
- `x, y, w, h`: 画布坐标与尺寸（推荐宽度 `240–360`，高度 `76–126`）

### Edge 连线对象
- `id`: 唯一标识符
- `from` / `to`: 起点与终点 `node.id`
- `label`: 连线标签文字
- `style`: `"flow"` | `"dashed"` | `"mapping"` | `"accent"` | `"plus"`
- `labelStyle`: `""` | `"boxed"` | `"mapping-pill"` | `"feishu-pill"` | `"plus-pill"`
- `offsetX`: 水平偏移像素。**当两节点之间存在双向并行连线时，设为 `-70` 与 `+70`**，可彻底避免文字与箭头重叠。
- `ctrlOffset`: `{ "dx": number, "dy": number }`，用于预设曲线弯曲弧度（用户在画布中拖动蓝色圆点时会自动更新此值）。

---

## 2. 防重叠排版坐标公式（强烈推荐）

1. **双栏对照布局（如「系统内 vs 线下」或「前端 vs 后端」）**：
   - 左栏 Zone：`x: 40, y: 36, w: 460`，内部节点 `x: 110, w: 300`。
   - 右栏 Zone：`x: 610, y: 36, w: 540`，内部节点 `x: 700, w: 360`。
   - 左右两栏留出 `110px–200px` 通道，专门放置跨区映射双箭头 `⇒` 与大括号 `}`。
2. **纵向节点间距**：
   - 区域顶部留白：`zone.y + 64` 开始放第一个节点（避开区域标题胶囊与副标题）。
   - 无文字连线：下一个节点 `y = prev.y + prev.h + 28`。
   - 有文字连线或双向并排连线：下一个节点 `y = prev.y + prev.h + 84`。
3. **跨区域顶边安全通道公式（防连线标签撞区域标题）**：
   - 当一条带文字标签的纵向连线连接「上方外部节点（底边 `upperBot`）」与「下方 Zone 内首行节点（顶边 `zone.y + 64`）」时，连线中点位于 `(upperBot + zone.y + 64) / 2`。
   - 为确保标签完全落在两区之间的开放通道内、不与下方 Zone 标题栏（`zone.y + 10..42`）重叠，必须保证 **`zone.y - upperBot >= 120px`**（推荐 `130px–156px`）。
   - 同时画板引擎已内置**分层防压字机制**（Zone 标题栏 `z-index: 5` 置于连线 `z-index: 3` 之上且带半透明磨砂底垫），并在上下节点水平有重叠且 `offsetX === 0` 时自动垂直拉直连线。
4. **Zone 高度计算**：
   - `zone.h = (最底部节点.y + 最底部节点.h) - zone.y + 36`。

---

## 3. 最小完整示例（双节点 + 单区域 + 弯曲连线）

```json
{
  "schemaVersion": "1.0",
  "version": 1,
  "savedAt": 0,
  "meta": {
    "badge": "DM",
    "title": "需求评审到上线流程图",
    "subtitle": "示例：展示标准 Schema 与双线交互"
  },
  "activeViewId": "v_main",
  "views": [
    {
      "id": "v_main",
      "name": "主流程视图",
      "zones": [
        {
          "id": "z_prod",
          "title": "业务协同区",
          "subtitle": "需求提出与评审确认",
          "theme": "blue",
          "x": 60, "y": 40, "w": 420, "h": 420
        }
      ],
      "groups": [],
      "nodes": [
        {
          "id": "n_req",
          "title": "需求提出",
          "subtitle": "业务方提交背景、目标与期望上线时间",
          "role": "业务负责人",
          "roleColor": "green",
          "theme": "blue",
          "carrier": "在线表单",
          "tags": ["输入源"],
          "notes": "需明确核心指标与优先级。",
          "zone": "z_prod",
          "x": 120, "y": 100, "w": 300, "h": 88
        },
        {
          "id": "n_review",
          "title": "方案评审",
          "subtitle": "确认可行性、排期与交付里程碑",
          "role": "产品 / 研发",
          "roleColor": "blue",
          "theme": "feishu",
          "carrier": "载体待定",
          "tags": ["评审节点"],
          "notes": "评审不通过则打回补充需求。",
          "zone": "z_prod",
          "x": 120, "y": 280, "w": 300, "h": 88
        }
      ],
      "edges": [
        {
          "id": "e_1",
          "from": "n_req",
          "to": "n_review",
          "label": "提交评审",
          "style": "flow",
          "labelStyle": "boxed",
          "offsetX": -68,
          "ctrlOffset": { "dx": 0, "dy": 0 }
        },
        {
          "id": "e_2",
          "from": "n_review",
          "to": "n_req",
          "label": "打回补充",
          "style": "dashed",
          "labelStyle": "",
          "offsetX": 68,
          "ctrlOffset": { "dx": 0, "dy": 0 }
        }
      ]
    }
  ]
}
```
