# 格位总览性能优化方案（大墓位规模支持）

> 状态：**已完成（代码实现 + 压测验收 + E2E 回归）**
> 创建：2026-11-29
> 关联页面：`apps/web-naive/src/views/cemetery/plot-map/index.vue`
> 目标：单墓区/单屏支持 **2000~3000 墓位** 时保持当前 100 墓位级别的流畅度

---

## 一、背景与现状

当前平面图（工作模式）的每个墓位渲染栈：

```
每 1 墓位 = PlotMarker（div.plot-slot + 1 个 NPopover 浮层实例）
          + PlotCell（64×58 div.tile + 内嵌 SVG 碑 ≈ 10 节点）
          + [可选] 碑下价格牌 div
          + [空位] .plot-slot--empty 占位 div（含 repeating-conic-gradient 背景）
≈ 15~20 个 DOM 节点 + 3 个 Vue 组件实例（Marker / Cell / Popover）
```

### 成本测算

| 单墓区格位数  | DOM 节点 | Vue 实例 | 实际体验                |
| ------------- | -------- | -------- | ----------------------- |
| 100（现 A-1） | ~2000    | ~300     | 流畅（已验证）          |
| 500           | ~1 万    | ~1500    | 首屏 0.3~0.5s，勉强可用 |
| 1000          | ~2 万    | ~3000    | 首屏 1s+，筛选/滚动顿挫 |
| 3000          | ~6 万    | ~9000    | 明显卡死                |

**最重开销排序**：每格 NPopover 实例 > 逐格组件实例 > SVG/DOM 节点本身。

### 现有架构缓冲

按墓区逐级钻取（园区→组→墓区→排聚焦）已把单屏规模限制在单墓区级别（一般几十~几百）。本方案目标是覆盖"整层/大墓区一屏上千"的场景。

---

## 二、方案总览（三步，纯 DOM 层重构，视觉零变化）

| 步骤 | 内容 | 预期收益 | 风险 |
| --- | --- | --- | --- |
| 1 | 全局单例 hover 卡（删每格 NPopover） | 实例数 -1/3 | 低 |
| 2 | 视口虚拟化（只渲染可视窗口 ± 缓冲行列） | DOM/实例 O(N) → O(可视≈400) | 中（滚动联动） |
| 3 | 空占位去 div（CSS 承担留白） | 节点再减 ~40% | 低 |

三步做完：**2000~3000 格单屏 ≈ 现在 300 格的流畅度**。

---

## 三、步骤详解

### 步骤 1：全局单例 hover 卡

**现状**：每格一个 `NPopover`（naive 浮层机制固定开销最大）。

**改法**：

- `PlotMarker` 移除 `NPopover` 包裹（保留瓷片 + click/emit）
- 新增 `plot-hover-card.vue`（现有 hover 卡内容迁移）作为**全页单例**，挂在 `.pm-stage` 下
- 状态：`hoverState = { plot, x, y } | null`
  - 瓷片 `@mouseenter` → 写入 hoverState（瓷片 getBoundingClientRect 定位浮卡）
  - `@mouseleave` → 延迟 120ms 清除（浮卡自身 hover 可续期，便于复制信息）
- 浮卡定位：瓷片上方居中，越界翻转（下方）；`position: fixed`，跟随缩放
- 数据（申请人/使用人/墓型名）仍由 index 的 map 提供，浮卡只读 props

**验收**：悬停信息完整、不回归；1000 格时实例数不再随格数增长。

### 步骤 2：视口虚拟化（核心）

**现状**：`v-for rowIndex in maxRow` 全量渲染所有排 × 列。

**改法**（规则网格，窗口计算是纯数学）：

- 常量：`COL_W = 68`（64 + gap4）、`ROW_H = 62`（58 + gap4）、`RULER_W = 40`
- 监听 `.pm-viewport` 的 scroll + 尺寸变化（ResizeObserver）+ scale/viewMode/selectedSection 变化
- 计算可视窗口：
  ```
  firstRow = max(1, floor(scrollTop / (ROW_H × scale)) - BUFFER)
  lastRow  = min(maxRow, ceil((scrollTop + clientHeight) / (ROW_H × scale)) + BUFFER)
  firstCol / lastCol 同理（含 RULER_W 偏移）
  BUFFER = 2（行/列）
  ```
