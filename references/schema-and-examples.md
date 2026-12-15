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
