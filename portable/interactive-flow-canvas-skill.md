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

# Interactive Flow Canvas（交互式流程画板构建器 · 跨 AI 通用完整版）

> **使用说明**：这份单文件 Markdown 可以直接发送或粘贴给任意 AI（Antigravity、ChatGPT、Claude、Cursor、Kimi 等）。
> - 若 AI 能访问本地文件：直接复用配套的 `flow-canvas-template.html` 引擎，把生成的标准 JSON 注入 `<script id="embeddedState" type="application/json">` 即可获得 **100% 像素级一致**的交互画板。
> - 若 AI 仅为纯网页对话：让 AI 严格按下方 JSON Schema 输出纯 JSON，你打开空白模板 `flow-canvas-template.html` → 点击 **`📤 导出 ▾` → `📦 JSON 存档 / 导入`** 粘贴并应用，即可零误差渲染并点击 **`💾 保存独立新版 HTML`** 固化！

---

## 一、核心功能与交互契约（强制标准）

1. **沉浸式无遮挡全屏演示（`⛶ 全屏演示`）**
   - 触发浏览器原生全屏（`requestFullscreen()`）并**隐藏全部 UI 元素**（顶栏、右侧属性栏、左下角控制条、选中边框、连线手柄等），实现画面 **100% 零遮挡**。
   - 仅在进入全屏后短暂显示 2.5 秒快捷键提示并自动消失。
   - 全屏状态下必须支持：**鼠标滚轮以光标为中心无级缩放**、**左键拖拽自由平移**、**双击空白处或按 `0`/`R` 一键适应/重置视图**、**`+`/`-` 缩放**、**`Esc` 退出全屏演示**。
2. **核心在线编排与扩展能力**
   - **多视图页签**：支持新建、切换、双击重命名、删除视图（如「现状 As-Is」与「目标 To-Be」）。
   - **节点操作**：4px 网格吸附拖拽、**双击节点文字直接原位改字**、双击画布空白处快速新建节点、右侧属性面板完整编辑。
   - **分组 / 泳道区域（Zone）**：支持新增、拖拽标题移动、拖拽右下角缩放、修改颜色与标题。
   - **连线与拐点弯曲度调节**：支持连线模式、双击改连线标签、**选中连线后拖动曲线中点蓝色圆点自由调整拐点与弧度**（双击圆点恢复直线）、支持并行双向偏移（`offsetX`）。
   - **撤销 / 重做**：`Ctrl+Z` / `Ctrl+Y`。
3. **聚合式单一导出菜单（`📤 导出 ▾`）**
   - 所有导出项统一收敛在一个 **`📤 导出 ▾`** 下拉菜单中，包含 5 种格式：
     1. **`💾 保存独立新版 HTML (.html)`**（`Ctrl+S`）：克隆纯净 DOM 并写入 `#embeddedState`，双击即开、直接分享即最新版。
     2. **`📝 Markdown 文档 (.md)`**：导出包含所有视图的 Mermaid 代码块、分区说明、节点详情表格与流转关系。
     3. **`🔀 Mermaid 源码 (.mmd)`**：当前视图纯净 Mermaid 代码（兼容飞书 `/mermaid`、Notion、GitHub）。
     4. **`🖼️ 高清 SVG 矢量图 (.svg)`**：保留布局、曲线拐点与标签的矢量图。
     5. **`📦 JSON 存档 / 导入 (.json)`**：支持下载、复制、上传 `.json` 文件或粘贴 JSON 一键导入。
4. **建模严谨性原则**
   - **严禁替用户脑补未定型的技术载体**：若用户尚未确定具体产品/工具选型，必须在 `carrier` 标注「载体待定」。
   - **有歧义先核对**：面对手写白板、模糊缩写、未知标记或角色归属，先向用户确认再生成。

---

## 二、标准 JSON 数据结构（完整 Schema）

### 字段定义
- 顶层：`schemaVersion` (`"1.0"`), `version` (`1`), `savedAt` (`number`), `meta` (`{ badge, title, subtitle }`), `activeViewId`, `views` (`View[]`)
- `View`：`id`, `name`, `zones[]`, `groups[]`, `nodes[]`, `edges[]`
- `Zone`：`id`, `title`, `subtitle`, `theme` (`blue`|`amber`|`feishu`|`purple`|`green`|`slate`), `x, y, w, h`
- `Node`：`id`, `title`, `subtitle`, `role`, `roleColor` (`blue`|`green`|`amber`|`purple`|`cyan`), `theme` (`blue`|`amber`|`feishu`|`purple`|`green`|`danger`|`slate`), `carrier`, `badgeText` (仅 `danger` 主题右上角悬浮红色角标), `zone`, `tags[]`, `notes`, `x, y, w, h`
- `Edge`：`id`, `from`, `to`, `label`, `style` (`flow`|`dashed`|`mapping`|`accent`|`plus`), `labelStyle` (`""`|`boxed`|`mapping-pill`|`feishu-pill`|`plus-pill`), `offsetX` (双向并行建议 `±68`), `ctrlOffset` (`{ dx, dy }`)
- `Group`（可选大括号映射）：`id`, `nodeIds[]`, `targetNodeIds[]`, `label`

### 防重叠自动排版公式
- **双栏对照布局**：左栏 Zone `x: 40, w: 460`（节点 `x: 110, w: 300`）；右栏 Zone `x: 610, w: 540`（节点 `x: 700, w: 360`）；中间留 `110px–200px` 放跨区映射箭头。
- **纵向间距**：区域内首个节点从 `zone.y + 56` 开始；无标签连线间距 `28px`；带标签/双向连线间距 `84px`。
- **区域高度**：`zone.h = (最底节点.y + 最底节点.h) - zone.y + 36`。

---

## 三、标准 JSON 示例（可直接导入空白模板测试）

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