- 模板只遍历 `visibleRows × visibleCols`；行标尺同步只渲染可见行
- **transform scale 注意**：scale 影响 scroll 尺寸（已有尺寸补偿层 `.map-scaler`），窗口计算需除以 scale；或者虚拟化计算改用补偿后的坐标
- 空格位在虚拟化下**直接不渲染**（背景网格由 `.map-canvas` 的 CSS 网格线承担）——与步骤 3 合并

**验收**：3000 格模拟数据首屏 <300ms；滚动 60fps；筛选/排聚焦/hover/点击全不回归。

### 步骤 3：空占位去 div

**现状**：无格位处渲染 `.plot-slot--empty`（虚线+格纹背景 div）。

**改法**：

- 虚拟化后空位本就大幅减少；剩余空位改为**不渲染 DOM**，`.map-canvas` 背景按网格节奏绘制淡格纹（CSS 渐变已有，按 64/58 节奏调整即可）
- 未建（unbuilt 但有规划）格位仍渲染虚线瓷片（有业务含义），只是纯空位不留 div

**验收**：视觉无回归（对比截图）；节点数再降。

---

## 四、压测数据准备

- mock 增加「压测墓区」种子：单墓区 2000 格（40 排 × 50 列，状态哈希混布），挂在二期下
- 验收时用它做首屏/滚动/筛选的实测对比（改前 vs 改后录 timeline）

### 实测结果（2026-11-29，Chromium 1600×900）

| 指标             | 结果                                 | 目标             |
| ---------------- | ------------------------------------ | ---------------- |
| 首屏首个瓷片可见 | 129ms                                | <300ms ✓         |
| 全页 DOM 节点    | 2870                                 | 原方案估算 ~6 万 |
| 可视瓷片数       | 234（约 13 行 × 18 列）              | O(可视) ✓        |
| NPopover 实例    | 0                                    | 全局单例 ✓       |
| 拖拽平移帧时间   | 平均 16.67ms / p95 16.7ms（60fps）   | 60fps ✓          |
| 平移后窗口更新   | 瓷片 1247 → 330，scrollTop/Left 同步 | 正常 ✓           |

E2E 回归：状态筛选（dimmed 0→180）、排聚焦、滚轮缩放、hover 卡（翻转/非翻转均不遮挡瓷片）、搜索定位（滚入窗口后闪烁高亮可见）、档案抽屉均验证通过。

---

## 五、后备方案（第二阶段，暂不执行）

**Canvas 渲染层**：整层瓷片画到单个 `<canvas>` 2D context（圆角瓷片+碑形 path+文字），hover/点击按行列坐标反算（规则网格 O(1)），DOM 只留浮层。性能再提一个数量级（5000+ 格无压力），代价是渲染层重写。触发条件：真实墓园出现"整园区几千格一屏总览不钻取"的明确需求时再做。

---

## 六、执行清单

- [x] 步骤 1：全局单例 hover 卡
- [x] 步骤 2：视口虚拟化
- [x] 步骤 3：空占位去 div
- [x] 压测墓区 mock 种子（2000 格）
- [x] 压测对比验收（首屏耗时 / 滚动帧率 / 内存节点数）
- [x] E2E 回归：钻取 / 筛选（状态+多维+排）/ 搜索定位 / hover 卡 / 迷你动作条 / 拖拽平移 / 滚轮缩放 / 打印
- [ ] 提交推送

## 七、注意事项（本项目已知约束）

1. oxlint 禁止：非空断言 `!`、`Array#reduce/sort`（用 toSorted）、`Number()` 冗余转换；eslint 要求 props 全部默认值（vue/require-default-prop）
2. 提交前删干净临时 patch 脚本（`git add -A` 会带入暂存区）
3. panLog 类调试代码用完即删——lazy 正则清理曾误删大段代码（详见 git history）
4. CSS 注入到 scoped style 时注意不要吞掉已有规则头（曾致 Tailwind 解析失败白屏）
5. transform 缩放需配合尺寸补偿层 `.map-scaler`，虚拟化窗口计算需除以 scale
