<script lang="ts" setup>
import type { TreeOption } from 'naive-ui';

import type { PlotDrawerData } from './plot-drawer-state';

import type { CemeteryBurial, CemeterySale } from '#/api/cemetery/biz';
import type {
  CemeteryPlot,
  CemeteryPlotType,
  CemeterySection,
  PlotOrient,
} from '#/api/cemetery/types';

import {
  computed,
  h,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { Page, useVbenDrawer, useVbenModal } from '@vben/common-ui';

import {
  NBreadcrumb,
  NBreadcrumbItem,
  NButton,
  NInput,
  NRadioButton,
  NRadioGroup,
  NSelect,
  NSpin,
  NSwitch,
  NTree,
} from 'naive-ui';

import { message } from '#/adapter/naive';
import {
  getBurialListApi,
  getCustomerListApi,
  getPlotListApi,
  getPlotTypeListApi,
  getSaleListApi,
  getSectionListApi,
  releasePlotMaintenanceApi,
} from '#/api';
import { useCemeteryStore } from '#/store';

import AfterSaleFormModal from '../after-sales/after-sale-form-modal.vue';
import BurialCreateModal from '../burials/burial-create-modal.vue';
import SaleCreateModal from '../sales/sale-create-modal.vue';
import SalePaymentModal from '../sales/sale-payment-modal.vue';
import SaleSignModal from '../sales/sale-sign-modal.vue';
import {
  parsePlotNo,
  plotNo,
  plotNumber,
  plotRowNo,
  sectionNumberSep,
  sectionOrient,
} from '../shared/plot-numbering';
import PlotDetailDrawer from './plot-detail-drawer.vue';
import { plotDrawerState } from './plot-drawer-state';
import PlotHoverCard from './plot-hover-card.vue';
import PlotMarker from './plot-marker.vue';
import {
  BUILD_CELL,
  cellColor,
  cellKey,
  cryptGroupOf,
  LEGEND_KEYS,
  mainActionOf,
  orientationOf,
  priceWan,
  SALE_CELL,
} from './plot-status';

defineOptions({ name: 'CemeteryPlotMap' });

const BAND_SIZE = 4; // 每 4 排之间留一条园区通道

const store = useCemeteryStore();
const router = useRouter();
const route = useRoute();

function doPrint() {
  window.print();
}

function goParkView() {
  void router.push('/cemetery/park-view');
}

const loading = ref(false);
const sections = ref<CemeterySection[]>([]);
/** 整园格位缓存（树统计 / 墓区切换免请求） */
const parkPlots = ref<CemeteryPlot[]>([]);
const plots = ref<CemeteryPlot[]>([]);
const plotTypes = ref<CemeteryPlotType[]>([]);
/** 整园销售单（申请人展示 / 全局搜索 / 轻动作用） */
const saleList = ref<CemeterySale[]>([]);
const customers = ref<{ id: string; name: string; phone: string }[]>([]);
const selectedSection = ref<CemeterySection | null>(null);
/** 图例多选筛选（空集 = 不过滤；点图例项加入/移出） */
const statusFilterSet = ref<Set<string>>(new Set());
/** 未建格降噪：开启后地图不渲染未建瓷片 */
const hideUnbuilt = ref(false);
/** 快捷键说明卡 */
const helpOpen = ref(false);
/** 排聚焦（只看某一排）：axis 为排延伸的物理轴 —— h 同一物理行 / v 同一物理列 */
const rowFocus = ref<null | {
  axis: PlotOrient;
  index: number;
  sectionId: string;
}>(null);
const scale = ref(1);
/** 展示模式：图标（墓碑）/ 信息（状态）/ 价格 */
const viewMode = ref<'icon' | 'info' | 'price'>('icon');
/** 抽屉正在查看的格位（地图蓝环 + 迷你动作条） */
const selectedPlotId = ref('');
/** 全局单例 hover 卡（性能：不逐格挂浮层实例） */
const stageEl = ref<HTMLElement | null>(null);
const hoverState = ref<null | {
  flip: boolean;
  plot: CemeteryPlot;
  x: number;
  y: number;
}>(null);
/** 意图延迟：停留超过该时长才弹卡，快速扫过不触发，避免横向查找时被浮卡干扰 */
const HOVER_SHOW_DELAY = 180;
const HOVER_HIDE_DELAY = 140;
let showTimer: null | ReturnType<typeof setTimeout> = null;
let hideTimer: null | ReturnType<typeof setTimeout> = null;

/** 取消待显示与待隐藏（平移/缩放/卸载时调用，防止浮卡残留） */
function clearHoverTimers() {
  if (showTimer) {
    clearTimeout(showTimer);
    showTimer = null;
  }
  if (hideTimer) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
}

function showHover(plot: CemeteryPlot, e: MouseEvent, dimmed = false) {
  clearHoverTimers();
  // 置灰墓位（排聚焦/筛选未命中）静默：不弹卡不抢焦点
  if (dimmed) return;
  const el = e.currentTarget as HTMLElement | null;
  const stage = stageEl.value;
  if (!el || !stage) return;
  showTimer = setTimeout(() => {
    showTimer = null;
    if (!el.isConnected) return;
    const rect = el.getBoundingClientRect();
    const stageRect = stage.getBoundingClientRect();
    // 浮卡为 position: fixed，坐标必须基于视口；边界约束仍以 stage 可视范围为准
    const centerX = rect.left + rect.width / 2;
    const flip = rect.top < 300;
    hoverState.value = {
      plot,
      x: Math.max(
        stageRect.left + 150,
        Math.min(centerX, stageRect.right - 150),
      ),
      // 未翻转时以瓷片顶部为锚，翻转时以瓷片底部为锚，避免浮卡盖住瓷片自身
      y: flip ? rect.bottom : rect.top,
      flip,
    };
  }, HOVER_SHOW_DELAY);
}

function scheduleHideHover() {
  if (showTimer) {
    clearTimeout(showTimer);
    showTimer = null;
  }
  if (hideTimer) {
    clearTimeout(hideTimer);
  }
  hideTimer = setTimeout(() => {
    hideTimer = null;
    hoverState.value = null;
  }, HOVER_HIDE_DELAY);
}

function keepHover() {
  if (showTimer) {
    clearTimeout(showTimer);
    showTimer = null;
  }
  if (hideTimer) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
}

const plotTypeMap = computed(() => {
  const map = new Map<string, string>();
  for (const item of plotTypes.value) {
    map.set(item.id, item.name);
  }
  return map;
});

const applicantMap = computed(() => {
  const map = new Map<string, string>();
  for (const sale of saleList.value) {
    if (sale.status === 'refunded' || !sale.plotId) continue;
    map.set(sale.plotId, sale.customerName ?? '');
  }
  return map;
});

/** 申请人 + 单号（轻动作去签约/收款时取单） */
function saleOfPlot(plotId: string) {
  return saleList.value.find(
    (s) => s.plotId === plotId && s.status !== 'refunded',
  );
}

// ---------------------------------------------------------------- 树（园区›组›墓区›排）

interface NodeStat {
  idle: number;
  total: number;
}

interface StatOption extends TreeOption {
  section?: CemeterySection;
  stat?: NodeStat;
}

const treeFilter = ref('');
const legendOpen = ref(false);
const panelCollapsed = ref(false);

function aggregate(target: NodeStat, add: NodeStat) {
  target.idle += add.idle;
  target.total += add.total;
}

function statOfSection(
  section: CemeterySection,
  sectionList: CemeterySection[],
  plotList: CemeteryPlot[],
  memo: Map<string, NodeStat>,
): NodeStat {
  const cached = memo.get(section.id);
  if (cached) return cached;
  const own = plotList.filter((p) => p.sectionId === section.id);
  const stat: NodeStat = {
    total: own.length,
    idle: own.filter(
      (p) => p.buildStatus === 'built' && p.saleStatus === 'idle',
    ).length,
  };
  for (const child of sectionList) {
    if (child.parentId === section.id) {
      aggregate(stat, statOfSection(child, sectionList, plotList, memo));
    }
  }
  memo.set(section.id, stat);
  return stat;
}

const treeOptions = computed<StatOption[]>(() => {
  const memo = new Map<string, NodeStat>();
  const sectionList = sections.value;
  const plotList = parkPlots.value;

  // 排不是树的层级——树只到墓区；排聚焦走地图行标尺
  function build(section: CemeterySection): StatOption {
    const stat = statOfSection(section, sectionList, plotList, memo);
    const hasChildren = sectionList.some((i) => i.parentId === section.id);
    const children = hasChildren
      ? sectionList
          .filter((i) => i.parentId === section.id)
          .map((i) => build(i))
      : undefined;
    return {
      key: section.id,
      label: section.name,
      section,
      stat,
      children,
    };
  }

  return sectionList
    .filter((s) => !s.parentId || !sectionList.some((i) => i.id === s.parentId))
    .map((s) => build(s));
});

function renderTreeSuffix({ option }: { option: TreeOption }) {
  const stat = (option as StatOption).stat;
  if (!stat) return null;
  const badgeStyle = (bg: string, color: string) => ({
    background: bg,
    borderRadius: '999px',
    color,
    flexShrink: '0' as const,
    fontSize: '10px',
    lineHeight: '16px',
    marginLeft: '4px',
    padding: '0 5px',
    textAlign: 'center' as const,
    whiteSpace: 'nowrap' as const,
  });
  return h(
    'span',
    {
      style: {
        alignItems: 'center',
        display: 'inline-flex',
        flexShrink: '0',
      },
    },
    [
      h('span', { style: badgeStyle('#d0ebff', '#1971c2') }, `售 ${stat.idle}`),
      h(
        'span',
        { style: badgeStyle('#f1f3f5', '#868e96') },
        `共 ${stat.total}`,
      ),
    ],
  );
}

// ---------------------------------------------------------------- 面包屑

const parkName = computed(
  () => store.parks.find((p) => p.id === store.currentParkId)?.name ?? '陵园',
);

interface Crumb {
  label: string;
  ratio?: number;
  section?: CemeterySection;
}

const crumbs = computed<Crumb[]>(() => {
  const section = selectedSection.value;
  if (!section) return [{ label: '请选择最末级墓区' }];
  const chain: CemeterySection[] = [];
  let cur: CemeterySection | undefined = section;
  while (cur) {
    chain.unshift(cur);
    cur = sections.value.find((i) => i.id === cur?.parentId);
  }
  const out: Crumb[] = [{ label: parkName.value }];
  for (const item of chain) {
    const stat =
      treeOptions.value.length > 0 ? statOfSectionCached(item.id) : null;
    const hasChildren = sections.value.some((i) => i.parentId === item.id);
    if (item.id === section.id) {
      const built = plots.value.filter((p) => p.buildStatus === 'built').length;
      const sold = plots.value.filter(
        (p) =>
          p.saleStatus !== 'idle' &&
          p.saleStatus !== 'none' &&
          p.buildStatus === 'built',
      ).length;
      const ratio = built ? Math.round((sold / built) * 100) : 0;
      out.push({
        label: item.name,
        ratio: hasChildren ? undefined : ratio,
        section: item,
      });
    } else {
      out.push({
        label: item.name + (stat ? ` · ${stat.total}位` : ''),
        section: item,
      });
    }
  }
  return out;
});

function statOfSectionCached(sectionId: string): NodeStat | undefined {
  const find = (opts: StatOption[]): StatOption | undefined => {
    for (const o of opts) {
      if (o.key === sectionId) return o;
      if (o.children?.length) {
        const hit = find(o.children as StatOption[]);
        if (hit) return hit;
      }
    }
    return undefined;
  };
  return find(treeOptions.value)?.stat;
}

// ---------------------------------------------------------------- 布局模式

const coordinateMode = computed(() => {
  const list = plots.value;
  return (
    list.length > 0 &&
    list.every((p) => p.posX !== undefined && p.posY !== undefined)
  );
});

const COORD_SCALE = 42;

const coordExtent = computed(() => {
  if (!coordinateMode.value) {
    return null;
  }
  const xs = plots.value.map((p) => p.posX ?? 0);
  const ys = plots.value.map((p) => p.posY ?? 0);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return {
    minX,
    minY,
    width: Math.max(...xs) - minX + 1.6,
    height: Math.max(...ys) - minY + 1.6,
  };
});

function coordPositionStyle(plot: CemeteryPlot): Record<string, string> {
  return {
    left: `${((plot.posX ?? 0) - (coordExtent.value?.minX ?? 0)) * COORD_SCALE + 24}px`,
    position: 'absolute',
    top: `${((plot.posY ?? 0) - (coordExtent.value?.minY ?? 0)) * COORD_SCALE + 24}px`,
  };
}

function isDimmedCoord(plot: CemeteryPlot): boolean {
  if (!filteredKeys.value) {
    return false;
  }
  return !filteredKeys.value.has(`${plot.row}-${plot.col}`);
}

const maxRow = computed(() => {
  let max = 0;
  for (const item of plots.value) {
    max = Math.max(max, item.row);
  }
  return max;
});

const maxCol = computed(() => {
  let max = 0;
  for (const item of plots.value) {
    max = Math.max(max, item.col);
  }
  return max;
});

const plotMap = computed(() => {
  const map = new Map<string, CemeteryPlot>();
  for (const item of plots.value) {
    map.set(`${item.row}-${item.col}`, item);
  }
  return map;
});

/** 当前墓区排的方向：竖向排时「排」沿列延伸，标尺/聚焦/跳转都要换轴 */
const sectionIsVertical = computed(
  () => sectionOrient(selectedSection.value) === 'v',
);

/** 物理行 / 物理列 → 排号（业务编号可能与物理坐标相反，如排从下往上编号） */
const rowNoByRow = computed(() => {
  const map = new Map<number, number>();
  for (const item of plots.value) {
    map.set(item.row, plotRowNo(item));
  }
  return map;
});
const rowNoByCol = computed(() => {
  const map = new Map<number, number>();
  for (const item of plots.value) {
    map.set(item.col, plotRowNo(item));
  }
  return map;
});

/** 当前墓区的编号分隔符（跳转提示里的编号示例要跟着变） */
const jumpSep = computed(() => sectionNumberSep(selectedSection.value));
const jumpTitle = computed(() =>
  jumpSep.value === ''
    ? '输入排号回车跳到该排；输入格位编码或申请人姓名可定位到具体格位'
    : `输入排号回车跳到该排；输入完整编号（如 12${jumpSep.value}8）、格位编码或申请人姓名可定位到具体格位`,
);

/** 排号 / 号的实际范围（跳转提示用；起始号不一定从 1 起，调号后号也不连续） */
function rangeOf(pick: (item: CemeteryPlot) => number) {
  if (plots.value.length === 0) {
    return '暂无';
  }
  let min = Infinity;
  let max = 0;
  for (const item of plots.value) {
    const value = pick(item);
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return `${min}~${max}`;
}
const rowNoRange = computed(() => rangeOf(plotRowNo));
const noRange = computed(() => rangeOf(plotNo));

const filteredKeys = computed(() => {
  const keys = new Set<string>();
  const focus = rowFocus.value;
  if (statusFilterSet.value.size === 0 && !focus) {
    return null;
  }
  for (const item of plots.value) {
    const okStatus =
      statusFilterSet.value.size === 0 ||
      statusFilterSet.value.has(cellKey(item));
    const okRow =
      !focus ||
      (item.sectionId === focus.sectionId &&
        (focus.axis === 'v' ? item.col : item.row) === focus.index);
    const okAdv = matchesAdvFilter(item);
    if (okStatus && okRow && okAdv) {
      keys.add(`${item.row}-${item.col}`);
    }
  }
  return keys;
});

function isDimmed(rowIndex: number, colIndex: number): boolean {
  return (
    !!filteredKeys.value && !filteredKeys.value.has(`${rowIndex}-${colIndex}`)
  );
}

function getPlot(rowIndex: number, colIndex: number): CemeteryPlot | null {
  return plotMap.value.get(`${rowIndex}-${colIndex}`) ?? null;
}

// ---------------------------------------------------------------- 网格虚拟化（大墓位规模支持）

/** 瓷片布局常量（px）：列宽/行高含 gap，标尺宽，画布内边距 */
const TILE_W = 64;
const TILE_H = 58;
const COL_W = 68; // 64 + gap 4
const ROW_H = 62; // 58 + gap 4
const RULER_W = 40;
const TOP_RULER_H = 20; // 顶部列标尺独立高度带，避免与第一排瓷片重叠
const GRID_PAD = 16;
const BAND_EXTRA = 25.5; // 组间通道（12 padding + 12 margin + 1.5 border）

/** 每排顶部偏移（画布布局坐标，不含 PAD）+ 组间通道补偿 */
const rowTops = computed<number[]>(() => {
  const tops: number[] = [];
  let y = 0;
  for (let row = 1; row <= maxRow.value; row++) {
    tops[row] = y;
    y += ROW_H;
    if (row % BAND_SIZE === 0 && row < maxRow.value) {
      y += BAND_EXTRA;
    }
  }
  return tops;
});

/** 组间通道分隔线（y 坐标，居通道中点） */
const bandLines = computed<number[]>(() => {
  const lines: number[] = [];
  for (let row = BAND_SIZE + 1; row <= maxRow.value; row += BAND_SIZE) {
    lines.push((rowTops.value[row] ?? 0) - BAND_EXTRA / 2);
  }
  return lines;
});

/** 网格画布布局尺寸（transform 缩放前的真实尺寸） */
const gridSize = computed(() => {
  const rowsHeight = (rowTops.value[maxRow.value] ?? 0) + TILE_H;
  return {
    w: GRID_PAD * 2 + RULER_W + maxCol.value * COL_W,
    h: GRID_PAD * 2 + TOP_RULER_H + rowsHeight,
  };
});

const scrollPos = ref({ top: 0, left: 0 });
const viewportSize = ref({ w: 960, h: 560 });

function onViewportScroll() {
  const vp = viewportEl.value;
  if (!vp) return;
  scrollPos.value = { top: vp.scrollTop, left: vp.scrollLeft };
}

/** 可视行集合（含 ±2 行缓冲） */
const visibleRows = computed<number[]>(() => {
  if (coordinateMode.value) return [];
  const top = scrollPos.value.top / scale.value;
  const bottom = top + viewportSize.value.h / scale.value;
  const out: number[] = [];
  for (let row = 1; row <= maxRow.value; row++) {
    const tileTop = GRID_PAD + TOP_RULER_H + (rowTops.value[row] ?? 0);
    const tileBottom = tileTop + TILE_H;
    if (tileBottom >= top - ROW_H * 2 && tileTop <= bottom + ROW_H * 2) {
      out.push(row);
    }
  }
  return out;
});

/** 可视列集合（含 ±2 列缓冲） */
const visibleCols = computed<number[]>(() => {
  if (coordinateMode.value) return [];
  const left = scrollPos.value.left / scale.value;
  const right = left + viewportSize.value.w / scale.value;
  const out: number[] = [];
  for (let col = 1; col <= maxCol.value; col++) {
    const tileLeft = GRID_PAD + RULER_W + (col - 1) * COL_W;
    if (
      tileLeft + TILE_W >= left - COL_W * 2 &&
      tileLeft <= right + COL_W * 2
    ) {
      out.push(col);
    }
  }
  return out;
});

/** 可视瓷片（绝对定位样式，含 hover/筛选 dim 判定） */
const visibleTiles = computed(() => {
  const out: {
    dimmed: boolean;
    plot: CemeteryPlot;
    style: Record<string, string>;
  }[] = [];
  for (const row of visibleRows.value) {
    for (const col of visibleCols.value) {
      const plot = getPlot(row, col);
      if (!plot) continue;
      if (hideUnbuilt.value && cellKey(plot) === 'unbuilt') continue;
      out.push({
        plot,
        dimmed: isDimmed(row, col),
        style: {
          position: 'absolute',
          left: `${GRID_PAD + RULER_W + (col - 1) * COL_W}px`,
          top: `${GRID_PAD + TOP_RULER_H + (rowTops.value[row] ?? 0)}px`,
        },
      });
    }
  }
  return out;
});

function rowRulerStyle(row: number): Record<string, string> {
  return {
    left: '4px',
    position: 'absolute',
    top: `${GRID_PAD + TOP_RULER_H + (rowTops.value[row] ?? 0)}px`,
    width: `${RULER_W - 8}px`,
  };
}

function colRulerStyle(col: number): Record<string, string> {
  return {
    height: `${TOP_RULER_H}px`,
    left: `${GRID_PAD + RULER_W + (col - 1) * COL_W}px`,
    position: 'absolute',
    top: `${GRID_PAD}px`,
    width: `${TILE_W}px`,
  };
}

/** 将目标排（可选列）滚动到视口中央；虚拟化下不在窗口内的格位不会渲染，必须先滚入 */
function scrollToGrid(row: number, col = 0): boolean {
  if (coordinateMode.value || row < 1 || row > maxRow.value) return false;
  const vp = viewportEl.value;
  if (!vp) return false;
  const tileX = GRID_PAD + RULER_W + (col > 0 ? (col - 1) * COL_W : 0);
  const tileY = GRID_PAD + TOP_RULER_H + (rowTops.value[row] ?? 0);
  vp.scrollTo({
    left: Math.max(0, tileX - vp.clientWidth / 2 + (col > 0 ? TILE_W / 2 : 0)),
    top: Math.max(0, tileY - vp.clientHeight / 2 + TILE_H / 2),
    behavior: 'smooth',
  });
  return true;
}

/** 闪烁高亮指定格位（虚拟化下需先滚入可视窗口才可见） */
function flashGridCell(row: number, col: number) {
  const plot = getPlot(row, col);
  if (!plot) return;
  flashCode.value = plot.code;
  if (flashTimer) {
    clearTimeout(flashTimer);
  }
  flashTimer = setTimeout(() => {
    flashCode.value = '';
    flashTimer = null;
  }, 3600);
}

// ---------------------------------------------------------------- 跳至排导航（大墓区快速定位）

const jumpRowInput = ref('');
/** 跳排后的临时高亮（区别于「只看该排」的 rowFocus，不影响置灰）；axis = 排延伸的物理轴 */
const lineFlash = ref<null | { axis: PlotOrient; index: number }>(null);
let lineFlashTimer: null | ReturnType<typeof setTimeout> = null;

/** 把某一排（横向排 = 物理行 / 竖向排 = 物理列）滚到视口中央，另一轴保持不动 */
function scrollToLine(axis: PlotOrient, index: number): boolean {
  if (axis === 'h') {
    return scrollToGrid(index);
  }
  const vp = viewportEl.value;
  if (coordinateMode.value || !vp || index < 1 || index > maxCol.value) {
    return false;
  }
  const x = GRID_PAD + RULER_W + (index - 1) * COL_W + TILE_W / 2;
  vp.scrollTo({
    behavior: 'smooth',
    left: Math.max(0, x - vp.clientWidth / 2),
    top: vp.scrollTop,
  });
  return true;
}

function flashLine(axis: PlotOrient, index: number) {
  lineFlash.value = { axis, index };
  if (lineFlashTimer) {
    clearTimeout(lineFlashTimer);
  }
  lineFlashTimer = setTimeout(() => {
    lineFlash.value = null;
    lineFlashTimer = null;
  }, 2600);
}

/** 输入按「排号 / 完整编号」解释；调号后号不连续，必须按业务编号查而不是换算坐标 */
function doJumpRow() {
  const raw = jumpRowInput.value.trim();
  if (!raw) return;
  const parsed = parsePlotNo(raw);
  // 「12-8」「12.8」定位到具体格位并闪烁；纯数字跳排
  if (parsed?.no !== undefined) {
    const { no, rowNo } = parsed;
    const plot = plots.value.find(
      (p) => plotRowNo(p) === rowNo && plotNo(p) === no,
    );
    if (!plot) {
      message.warning(
        `当前墓区没有编号 ${rowNo}${jumpSep.value}${no} 的格位：排号 ${rowNoRange.value}、号 ${noRange.value}（被跳过的号不存在）`,
      );
      return;
    }
    if (scrollToGrid(plot.row, plot.col)) {
      flashGridCell(plot.row, plot.col);
    }
    jumpRowInput.value = '';
    return;
  }
  if (parsed) {
    const { rowNo } = parsed;
    const member = plots.value.find((p) => plotRowNo(p) === rowNo);
    if (!member) {
      message.warning(
        `请输入 ${rowNoRange.value} 之间的排号、完整编号、格位编码或申请人姓名`,
      );
      return;
    }
    const axis: PlotOrient = sectionIsVertical.value ? 'v' : 'h';
    const index = axis === 'v' ? member.col : member.row;
    if (scrollToLine(axis, index)) {
      flashLine(axis, index);
    }
    jumpRowInput.value = '';
    return;
  }
  // 其余输入交给智能定位：格位编码 / 申请人姓名
  doJumpSmart(raw);
}

/** 跨墓区定位到具体格位：切墓区 → 闪烁 → 滚入 → 打开档案（非阻断抽屉） */
async function jumpToPlot(plot: CemeteryPlot) {
  const section = sections.value.find((s) => s.id === plot.sectionId);
  if (section && section.id !== selectedSection.value?.id) {
    await selectSection(section);
    await nextTick();
  }
  flashCode.value = plot.code;
  if (flashTimer) {
    clearTimeout(flashTimer);
  }
  flashTimer = setTimeout(() => {
    flashCode.value = '';
    flashTimer = null;
  }, 3600);
  scrollToGrid(plot.row, plot.col);
  openDetail(plot);
}

function doJumpSmart(raw: string) {
  // 格位编码（完整编码或「排-号」尾段，如 3-1 / 03-01 / A-1-03-01）
  const byCode = parkPlots.value.find(
    (p) => p.code === raw || p.code.endsWith(`-${raw}`),
  );
  if (byCode) {
    void jumpToPlot(byCode);
    return;
  }
  // 申请人 / 使用人姓名模糊匹配
  const byName = parkPlots.value.find(
    (p) =>
      (applicantMap.value.get(p.id) ?? '').includes(raw) ||
      (deceasedInfoMap.value.get(p.id) ?? '').includes(raw),
  );
  if (byName) {
    void jumpToPlot(byName);
    return;
  }
  message.warning('未找到匹配的排号、格位编码或申请人');
}

/** 筛选横幅「定位下一个」：循环定位到下一个命中格位 */
let hitCursor = 0;
function jumpNextHit() {
  const keys = filteredKeys.value;
  if (!keys || keys.size === 0) return;
  const list = [...keys]
    .map((k) => {
      const [r, c] = k.split('-');
      return {
        col: Number.parseInt(c ?? '0', 10),
        row: Number.parseInt(r ?? '0', 10),
      };
    })
    .toSorted((x, y) => x.row - y.row || x.col - y.col);
  const target = list[hitCursor % list.length];
  if (!target) return;
  hitCursor = (hitCursor + 1) % list.length;
  if (scrollToGrid(target.row, target.col)) {
    flashGridCell(target.row, target.col);
  }
}

// ---------------------------------------------------------------- 键盘方向键平移

const PAN_STEP = 120;

function onWindowKeydown(e: KeyboardEvent) {
  if (!selectedSection.value) return;
  const target = e.target as HTMLElement;
  // 输入控件聚焦时不劫持按键
  if (target.closest('input, textarea, select, [contenteditable="true"]')) {
    return;
  }
  if (e.key === '?') {
    e.preventDefault();
    helpOpen.value = !helpOpen.value;
    return;
  }
  if (e.key === 'Escape') {
    helpOpen.value = false;
  }
  const vp = viewportEl.value;
  if (!vp) return;
  let dx = 0;
  let dy = 0;
  if (e.key === 'ArrowLeft') {
    dx = -PAN_STEP;
  } else if (e.key === 'ArrowRight') {
    dx = PAN_STEP;
  } else if (e.key === 'ArrowUp') {
    dy = -PAN_STEP;
  } else if (e.key === 'ArrowDown') {
    dy = PAN_STEP;
  } else {
    return;
  }
  e.preventDefault();
  clearHoverTimers();
  vp.scrollBy({ left: dx, top: dy, behavior: 'smooth' });
}

// ---------------------------------------------------------------- 父级概览（下级瓦片）

function collectDescendantIds(section: CemeterySection): Set<string> {
  const ids = new Set<string>([section.id]);
  const walk = (id: string) => {
    for (const child of sections.value) {
      if (child.parentId === id) {
        ids.add(child.id);
        walk(child.id);
      }
    }
  };
  walk(section.id);
  return ids;
}

interface SectionTile {
  allUnbuilt: boolean;
  built: number;
  hasIdle: boolean;
  idle: number;
  section: CemeterySection;
  sold: number;
  total: number;
}

/** 选中非叶子墓区时：下级墓区瓦片（名称 + 可售 + 销售环） */
const childTiles = computed<SectionTile[]>(() => {
  const parent = selectedSection.value;
  if (!parent) return [];
  const children = sections.value.filter((s) => s.parentId === parent.id);
  if (children.length === 0) return [];
  return children.map((child) => {
    const ids = collectDescendantIds(child);
    const own = parkPlots.value.filter((p) => ids.has(p.sectionId));
    const built = own.filter((p) => p.buildStatus === 'built').length;
    const idle = own.filter(
      (p) => p.buildStatus === 'built' && p.saleStatus === 'idle',
    ).length;
    const sold = own.filter(
      (p) =>
        p.saleStatus === 'reserved' ||
        p.saleStatus === 'sold' ||
        p.saleStatus === 'occupied',
    ).length;
    return {
      section: child,
      total: own.length,
      built,
      idle,
      sold,
      hasIdle: idle > 0,
      allUnbuilt: own.length > 0 && built === 0,
    };
  });
});

/** 概览瓦片模式（当前选中节点还有下级墓区） */
const isOverview = computed(() => childTiles.value.length > 0);

/** 当前选中范围（叶子=本区 / 组=子树）的格位集合 */
const currentScopePlots = computed<CemeteryPlot[]>(() => {
  const section = selectedSection.value;
  if (!section) return [];
  const hasChildren = sections.value.some((i) => i.parentId === section.id);
  if (!hasChildren) return plots.value;
  const ids = collectDescendantIds(section);
  return parkPlots.value.filter((p) => ids.has(p.sectionId));
});

const legendCounts = computed(() => {
  const counts: Record<string, number> = {};
  for (const item of currentScopePlots.value) {
    const key = cellKey(item);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
});

const LEGEND_SHORT: Record<string, string> = {
  idle: '可售',
  maintenance: '维护',
  occupied: '安葬',
  reserved: '预订',
  sold: '已售',
};

const legendSummary = computed(() => {
  const parts: string[] = [];
  for (const key of ['idle', 'reserved', 'sold', 'occupied', 'maintenance']) {
    const count = legendCounts.value[key] ?? 0;
    if (count > 0) {
      parts.push(`${LEGEND_SHORT[key]}${count}`);
    }
  }
  return parts.slice(0, 3).join(' · ') + (parts.length > 3 ? ' …' : '');
});

/** 筛选激活（状态 / 排聚焦） */
const filterActive = computed(
  () => statusFilterSet.value.size > 0 || !!rowFocus.value,
);
const filterLabel = computed(() => {
  const parts: string[] = [];
  if (statusFilterSet.value.size > 0) {
    parts.push(
      [...statusFilterSet.value]
        .map((key) => BUILD_CELL[key]?.label ?? SALE_CELL[key]?.label ?? key)
        .join(' + '),
    );
  }
  if (rowFocus.value) {
    parts.push(`第 ${rowFocus.value.index} 排`);
  }
  return parts.join(' + ');
});

// ---------------------------------------------------------------- 多维筛选（带客选墓）

interface AdvFilter {
  crypt: '' | '单穴' | '双穴' | '多穴';
  orientation: '' | '东' | '北' | '南' | '西';
  priceTier: string;
  typeId: string;
}

const advFilterOpen = ref(false);
const advFilter = ref<AdvFilter>({
  crypt: '',
  orientation: '',
  priceTier: '',
  typeId: '',
});

const advCount = computed(
  () =>
    Number(advFilter.value.crypt !== '') +
    Number(advFilter.value.orientation !== '') +
    Number(advFilter.value.priceTier !== '') +
    Number(advFilter.value.typeId !== ''),
);

const advActive = computed(() => advCount.value > 0);

/** 价目档位：按当前园区建成格位价格自动分三档 */
const priceTiers = computed(() => {
  const prices = parkPlots.value
    .filter((p) => p.buildStatus === 'built' && p.price)
    .map((p) => p.price ?? 0)
    .filter((v) => v > 0)
    .toSorted((a, b) => a - b);
  if (prices.length === 0) return [];
  const first = prices[0];
  if (first === undefined) return [];
  const min = first;
  const last = prices[prices.length - 1];
  const max = last ?? first;
  if (max === min) return [];
  const span = max - min;
  const round = (n: number) => Math.round(n / 1000) * 1000;
  const p1 = round(min + span / 3);
  const p2 = round(min + (span * 2) / 3);
  return [
    { key: `le-${p1}`, label: `≤ ${p1 / 10_000}万`, max: p1, min: 0 },
    {
      key: `mid-${p1}-${p2}`,
      label: `${p1 / 10_000}~${p2 / 10_000}万`,
      max: p2,
      min: p1,
    },
    {
      key: `ge-${p2}`,
      label: `≥ ${p2 / 10_000}万`,
      max: Number.POSITIVE_INFINITY,
      min: p2,
    },
  ];
});

const cryptOptions = [
  { label: '单穴', value: '单穴' },
  { label: '双穴', value: '双穴' },
  { label: '多穴', value: '多穴' },
];

const orientationOptions = [
  { label: '朝南', value: '南' },
  { label: '朝北', value: '北' },
  { label: '朝东', value: '东' },
  { label: '朝西', value: '西' },
];

const typeOptions = computed(() => {
  const ids = new Set(parkPlots.value.map((p) => p.typeId));
  return plotTypes.value
    .filter((t) => ids.has(t.id))
    .map((t) => ({ label: t.name, value: t.id }));
});

function matchesAdvFilter(plot: CemeteryPlot): boolean {
  const f = advFilter.value;
  if (f.typeId && plot.typeId !== f.typeId) return false;
  if (f.crypt && cryptGroupOf(plot.cryptCount) !== f.crypt) return false;
  if (f.orientation && orientationOf(plot.rotation) !== f.orientation) {
    return false;
  }
  if (f.priceTier) {
    const tier = priceTiers.value.find((t) => t.key === f.priceTier);
    if (
      tier &&
      (!plot.price || plot.price < tier.min || plot.price > tier.max)
    ) {
      return false;
    }
  }
  return true;
}

function clearAdvFilter() {
  advFilter.value = { crypt: '', orientation: '', priceTier: '', typeId: '' };
}

/** 排标尺点击：只看该排（再点取消）。axis = 排延伸的物理轴：h 行标尺 / v 列标尺 */
function toggleRowFocus(axis: PlotOrient, index: number) {
  if (!selectedSection.value) return;
  const current = rowFocus.value;
  if (current && current.axis === axis && current.index === index) {
    rowFocus.value = null;
    return;
  }
  rowFocus.value = { axis, index, sectionId: selectedSection.value.id };
}

function isLineFocused(axis: PlotOrient, index: number): boolean {
  const current = rowFocus.value;
  return !!current && current.axis === axis && current.index === index;
}

function isLineFlashed(axis: PlotOrient, index: number): boolean {
  const current = lineFlash.value;
  return !!current && current.axis === axis && current.index === index;
}

/** 竖向排时行标尺只是位置刻度，不能按排聚焦 */
function onRowRulerClick(row: number) {
  if (!sectionIsVertical.value) {
    toggleRowFocus('h', row);
  }
}

/** 列标尺只在竖向排时才是排标尺 */
function onColRulerClick(col: number) {
  if (sectionIsVertical.value) {
    toggleRowFocus('v', col);
  }
}

function clearFilters() {
  statusFilterSet.value = new Set();
  rowFocus.value = null;
}

// ---------------------------------------------------------------- 缩放

const viewportEl = ref<HTMLElement | null>(null);

function zoomIn() {
  noticeFloor(false);
  scale.value = Math.min(2.5, Math.round((scale.value + 0.15) * 100) / 100);
}

function zoomOut() {
  const next = Math.max(
    minScale.value,
    Math.round((scale.value - 0.15) * 100) / 100,
  );
  if (next === scale.value) {
    noticeFloor(true);
    return;
  }
  noticeFloor(false);
  scale.value = next;
}

/** 适配：按画布宽度自动缩放到铺满视口 */
function fitZoom() {
  const vp = viewportEl.value;
  const canvas = vp?.querySelector('.map-canvas') as HTMLElement | null;
  if (!vp || !canvas) return;
  const rect = canvas.getBoundingClientRect();
  const layoutW = rect.width / scale.value;
  const target = (vp.clientWidth - 28) / layoutW;
  noticeFloor(Math.round(target * 100) / 100 < minScale.value);
  scale.value = Math.min(
    2.5,
    Math.max(minScale.value, Math.round(target * 100) / 100),
  );
}

interface PanState {
  active: boolean;
  sl: number;
  st: number;
  x: number;
  y: number;
}

let panState: null | PanState = null;
let suppressClick = false;

function onViewportMouseDown(e: MouseEvent) {
  if (e.button !== 0) return;
  const target = e.target as HTMLElement;
  // 交互控件不参与拖拽（格位/瓦片均可拖拽平移，原地点击仍是选中）
  if (target.closest('button, input, textarea, select')) {
    return;
  }
  const vp = viewportEl.value;
  if (!vp) return;
  // 上一次拖拽若因原生拖拽吞掉 mouseup 而残留，先清理
  if (panState) {
    vp.classList.remove('panning');
    panState = null;
  }
  panState = {
    x: e.clientX,
    y: e.clientY,
    sl: vp.scrollLeft,
    st: vp.scrollTop,
    active: false,
  };
  const finish = () => {
    window.removeEventListener('mousemove', move);
    window.removeEventListener('mouseup', finish);
    window.removeEventListener('blur', finish);
    if (panState?.active) {
      suppressClick = true;
      setTimeout(() => {
        suppressClick = false;
      }, 0);
      vp.classList.remove('panning');
    }
    panState = null;
  };
  const move = (ev: MouseEvent) => {
    if (!panState || !vp) return;
    // 左键已在外部释放（buttons=0，mouseup 可能被原生拖拽/离开窗口吞掉）：视为结束
    if (!(ev.buttons & 1)) {
      finish();
      return;
    }
    const dx = ev.clientX - panState.x;
    const dy = ev.clientY - panState.y;
    if (!panState.active && Math.hypot(dx, dy) > 5) {
      panState.active = true;
      vp.classList.add('panning');
      // 拖拽平移开始：取消悬停意图并收起浮卡，避免跟随滚动残影
      clearHoverTimers();
      hoverState.value = null;
    }
    if (panState.active) {
      vp.scrollLeft = panState.sl - dx;
      vp.scrollTop = panState.st - dy;
    }
  };
  window.addEventListener('mousemove', move);
  window.addEventListener('mouseup', finish);
  // 切窗/失焦时兜底清理，防止抓取状态卡死
  window.addEventListener('blur', finish);
}

// ---------------------------------------------------------------- 缩放与 LOD

/**
 * 单屏完整瓷片的流畅上限（实测 ~760 格开始掉帧，取保守值）。
 * 超过该规模的墓区，缩放下限会动态抬高，保证任何缩放档位下完整瓷片都不卡顿。
 */
const MAX_VISIBLE_TILES = 650;
const SCALE_FLOOR = 0.4;

/** 动态缩放下限：精确解 (cols/s+2)(rows/s+2) ≤ 上限（令 u=1/s 解一元二次） */
const minScale = computed(() => {
  if (plots.value.length <= MAX_VISIBLE_TILES) {
    return SCALE_FLOOR;
  }
  const cols = viewportSize.value.w / COL_W;
  const rows = viewportSize.value.h / ROW_H;
  const a = cols * rows;
  const b = 2 * (cols + rows);
  const c = 4 - MAX_VISIBLE_TILES;
  const disc = b * b - 4 * a * c;
  if (disc <= 0) {
    return 1;
  }
  const u = (-b + Math.sqrt(disc)) / (2 * a);
  if (u <= 0) {
    return 1;
  }
  return Math.min(1, Math.max(SCALE_FLOOR, Math.round((1 / u) * 100) / 100));
});

// 视口变化导致下限抬高时，同步收回过小的缩放值
watch(minScale, (m) => {
  if (scale.value < m) {
    scale.value = m;
  }
});

/** 缩放触底一次性提示（放大后重置，避免连续弹） */
let floorNoticed = false;
function noticeFloor(hit: boolean) {
  if (hit && !floorNoticed) {
    floorNoticed = true;
    message.info(
      `已到最小比例：当前墓区 ${plots.value.length} 位，为保证浏览流畅限制缩放`,
    );
  } else if (!hit) {
    floorNoticed = false;
  }
}

/** 尺寸补偿层：transform 不影响布局，需要本层撑起滚动区。
 *  尺寸全部由数据推导、不测量 DOM——此前用 offsetWidth 测量并与
 *  画布 min-width:100% 形成反馈回路，每次缩放画布都会被撑大且缩不回去。 */

/** 概览瓦片画布尺寸：按瓦片数与视口宽推导（瓦片 250×170，间距 16，内边距 10） */
const overviewGridSize = computed(() => {
  const n = childTiles.value.length;
  const gap = 16;
  const pad = 10;
  const avail = Math.max(250, viewportSize.value.w - 24);
  const cols =
    n <= 0
      ? 1
      : Math.min(
          n,
          Math.max(1, Math.floor((avail - pad * 2 + gap) / (250 + gap))),
        );
  const rows = Math.ceil(Math.max(1, n) / cols);
  return {
    w: cols * 250 + (cols - 1) * gap + pad * 2,
    h: rows * 170 + (rows - 1) * gap + pad * 2,
  };
});

const scalerStyle = computed(() => {
  let size: { h: number; w: number };
  if (isOverview.value) {
    size = overviewGridSize.value;
  } else if (coordinateMode.value && coordExtent.value) {
    size = {
      w: coordExtent.value.width * COORD_SCALE + 48,
      h: coordExtent.value.height * COORD_SCALE + 48,
    };
  } else if (maxRow.value > 0) {
    size = gridSize.value;
  } else {
    size = { h: 700, w: 1200 };
  }
  return {
    width: `${Math.ceil(size.w * scale.value)}px`,
    height: `${Math.ceil(size.h * scale.value)}px`,
  };
});

async function refreshAfterAction() {
  await store.ensureParks();
  const parkId = store.currentParkId;
  const [plotList, sales] = await Promise.all([
    getPlotListApi({ parkId }),
    getSaleListApi({ parkId }),
  ]);
  parkPlots.value = plotList;
  saleList.value = sales;
  if (selectedSection.value) {
    await selectSection(selectedSection.value);
  }
}

// ---------------------------------------------------------------- 业务动作

/** 按动作键直发业务（hover 卡 / 迷你动作条 / 抽屉共用） */
function runAction(
  key: string,
  plot: CemeteryPlot,
  sale?: {
    id: string;
    orderNo: string;
    paidAmount?: number;
    plotCode?: string;
  },
) {
  switch (key) {
    case 'create-sale': {
      saleCreateModalApi.setData({
        plotId: plot.id,
        onSuccess: refreshAfterAction,
      });
      saleCreateModalApi.open();
      break;
    }
    case 'sign': {
      if (!sale) {
        message.warning('未找到该格位的预订单');
        return;
      }
      saleSignModalApi.setData({
        record: {
          id: sale.id,
          orderNo: sale.orderNo,
          plotCode: sale.plotCode ?? '',
        },
        onSuccess: refreshAfterAction,
      });
      saleSignModalApi.open();
      break;
    }
    case 'pay': {
      if (!sale) {
        message.warning('未找到该格位的销售单');
        return;
      }
      salePaymentModalApi.setData({
        record: {
          id: sale.id,
          orderNo: sale.orderNo,
          paidAmount: sale.paidAmount,
        },
        onSuccess: refreshAfterAction,
      });
      salePaymentModalApi.open();
      break;
    }
    case 'bury': {
      burialModalApi.setData({
        plotId: plot.id,
        onSuccess: refreshAfterAction,
      });
      burialModalApi.open();
      break;
    }
    case 'repair': {
      repairModalApi.setData({
        plotId: plot.id,
        onSuccess: refreshAfterAction,
      });
      repairModalApi.open();
      break;
    }
    case 'release': {
      void releasePlotMaintenanceApi(plot.id).then(async () => {
        message.success('已解除维护，格位回到可售');
        await refreshAfterAction();
      });
      break;
    }
    default: {
      break;
    }
  }
}

/** hover 卡 / 迷你动作条：按状态直发主操作 */
function runPlotAction(plot: CemeteryPlot) {
  const action = mainActionOf(plot);
  if (!action) return;
  runAction(action.key, plot, saleOfPlot(plot.id));
}

// ---------------------------------------------------------------- 安葬映射（hover 显示使用人）

const burialList = ref<CemeteryBurial[]>([]);
const burialMap = computed(() => {
  const map = new Map<string, CemeteryBurial>();
  for (const b of burialList.value) {
    if (!b.plotId) continue;
    if (!map.has(b.plotId)) {
      map.set(b.plotId, b);
    }
  }
  return map;
});

const deceasedInfoMap = computed(() => {
  const map = new Map<string, string>();
  for (const [plotId, b] of burialMap.value) {
    if (b.status === 'completed' && b.deceasedName) {
      map.set(plotId, `${b.deceasedName} · ${b.burialDate} 安葬`);
    }
  }
  return map;
});

// ---------------------------------------------------------------- 智能推荐

const recommendOpen = ref(false);
const recommendBudget = ref<null | number>(null);
const recommendCrypt = ref('');
const recommendOrientation = ref('');
const recommendResult = ref<
  { plot: CemeteryPlot; score: number; reason: string }[]
>([]);

function runRecommend() {
  const crypt = recommendCrypt.value;
  const orientation = recommendOrientation.value;
  const budget = recommendBudget.value;
  const candidates = parkPlots.value.filter(
    (p) => p.buildStatus === 'built' && p.saleStatus === 'idle',
  );
  let maxCol = 1;
  for (const p of candidates) {
    maxCol = Math.max(maxCol, p.col);
  }
  const scored = candidates
    .map((p) => {
      const reasons: string[] = [];
      let score = 0;
      // 价格接近度 50%
      if (budget && p.price) {
        const closeness = Math.max(0, 1 - Math.abs(p.price - budget) / budget);
        score += closeness * 50;
        reasons.push(`价格 ${priceWan(p.price)}`);
      } else {
        score += 25;
      }
      // 朝向匹配 30%
      if (orientation) {
        const match = orientationOf(p.rotation) === orientation;
        score += (match ? 1 : 0) * 30;
        if (match) reasons.push(`朝${orientation}`);
      } else {
        score += 15;
      }
      // 位置居中 20%
      const center = 1 - Math.abs(p.col - maxCol / 2) / (maxCol / 2);
      score += Math.max(0, center) * 20;
      // 穴数硬性过滤
      if (crypt && cryptGroupOf(p.cryptCount) !== crypt) {
        return null;
      }
      return { plot: p, score: Math.round(score), reason: reasons.join(' · ') };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .toSorted((a, b) => b.score - a.score)
    .slice(0, 3);
  recommendResult.value = scored;
}

function locateRecommended(plot: CemeteryPlot) {
  recommendOpen.value = false;
  onSearchPick(plot.id);
}

// ---------------------------------------------------------------- 最近查看

interface RecentItem {
  code: string;
  plotId: string;
  time: string;
}

const recentPlots = ref<RecentItem[]>([]);
const recentOpen = ref(false);

function recordRecent(plot: CemeteryPlot) {
  const stamp = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  recentPlots.value = [
    {
      code: plot.code,
      plotId: plot.id,
      time: `${pad(stamp.getHours())}:${pad(stamp.getMinutes())}`,
    },
    ...recentPlots.value.filter((r) => r.plotId !== plot.id),
  ].slice(0, 5);
}

function locateRecent(item: RecentItem) {
  recentOpen.value = false;
  onSearchPick(item.plotId);
}

const [DetailDrawer, detailDrawerApi] = useVbenDrawer({
  connectedComponent: PlotDetailDrawer,
});

const [CreateSaleModal, saleCreateModalApi] = useVbenModal({
  connectedComponent: SaleCreateModal,
});
const [SignSaleModal, saleSignModalApi] = useVbenModal({
  connectedComponent: SaleSignModal,
});
const [PaySaleModal, salePaymentModalApi] = useVbenModal({
  connectedComponent: SalePaymentModal,
});
const [BuryModal, burialModalApi] = useVbenModal({
  connectedComponent: BurialCreateModal,
});
const [RepairModal, repairModalApi] = useVbenModal({
  connectedComponent: AfterSaleFormModal,
});

function onWheel(e: WheelEvent) {
  const vp = viewportEl.value;
  if (!vp) return;
  // 概览瓦片模式无缩放语义：交给浏览器自然滚动
  if (isOverview.value) return;
  e.preventDefault();
  const old = scale.value;
  const factor = e.deltaY < 0 ? 1.1 : 0.9;
  const next = Math.min(
    2.5,
    Math.max(minScale.value, Math.round(old * factor * 100) / 100),
  );
  if (next === old) {
    noticeFloor(old <= minScale.value && e.deltaY > 0);
    return;
  }
  noticeFloor(false);
  // 缩放会整体位移内容：取消悬停意图并收起浮卡
  clearHoverTimers();
  hoverState.value = null;
  scale.value = next;
  // 按比例平移滚动位置，近似保持光标下的内容
  const ratio = next / old;
  vp.scrollLeft = Math.round(vp.scrollLeft * ratio);
  vp.scrollTop = Math.round(vp.scrollTop * ratio);
}

// ---------------------------------------------------------------- 全局搜索定位

const flashCode = ref('');
let flashTimer: null | ReturnType<typeof setTimeout> = null;

interface SearchItem {
  label: string;
  value: string;
}

/**
 * 搜索候选池：格位编号（任意墓区）+ 全部客户（来自客户管理）。
 * 有销售单的客户定位到其格位；无单客户点击给出明确提示。
 */
const searchPool = computed<SearchItem[]>(() => {
  const items: SearchItem[] = [];
  for (const plot of parkPlots.value) {
    items.push({
      value: plot.id,
      label: `格位 ${plotNumber(plot)}（${plot.code}）· ${cellColor(plot).label}`,
    });
  }
  const saleByCustomer = new Map<string, CemeterySale>();
  for (const sale of saleList.value) {
    if (!sale.plotId || sale.status === 'refunded') continue;
    if (!saleByCustomer.has(sale.customerId)) {
      saleByCustomer.set(sale.customerId, sale);
    }
  }
  for (const customer of customers.value) {
    const sale = saleByCustomer.get(customer.id);
    if (sale?.plotId) {
      items.push({
        value: sale.plotId,
        label: `${customer.name}（${customer.phone}）· ${sale.plotCode} · ${sale.status === 'signed' ? '已签约' : '已预订'}`,
      });
    } else {
      items.push({
        value: `customer:${customer.id}`,
        label: `${customer.name}（${customer.phone}）· 暂无关联格位`,
      });
    }
  }
  return items;
});

function onSearchPick(value: string) {
  if (value.startsWith('customer:')) {
    message.info('该客户暂无关联格位，可在「销售管理」为其预订');
    return;
  }
  const plot = parkPlots.value.find((p) => p.id === value);
  if (!plot) return;
  const target = sections.value.find((s) => s.id === plot.sectionId);
  if (target && target.id !== selectedSection.value?.id) {
    void selectSection(target);
  }
  flashCode.value = plot.code;
  if (flashTimer) {
    clearTimeout(flashTimer);
  }
  flashTimer = setTimeout(() => {
    flashCode.value = '';
  }, 3600);
  void nextTick(() => {
    // 虚拟化下目标格位若不在可视窗口则不会渲染，需先滚入窗口才能看到闪烁高亮
    scrollToGrid(plot.row, plot.col);
    openDetail(plot);
  });
}

// ---------------------------------------------------------------- 触摸平移

let touchStart: null | {
  active: boolean;
  sl: number;
  st: number;
  x: number;
  y: number;
} = null;

function onTouchStart(e: TouchEvent) {
  if (e.touches.length !== 1) return;
  const vp = viewportEl.value;
  if (!vp) return;
  const t = e.touches[0];
  if (!t) return;
  touchStart = {
    x: t.clientX,
    y: t.clientY,
    sl: vp.scrollLeft,
    st: vp.scrollTop,
    active: false,
  };
}

function onTouchMove(e: TouchEvent) {
  if (!touchStart) return;
  const vp = viewportEl.value;
  if (!vp) return;
  const t = e.touches[0];
  if (!t) return;
  const dx = t.clientX - touchStart.x;
  const dy = t.clientY - touchStart.y;
  if (!touchStart.active && Math.hypot(dx, dy) > 5) {
    touchStart.active = true;
  }
  if (touchStart.active) {
    e.preventDefault();
    vp.scrollLeft = touchStart.sl - dx;
    vp.scrollTop = touchStart.st - dy;
  }
}

function onTouchEnd() {
  touchStart = null;
}

function onViewportClickCapture(e: MouseEvent) {
  if (suppressClick) {
    e.stopPropagation();
    e.preventDefault();
    suppressClick = false;
  }
}

function openDetail(plot: CemeteryPlot) {
  selectedPlotId.value = plot.id;
  recordRecent(plot);
  // 写入共享状态：抽屉打开期间点击其他格位可直接切换（非阻断模式）
  plotDrawerState.data = {
    onSuccess: async () => {
      await refreshAfterAction();
    },
    plot: { ...plot },
    plotTypeName: plotTypeMap.value.get(plot.typeId) ?? plot.typeId,
    actions: {
      onCreateSale: (target: CemeteryPlot) => runAction('create-sale', target),
      onSign: (sale: { id: string; orderNo: string; plotCode?: string }) =>
        runAction('sign', plot, sale),
      onPay: (sale: { id: string; orderNo: string; paidAmount: number }) =>
        runAction('pay', plot, sale),
      onBury: (target: CemeteryPlot) => runAction('bury', target),
      onRepair: (target: CemeteryPlot) => runAction('repair', target),
      onRelease: (target: CemeteryPlot) => runAction('release', target),
    },
  } satisfies PlotDrawerData;
  detailDrawerApi.open();
}

const selectedPlot = computed(
  () => parkPlots.value.find((p) => p.id === selectedPlotId.value) ?? null,
);

// ---------------------------------------------------------------- 数据加载

async function loadAll() {
  loading.value = true;
  try {
    await store.ensureParks();
    const parkId = store.currentParkId;
    const [sectionList, plotList, typeList, sales, customerList, burials] =
      await Promise.all([
        getSectionListApi(parkId),
        getPlotListApi({ parkId }),
        getPlotTypeListApi(),
        getSaleListApi({ parkId }),
        getCustomerListApi(),
        getBurialListApi(parkId),
      ]);
    sections.value = sectionList;
    parkPlots.value = plotList;
    plotTypes.value = typeList;
    saleList.value = sales;
    customers.value = customerList;
    burialList.value = burials;
    // ?status= 从沙盘 HUD 下钻时直接激活筛选
    const wantedStatus = route.query.status;
    if (typeof wantedStatus === 'string' && wantedStatus) {
      statusFilterSet.value = new Set([wantedStatus]);
    }
    // 沙盘/卡片墙跳转携带 ?section=编码 时预选指定墓区，否则选第一个叶子
    selectedSection.value = null;
    plots.value = [];
    const wantedCode = route.query.section;
    const wanted =
      typeof wantedCode === 'string' && wantedCode
        ? sectionList.find((s) => s.code === wantedCode)
        : undefined;
    if (wanted) {
      await selectSection(wanted);
      return;
    }
    // 默认选第一个一级墓区：打开即园区总览（下级瓦片），逐级钻取
    const root = sectionList.find(
      (sect) =>
        !sect.parentId || !sectionList.some((i) => i.id === sect.parentId),
    );
    if (root) {
      await selectSection(root);
    }
  } finally {
    loading.value = false;
  }
}

/** 规划区说明（全部未建时替代空荡地图） */
const allUnbuilt = computed(
  () =>
    plots.value.length > 0 &&
    plots.value.every((p) => cellKey(p) === 'unbuilt'),
);

async function selectSection(section: CemeterySection) {
  selectedSection.value = section;
  rowFocus.value = null;
  recordRecentSection(section.id);
  // 从整园缓存中过滤当前墓区（避免切换墓区时重复请求）
  plots.value = parkPlots.value.filter((item) => item.sectionId === section.id);
}

// ---------------------------------------------------------------- 最近查看墓区

const RECENT_SECTIONS_KEY = 'pm-recent-sections';
const recentSectionIds = ref<string[]>([]);

try {
  const saved = localStorage.getItem(RECENT_SECTIONS_KEY);
  if (saved) {
    recentSectionIds.value = JSON.parse(saved) as string[];
  }
} catch {
  recentSectionIds.value = [];
}

function recordRecentSection(id: string) {
  if (!recentSectionIds.value.includes(id)) {
    recentSectionIds.value = [id, ...recentSectionIds.value].slice(0, 4);
    localStorage.setItem(
      RECENT_SECTIONS_KEY,
      JSON.stringify(recentSectionIds.value),
    );
  }
}

const recentSections = computed(() =>
  recentSectionIds.value
    .map((id) => sections.value.find((s) => s.id === id))
    .filter((s): s is CemeterySection => !!s),
);

// ---------------------------------------------------------------- 下级瓦片渲染

function ringDash(ratio: number, r: number) {
  const c = 2 * Math.PI * r;
  return `${(c * ratio) / 100} ${c}`;
}

function soldRatioOf(tile: SectionTile) {
  const built = Math.max(tile.built, 1);
  return Math.min(100, Math.round((tile.sold / built) * 100));
}

function onTreeSelect(keys: (number | string)[]) {
  const key = String(keys[0] ?? '');
  if (!key) {
    return;
  }
  const node = sections.value.find((item) => item.id === key);
  if (!node) {
    return;
  }
  // 组节点也允许选中：地图显示下级瓦片概览
  void selectSection(node);
}

let resizeObserver: null | ResizeObserver = null;

onMounted(() => {
  void loadAll();
  window.addEventListener('keydown', onWindowKeydown);
  const vp = viewportEl.value;
  if (vp && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      viewportSize.value = { h: vp.clientHeight, w: vp.clientWidth };
    });
    resizeObserver.observe(vp);
  }
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  window.removeEventListener('keydown', onWindowKeydown);
  clearHoverTimers();
  hoverState.value = null;
  if (lineFlashTimer) {
    clearTimeout(lineFlashTimer);
  }
});

watch(
  () => store.currentParkId,
  () => void loadAll(),
);

/** hover 卡层级路径缓存 */
const sectionPathMap = computed(() => {
  const map = new Map<string, string>();
  function pathOf(section: CemeterySection): string {
    const cached = map.get(section.id);
    if (cached) return cached;
    const parent = sections.value.find((i) => i.id === section.parentId);
    const path = parent
      ? `${pathOf(parent)} › ${section.name}`
      : `${parkName.value} › ${section.name}`;
    map.set(section.id, path);
    return path;
  }
  for (const section of sections.value) {
    pathOf(section);
  }
  return map;
});
</script>

<template>
  <Page auto-content-height>
    <div class="pm-root">
      <!-- 墓区树面板 -->
      <aside class="pm-tree" :class="{ 'pm-tree--collapsed': panelCollapsed }">
        <template v-if="!panelCollapsed">
          <NInput
            v-model:value="treeFilter"
            clearable
            placeholder="过滤墓区 / 排"
            size="small"
          />
          <div v-if="recentSections.length > 0" class="pm-recent-sections">
            <span class="pm-recent-label">最近</span>
            <button
              v-for="s in recentSections"
              :key="s.id"
              type="button"
              @click="selectSection(s)"
            >
              {{ s.name }}
            </button>
          </div>
          <div class="pm-tree-body">
            <NSpin :show="loading">
              <NTree
                block-line
                :data="treeOptions"
                default-expand-all
                key-field="key"
                label-field="label"
                children-field="children"
                :pattern="treeFilter"
                :render-suffix="renderTreeSuffix"
                :selected-keys="selectedSection ? [selectedSection.id] : []"
                @update:selected-keys="onTreeSelect"
              />
            </NSpin>
          </div>
          <button
            class="pm-collapse-btn"
            title="收起面板"
            @click="panelCollapsed = true"
          >
            ‹
          </button>
        </template>
        <template v-else>
          <button
            class="pm-expand-btn"
            title="展开墓区面板"
            @click="panelCollapsed = false"
          >
            ☰
          </button>
        </template>
      </aside>

      <!-- 主区：工具条 + 地图 -->
      <section class="pm-main">
        <div class="pm-toolbar">
          <NBreadcrumb>
            <NBreadcrumbItem
              v-for="(c, i) in crumbs"
              :key="`${c.label}-${i}`"
              :class="{ clickable: !!c.section }"
              @click="c.section && selectSection(c.section)"
            >
              <span class="pm-crumb">
                {{ c.label }}
                <em v-if="c.ratio !== undefined" class="pm-crumb-ratio">
                  销售 {{ c.ratio }}%
                </em>
              </span>
            </NBreadcrumbItem>
          </NBreadcrumb>
          <div class="pm-toolbar-right">
            <NSelect
              :value="null"
              clearable
              filterable
              :options="
                searchPool.map((o) => ({ label: o.label, value: o.value }))
              "
              placeholder="搜索格位 / 申请人"
              size="small"
              style="width: 180px"
              @update:value="(v: null | string) => v && onSearchPick(v)"
            />
            <NRadioGroup v-model:value="viewMode" size="small">
              <NRadioButton label="图标" value="icon" />
              <NRadioButton label="信息" value="info" />
              <NRadioButton label="价格" value="price" />
            </NRadioGroup>
            <NButton quaternary size="small" @click="recommendOpen = true">
              ✨ 推荐
            </NButton>
            <NButton quaternary size="small" @click="recentOpen = !recentOpen">
              历史
            </NButton>
            <NButton
              quaternary
              size="small"
              @click="advFilterOpen = !advFilterOpen"
            >
              筛选<template v-if="advCount > 0">({{ advCount }})</template>
            </NButton>
            <NButton quaternary size="small" @click="doPrint">打印</NButton>
            <NButton quaternary size="small" @click="goParkView"> 3D </NButton>
          </div>
        </div>

        <div ref="stageEl" class="pm-stage">
          <div
            ref="viewportEl"
            class="pm-viewport"
            @scroll.passive="onViewportScroll"
            @wheel="onWheel"
            @mousedown="onViewportMouseDown"
            @dragstart.prevent
            @touchstart.prevent="onTouchStart"
            @touchmove.prevent="onTouchMove"
            @touchend="onTouchEnd"
            @click.capture="onViewportClickCapture"
          >
            <NSpin :show="loading">
              <!-- 尺寸补偿层：transform 缩放不影响布局，由本层撑起滚动区 -->
              <div class="map-scaler" :style="scalerStyle">
                <!-- 父级概览：下级墓区瓦片（未到底层时展示） -->
                <div
                  v-if="childTiles.length > 0"
                  class="sec-tiles"
                  :style="{ transform: `scale(${scale})` }"
                >
                  <div
                    v-for="t in childTiles"
                    :key="t.section.id"
                    class="sec-tile"
                    :class="{
                      'sec-tile--gray': !t.hasIdle,
                      'sec-tile--empty': t.total === 0,
                    }"
                    @click="selectSection(t.section)"
                  >
                    <div class="sec-tile-name">{{ t.section.name }}</div>
                    <svg class="sec-tile-ring" viewBox="0 0 48 48">
                      <circle
                        cx="24"
                        cy="24"
                        fill="none"
                        r="20"
                        stroke="#c9ced4"
                        stroke-width="4"
                      />
                      <circle
                        cx="24"
                        cy="24"
                        fill="none"
                        r="20"
                        stroke="#e64980"
                        stroke-linecap="round"
                        stroke-width="4"
                        transform="rotate(-90 24 24)"
                        :stroke-dasharray="ringDash(soldRatioOf(t), 20)"
                      />
                      <text
                        fill="#1971c2"
                        font-size="13"
                        font-weight="700"
                        text-anchor="middle"
                        x="24"
                        y="29"
                      >
                        {{ t.idle }}
                      </text>
                    </svg>
                    <div class="sec-tile-meta">
                      可售 {{ t.idle }} / 已售 {{ t.sold }} / 总 {{ t.total }}
                    </div>
                  </div>
                </div>
                <!-- 坐标布局模式（不规则排布，如弧形生态葬） -->
                <div
                  v-else-if="selectedSection && coordinateMode && coordExtent"
                  class="map-canvas"
                  :style="{
                    transform: `scale(${scale})`,
                    width: `${coordExtent.width * COORD_SCALE + 48}px`,
                    height: `${coordExtent.height * COORD_SCALE + 48}px`,
                  }"
                >
                  <PlotMarker
                    v-for="plot in plots"
                    :key="plot.id"
                    :dimmed="isDimmedCoord(plot)"
                    :flash="flashCode === plot.code"
                    :plot="plot"
                    :position-style="coordPositionStyle(plot)"
                    :rotate="plot.rotation ?? 0"
                    :selected="selectedPlotId === plot.id"
                    view-mode="icon"
                    @action="runPlotAction(plot)"
                    @click="openDetail(plot)"
                    @mouseenter="showHover(plot, $event, isDimmedCoord(plot))"
                    @mouseleave="scheduleHideHover"
                  />
                </div>
                <!-- 行列网格模式（虚拟化：只渲染可视窗口 ± 缓冲） -->
                <div
                  v-else-if="selectedSection && maxRow > 0"
                  class="map-canvas"
                  :style="{
                    transform: `scale(${scale})`,
                    width: `${gridSize.w}px`,
                    height: `${gridSize.h}px`,
                  }"
                >
                  <!-- 组间通道分隔线 -->
                  <div
                    v-for="(ly, i) in bandLines"
                    :key="`bl-${i}`"
                    class="map-band-line"
                    :style="{ top: `${GRID_PAD + TOP_RULER_H + ly}px` }"
                  ></div>
                  <!-- 行标尺：横向排 = 排标尺（点击只看该排）；竖向排 = 位置刻度 -->
                  <div
                    v-for="row in visibleRows"
                    :key="`rr-${row}`"
                    class="row-ruler"
                    :class="{
                      'row-ruler--active':
                        !sectionIsVertical && isLineFocused('h', row),
                      'row-ruler--flash':
                        !sectionIsVertical && isLineFlashed('h', row),
                      'row-ruler--plain': sectionIsVertical,
                    }"
                    :style="rowRulerStyle(row)"
                    :title="
                      sectionIsVertical
                        ? `第 ${row} 行`
                        : `只看第 ${rowNoByRow.get(row) ?? row} 排`
                    "
                    @click="onRowRulerClick(row)"
                  >
                    <template v-if="sectionIsVertical">{{ row }}</template>
                    <template v-else>
                      {{ rowNoByRow.get(row) ?? row }} 排
                    </template>
                  </div>
                  <!-- 列标尺：竖向排时它是排标尺（点击只看该排） -->
                  <div
                    v-for="col in visibleCols"
                    :key="`cr-${col}`"
                    class="col-ruler"
                    :class="{
                      'col-ruler--pick': sectionIsVertical,
                      'col-ruler--active':
                        sectionIsVertical && isLineFocused('v', col),
                      'col-ruler--flash':
                        sectionIsVertical && isLineFlashed('v', col),
                    }"
                    :style="colRulerStyle(col)"
                    :title="
                      sectionIsVertical
                        ? `只看第 ${rowNoByCol.get(col) ?? col} 排`
                        : undefined
                    "
                    @click="onColRulerClick(col)"
                  >
                    <template v-if="sectionIsVertical">
                      {{ rowNoByCol.get(col) ?? col }} 排
                    </template>
                    <template v-else>{{ col }}</template>
                  </div>
                  <!-- 可视瓷片（虚拟化：只渲染可视窗口 ± 缓冲；缩放下限保证不超流畅上限） -->
                  <PlotMarker
                    v-for="t in visibleTiles"
                    :key="t.plot.id"
                    :dimmed="t.dimmed"
                    :flash="flashCode === t.plot.code"
                    :plot="t.plot"
                    :position-style="t.style"
                    :selected="selectedPlotId === t.plot.id"
                    :view-mode="viewMode"
                    @action="runPlotAction(t.plot)"
                    @click="openDetail(t.plot)"
                    @mouseenter="showHover(t.plot, $event, t.dimmed)"
                    @mouseleave="scheduleHideHover"
                  />
                </div>
                <div v-else class="pm-placeholder">
                  该墓区暂无格位与下级内容
                </div>
              </div>
            </NSpin>
          </div>

          <!-- 图例（收起胶囊 / 展开浮卡；概览瓦片模式无瓷片状态，隐藏） -->
          <template v-if="!isOverview">
            <button
              v-if="!legendOpen"
              class="pm-legend-pill"
              @click="legendOpen = true"
            >
              图例 <b>{{ legendSummary }}</b>
            </button>
            <div v-else class="pm-legend-card">
              <div class="pm-legend-head">
                <span>图例 · 当前墓区</span>
                <button @click="legendOpen = false">收起</button>
              </div>
              <div
                v-for="key in LEGEND_KEYS"
                :key="key"
                class="pm-legend-row"
                :class="{ active: statusFilterSet.has(key) }"
                @click="
                  statusFilterSet.has(key)
                    ? statusFilterSet.delete(key)
                    : statusFilterSet.add(key);
                  rowFocus = null;
                "
              >
                <span
                  class="pm-legend-dot"
                  :style="{
                    background: BUILD_CELL[key]?.bg ?? SALE_CELL[key]?.bg,
                  }"
                ></span>
                <span class="pm-legend-label">
                  {{ BUILD_CELL[key]?.label ?? SALE_CELL[key]?.label }}
                </span>
                <span class="pm-legend-count">{{
                  legendCounts[key] ?? 0
                }}</span>
              </div>
              <div class="pm-legend-extra">
                <span>隐藏未建</span>
                <NSwitch v-model:value="hideUnbuilt" size="small" />
              </div>
            </div>
          </template>

          <!-- 多维筛选浮卡（带客选墓） -->
          <div v-if="advFilterOpen" class="pm-adv-card">
            <div class="pm-legend-head">
              <span>多维筛选</span>
              <button @click="advFilterOpen = false">收起</button>
            </div>
            <div class="pm-adv-row">
              <span class="pm-adv-k">预算</span>
              <NSelect
                v-model:value="advFilter.priceTier"
                clearable
                :options="
                  priceTiers.map((t) => ({ label: t.label, value: t.key }))
                "
                placeholder="不限"
                size="tiny"
              />
            </div>
            <div class="pm-adv-row">
              <span class="pm-adv-k">墓型</span>
              <NSelect
                v-model:value="advFilter.typeId"
                clearable
                :options="typeOptions"
                placeholder="不限"
                size="tiny"
              />
            </div>
            <div class="pm-adv-row">
              <span class="pm-adv-k">穴数</span>
              <NSelect
                v-model:value="advFilter.crypt"
                clearable
                :options="cryptOptions"
                placeholder="不限"
                size="tiny"
              />
            </div>
            <div class="pm-adv-row">
              <span class="pm-adv-k">朝向</span>
              <NSelect
                v-model:value="advFilter.orientation"
                clearable
                :options="orientationOptions"
                placeholder="不限"
                size="tiny"
              />
            </div>
            <NButton
              v-if="advActive"
              block
              size="tiny"
              quaternary
              type="primary"
              @click="clearAdvFilter"
            >
              清空筛选
            </NButton>
          </div>

          <!-- 智能推荐浮卡 -->
          <div v-if="recommendOpen" class="pm-recommend-card">
            <div class="pm-legend-head">
              <span>✨ 智能推荐</span>
              <button @click="recommendOpen = false">收起</button>
            </div>
            <div class="pm-adv-row">
              <span class="pm-adv-k">预算</span>
              <NInputNumber
                v-model:value="recommendBudget"
                :min="0"
                :step="10000"
                placeholder="预算上限（元）"
                size="tiny"
              />
            </div>
            <div class="pm-adv-row">
              <span class="pm-adv-k">穴数</span>
              <NSelect
                v-model:value="recommendCrypt"
                clearable
                :options="cryptOptions"
                placeholder="不限"
                size="tiny"
              />
            </div>
            <div class="pm-adv-row">
              <span class="pm-adv-k">朝向</span>
              <NSelect
                v-model:value="recommendOrientation"
                clearable
                :options="orientationOptions"
                placeholder="不限"
                size="tiny"
              />
            </div>
            <NButton block size="tiny" type="primary" @click="runRecommend">
              生成推荐
            </NButton>
            <div v-if="recommendResult.length > 0" class="pm-recommend-list">
              <div
                v-for="(r, i) in recommendResult"
                :key="r.plot.id"
                class="pm-recommend-item"
                @click="locateRecommended(r.plot)"
              >
                <span class="pm-recommend-no">{{ i + 1 }}</span>
                <div class="pm-recommend-main">
                  <div class="pm-recommend-code">
                    {{ r.plot.code }} · {{ priceWan(r.plot.price) }}
                  </div>
                  <div class="pm-recommend-reason">{{ r.reason }}</div>
                </div>
                <span class="pm-recommend-score">{{ r.score }}分</span>
              </div>
              <div class="pm-recommend-tip">点击卡片直接定位并打开档案</div>
            </div>
            <div v-else class="pm-recommend-tip">设置条件后点「生成推荐」</div>
          </div>

          <!-- 最近查看浮层 -->
          <div v-if="recentOpen" class="pm-recent-card">
            <div class="pm-legend-head">
              <span>最近查看</span>
              <button @click="recentOpen = false">收起</button>
            </div>
            <div
              v-for="r in recentPlots"
              :key="r.plotId"
              class="pm-recent-item"
              @click="locateRecent(r)"
            >
              <span class="pm-recent-code">{{ r.code }}</span>
              <span class="pm-recent-time">{{ r.time }}</span>
            </div>
            <div v-if="recentPlots.length === 0" class="pm-recent-empty">
              暂无浏览记录
            </div>
          </div>

          <!-- 规划区说明（全部未建时） -->
          <div
            v-if="
              allUnbuilt &&
              !coordinateMode &&
              maxRow > 0 &&
              childTiles.length === 0
            "
            class="pm-plan-note"
          >
            本墓区为规划区 · 规划 {{ plots.length }} 位 · 建设启动后此处展示实位
          </div>

          <!-- 筛选激活胶囊（状态多选时提供循环定位；概览模式无瓷片可筛） -->
          <div v-if="filterActive && !isOverview" class="pm-filter-banner">
            已筛选：{{ filterLabel }} · {{ filteredKeys?.size ?? 0 }} 位
            <button
              v-if="statusFilterSet.size > 0"
              title="定位到下一个符合条件的格位"
              @click="jumpNextHit"
            >
              定位下一个 ›
            </button>
            <button @click="clearFilters">✕ 清除</button>
          </div>

          <!-- 智能跳至（排 / 排-号 / 格位编码 / 申请人姓名） -->
          <div v-if="selectedSection" class="pm-jump" :title="jumpTitle">
            <span>跳至</span>
            <input
              v-model="jumpRowInput"
              class="pm-jump-input"
              placeholder="排 / 编码 / 姓名"
              type="text"
              @keydown.enter="doJumpRow"
            />
            <button
              class="pm-jump-help"
              title="操作速查"
              @click="helpOpen = true"
            >
              ?
            </button>
          </div>

          <!-- 操作速查卡 -->
          <div v-if="helpOpen" class="pm-help-card">
            <div class="pm-help-head">
              <span>操作速查</span>
              <button @click="helpOpen = false">✕</button>
            </div>
            <div class="pm-help-row">
              <kbd>← ↑ → ↓</kbd>
              <span>键盘平移地图</span>
            </div>
            <div class="pm-help-row">
              <span>滚轮缩放 · 拖拽平移 · 行列标尺点击聚焦</span>
            </div>
            <div class="pm-help-row">
              <span>跳至框支持排号 / 排-号 / 格位编码 / 申请人姓名</span>
            </div>
            <div class="pm-help-row">
              <span>图例项可多选叠加筛选，命中徽标可循环定位</span>
            </div>
          </div>

          <!-- 缩放浮控件（概览瓦片模式无缩放语义，隐藏） -->
          <div v-if="!isOverview" class="pm-zoom">
            <div class="pm-zoom-val">{{ Math.round(scale * 100) }}%</div>
            <button title="放大" @click="zoomIn">＋</button>
            <button title="缩小" @click="zoomOut">－</button>
            <button title="适配宽度" @click="fitZoom">⤢</button>
          </div>

          <!-- 迷你动作条（选中格位时） -->
          <div
            v-if="selectedPlot && mainActionOf(selectedPlot)"
            class="pm-actionbar"
          >
            <span class="pm-actionbar-code">{{ selectedPlot.code }}</span>
            <NButton
              size="tiny"
              type="primary"
              @click="runPlotAction(selectedPlot)"
            >
              {{ mainActionOf(selectedPlot)?.label }}
            </NButton>
            <NButton size="tiny" quaternary @click="openDetail(selectedPlot)">
              详情
            </NButton>
            <button class="pm-actionbar-close" @click="selectedPlotId = ''">
              ✕
            </button>
          </div>

          <!-- 全局单例 hover 档案卡 -->
          <PlotHoverCard
            v-if="hoverState"
            :applicant="applicantMap.get(hoverState.plot.id) ?? ''"
            :deceased-info="deceasedInfoMap.get(hoverState.plot.id) ?? ''"
            :flip="hoverState.flip"
            :plot="hoverState.plot"
            :plot-type-name="plotTypeMap.get(hoverState.plot.typeId) ?? '-'"
            :section-path="sectionPathMap.get(hoverState.plot.sectionId) ?? ''"
            :x="hoverState.x"
            :y="hoverState.y"
            @mouseenter="keepHover"
            @mouseleave="scheduleHideHover"
            @action="runPlotAction(hoverState.plot)"
            @open="openDetail(hoverState.plot)"
          />
        </div>
      </section>

      <DetailDrawer />
      <CreateSaleModal />
      <SignSaleModal />
      <PaySaleModal />
      <BuryModal />
      <RepairModal />
    </div>
  </Page>
</template>

<style scoped>
.pm-root {
  display: flex;
  gap: 10px;
  height: 100%;
  min-height: 0;
}

/* ---- 墓区树面板 ---- */
.pm-tree {
  position: relative;
  display: flex;
  flex-shrink: 0;
  flex-direction: column;
  gap: 8px;
  width: 268px;
  padding: 10px;
  overflow: hidden;
  background: #fff;
  border: 1px solid #e8ebe8;
  border-radius: 12px;
  transition: width 0.2s ease;
}

.pm-tree--collapsed {
  width: 44px;
  padding: 10px 6px;
}

.pm-tree-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

/* 节点标题与徽章不折行：宽度不足时横向滚动而不是竖向断行变形 */
.pm-tree-body :deep(.n-tree-node-content) {
  flex-wrap: nowrap;
}

.pm-tree-body :deep(.n-tree-node-content__text) {
  flex-shrink: 0;
  white-space: nowrap;
}

.pm-tree-body :deep(.n-tree-node-content__suffix) {
  flex-shrink: 0;
  white-space: nowrap;
}

.pm-tree-body :deep(.n-tree-node-wrapper) {
  overflow: visible;
}

.pm-collapse-btn {
  align-self: flex-end;
  width: 24px;
  height: 24px;
  font-size: 14px;
  line-height: 1;
  color: #868e96;
  cursor: pointer;
  background: none;
  border: 1px solid #e8ebe8;
  border-radius: 6px;
}

.pm-expand-btn {
  padding: 10px 6px;
  font-size: 12px;
  color: #595959;
  white-space: nowrap;
  cursor: pointer;
  background: none;
  border: 1px solid #e8ebe8;
  border-radius: 8px;
}

.pm-expand-btn:hover {
  color: #18a058;
  border-color: #18a058;
}

/* ---- 主区 ---- */
.pm-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  min-height: 0;
}

.pm-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  min-height: 40px;
  padding: 4px 12px;
  background: #fff;
  border: 1px solid #e8ebe8;
  border-radius: 10px;
}

.pm-crumb {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  font-size: 13px;
}

.pm-crumb.clickable {
  cursor: pointer;
}

.pm-crumb.clickable:hover :deep(.pm-crumb-text) {
  color: #18a058;
}

.pm-crumb-ratio {
  padding: 1px 7px;
  font-size: 11px;
  font-style: normal;
  color: #18a058;
  background: rgb(24 160 88 / 9%);
  border-radius: 999px;
}

.pm-toolbar-right {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

/* ---- 地图舞台 ---- */
.pm-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  background: #fff;
  border: 1px solid #e8ebe8;
  border-radius: 12px;
}

.pm-viewport {
  position: absolute;
  inset: 0;
  overflow: auto;
  cursor: grab;
  user-select: none;
  scrollbar-width: none;
}

.pm-viewport::-webkit-scrollbar {
  display: none;
}

.pm-viewport.panning {
  cursor: grabbing;
}

.map-canvas {
  position: relative;
  display: inline-block;
  padding: 16px;

  /* 空位不渲染 DOM 后由背景承担格纹：起点对齐首格左上（PAD+RULER_W=56 / PAD+TOP_RULER_H=36），节奏 68×62。
     组间通道（BAND_EXTRA）会让后续行的背景线与瓷片错开，通道自身有 .map-band-line 标示。 */
  background:
    linear-gradient(rgb(0 0 0 / 1.4%) 1px, transparent 1px) 0 36px / 100% 62px,
    linear-gradient(90deg, rgb(0 0 0 / 1.4%) 1px, transparent 1px) 56px 0 / 68px
      100%,
    #fbfcfa;
  transform-origin: top left;
}

/* ---- 父级概览瓦片 ---- */
.sec-tiles {
  display: grid;
  grid-template-columns: repeat(auto-fit, 250px);
  gap: 16px;
  place-content: start start;
  padding: 10px;
}

.sec-tile {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: center;
  justify-content: center;
  min-height: 170px;
  padding: 16px;
  cursor: pointer;
  background: #dbeefc;
  border: 2px dashed rgb(255 255 255 / 95%);
  border-radius: 6px;
  transition:
    box-shadow 0.15s ease,
    transform 0.15s ease;
}

.sec-tile:hover {
  box-shadow: 0 10px 24px rgb(9 42 20 / 16%);
  transform: translateY(-3px);
}

.sec-tile--gray {
  background: #e9e9e9;
}

.sec-tile--empty {
  cursor: default;
  background: transparent;
  border-color: #c9ced4;
}

.sec-tile-name {
  font-size: 20px;
  font-weight: 600;
  color: #212529;
}

.sec-tile-ring {
  width: 44px;
  height: 44px;
}

.sec-tile-meta {
  font-size: 11px;
  color: #868e96;
}

.pm-placeholder {
  padding: 80px 0;
  font-size: 13px;
  color: #adb5bd;
  text-align: center;
}

.map-band-line {
  position: absolute;
  right: 10px;
  left: 10px;
  border-top: 1.5px dashed #dbe2d8;
}

.row-ruler {
  height: 58px;
  font-size: 10px;
  line-height: 58px;
  color: #8c8c8c;
  text-align: center;
  cursor: pointer;
  user-select: none;
  border-radius: 6px;
  opacity: 0.55;
  transition: all 0.15s ease;
}

.row-ruler:hover {
  background: rgb(25 113 194 / 8%);
  opacity: 1;
}

.row-ruler--active {
  font-weight: 700;
  color: #1971c2;
  background: rgb(25 113 194 / 12%);
  opacity: 1;
}

.row-ruler--flash {
  font-weight: 700;
  color: #087f5b;
  background: rgb(24 160 88 / 16%);
  opacity: 1;
}

/* 竖向排：行标尺退化为位置刻度，不可点击 */
.row-ruler--plain,
.row-ruler--plain:hover {
  cursor: default;
  background: transparent;
  opacity: 0.4;
}

.col-ruler {
  width: 64px;
  font-size: 11px;
  line-height: 20px;
  color: #595959;
  text-align: center;
  user-select: none;
}

/* 竖向排：列标尺即排标尺 */
.col-ruler--pick {
  cursor: pointer;
  border-radius: 6px;
  transition: all 0.15s ease;
}

.col-ruler--pick:hover {
  color: #1971c2;
  background: rgb(25 113 194 / 8%);
}

.col-ruler--active {
  font-weight: 700;
  color: #1971c2;
  background: rgb(25 113 194 / 12%);
}

.col-ruler--flash {
  font-weight: 700;
  color: #087f5b;
  background: rgb(24 160 88 / 16%);
}

.plot-slot {
  position: relative;
  z-index: 0;
  width: 64px;
  height: 58px;
  cursor: pointer;
  border-radius: 8px;
}

/* ---- 图例浮卡 ---- */
.pm-legend-pill {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 5;
  padding: 5px 12px;
  font-size: 12px;
  color: #495057;
  cursor: pointer;
  background: rgb(255 255 255 / 95%);
  border: 1px solid rgb(0 0 0 / 8%);
  border-radius: 999px;
  box-shadow: 0 4px 14px rgb(9 42 20 / 12%);
}

.pm-legend-pill b {
  font-variant-numeric: tabular-nums;
}

.pm-legend-card {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 6;
  width: 190px;
  padding: 10px 12px;
  background: rgb(255 255 255 / 96%);
  border: 1px solid rgb(0 0 0 / 8%);
  border-radius: 12px;
  box-shadow: 0 10px 26px rgb(9 42 20 / 16%);
  backdrop-filter: blur(8px);
}

.pm-legend-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
  font-size: 12px;
  font-weight: 600;
}

.pm-legend-head button {
  font-size: 11px;
  color: #868e96;
  cursor: pointer;
  background: none;
  border: 0;
}

.pm-legend-row {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 4px 6px;
  cursor: pointer;
  border-radius: 6px;
}

.pm-legend-row:hover {
  background: rgb(0 0 0 / 4%);
}

.pm-legend-row.active {
  background: rgb(24 144 255 / 9%);
}

.pm-legend-dot {
  flex-shrink: 0;
  width: 10px;
  height: 10px;
  border-radius: 3px;
}

.pm-legend-label {
  flex: 1;
  font-size: 12px;
  color: #495057;
}

.pm-legend-count {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: #868e96;
}

/* ---- 筛选激活胶囊 ---- */
.pm-filter-banner {
  position: absolute;
  top: 12px;
  left: 50%;
  z-index: 5;
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 5px 12px;
  font-size: 12px;
  color: #1971c2;
  background: rgb(208 235 255 / 95%);
  border: 1px solid rgb(25 113 194 / 30%);
  border-radius: 999px;
  transform: translateX(-50%);
}

.pm-filter-banner button {
  font-size: 11px;
  color: #1971c2;
  cursor: pointer;
  background: none;
  border: 0;
}

/* ---- 跳至排导航 ---- */
.pm-jump {
  position: absolute;
  bottom: 12px;
  left: 12px;
  z-index: 5;
  display: flex;
  gap: 6px;
  align-items: center;
  padding: 5px 10px;
  font-size: 12px;
  color: #495057;
  user-select: none;
  background: rgb(255 255 255 / 95%);
  border: 1px solid rgb(0 0 0 / 10%);
  border-radius: 8px;
  box-shadow: 0 2px 8px rgb(9 42 20 / 10%);
}

.pm-jump-input {
  width: 64px;
  padding: 2px 6px;
  font-size: 12px;
  text-align: center;
  outline: none;
  border: 1px solid rgb(0 0 0 / 12%);
  border-radius: 4px;
}

.pm-jump-input:focus {
  border-color: #18a058;
}

/* ---- 图例卡内开关行 ---- */
.pm-legend-extra {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  padding-top: 6px;
  margin-top: 6px;
  font-size: 12px;
  color: #868e96;
  border-top: 1px dashed rgb(0 0 0 / 8%);
}

/* ---- 操作速查卡 ---- */
.pm-help-card {
  position: absolute;
  bottom: 54px;
  left: 12px;
  z-index: 6;
  width: 300px;
  padding: 12px 14px;
  background: rgb(255 255 255 / 97%);
  border: 1px solid rgb(0 0 0 / 10%);
  border-radius: 12px;
  box-shadow: 0 10px 30px rgb(9 42 20 / 16%);
}

.pm-help-head {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
}

.pm-help-head button {
  color: #868e96;
  cursor: pointer;
  background: none;
  border: none;
}

.pm-help-row {
  display: flex;
  gap: 8px;
  align-items: baseline;
  padding: 4px 0;
  font-size: 12px;
  color: #495057;
}

.pm-help-row kbd {
  padding: 1px 6px;
  font-size: 11px;
  background: #f1f3f5;
  border: 1px solid #dee2e6;
  border-radius: 4px;
}

/* ---- 规划区说明（纯提示，不拦截鼠标：盖住的瓷片仍可悬停/点开档案） ---- */
.pm-plan-note {
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: 5;
  padding: 10px 18px;
  font-size: 13px;
  color: #868e96;
  pointer-events: none;
  user-select: none;
  background: rgb(255 255 255 / 92%);
  border: 1px dashed #ced4da;
  border-radius: 10px;
  transform: translate(-50%, -50%);
}

/* ---- 最近查看墓区 ---- */
.pm-recent-sections {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  padding: 6px 0 2px;
  font-size: 12px;
}

.pm-recent-label {
  color: #adb5bd;
}

.pm-recent-sections button {
  padding: 2px 10px;
  color: #1971c2;
  cursor: pointer;
  background: #e7f5ff;
  border: none;
  border-radius: 999px;
}

.pm-recent-sections button:hover {
  background: #d0ebff;
}

/* ---- 缩放浮控件 ---- */
.pm-zoom {
  position: absolute;
  right: 12px;
  bottom: 12px;
  z-index: 5;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pm-zoom-val {
  padding: 4px 0;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: #868e96;
  text-align: center;
  user-select: none;
}

.pm-jump-help {
  width: 20px;
  height: 20px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
  color: #1971c2;
  cursor: pointer;
  background: #e7f5ff;
  border: 1px solid #b0d5f5;
  border-radius: 999px;
}

.pm-jump-help:hover {
  background: #d0ebff;
}

.pm-zoom button {
  width: 28px;
  height: 28px;
  font-size: 14px;
  line-height: 1;
  color: #495057;
  cursor: pointer;
  background: rgb(255 255 255 / 95%);
  border: 1px solid rgb(0 0 0 / 10%);
  border-radius: 8px;
  box-shadow: 0 2px 8px rgb(9 42 20 / 10%);
}

.pm-zoom button:hover {
  color: #18a058;
  border-color: #18a058;
}

/* ---- 迷你动作条 ---- */
.pm-actionbar {
  position: absolute;
  bottom: 12px;
  left: 50%;
  z-index: 6;
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 6px 14px;
  background: rgb(255 255 255 / 97%);
  border: 1px solid rgb(0 0 0 / 8%);
  border-radius: 999px;
  box-shadow: 0 8px 22px rgb(9 42 20 / 18%);
  transform: translateX(-50%);
}

.pm-actionbar-code {
  font-size: 12px;
  font-weight: 700;
}

/* ---- 多维筛选浮卡 ---- */
.pm-adv-card {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 7;
  width: 220px;
  padding: 10px 12px;
  background: rgb(255 255 255 / 97%);
  border: 1px solid rgb(0 0 0 / 8%);
  border-radius: 12px;
  box-shadow: 0 10px 26px rgb(9 42 20 / 16%);
}

.pm-adv-row {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 8px;
}

.pm-adv-row:last-child {
  margin-bottom: 0;
}

.pm-adv-k {
  flex-shrink: 0;
  width: 32px;
  font-size: 11px;
  color: #868e96;
}

/* ---- 智能推荐浮卡 ---- */
.pm-recommend-card {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 7;
  width: 250px;
  padding: 10px 12px;
  background: rgb(255 255 255 / 97%);
  border: 1px solid rgb(230 73 128 / 25%);
  border-radius: 12px;
  box-shadow: 0 10px 26px rgb(230 73 128 / 14%);
}

.pm-recommend-list {
  margin-top: 8px;
}

.pm-recommend-item {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 7px 8px;
  cursor: pointer;
  border-radius: 8px;
}

.pm-recommend-item:hover {
  background: rgb(230 73 128 / 7%);
}

.pm-recommend-no {
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  font-size: 11px;
  font-weight: 700;
  line-height: 20px;
  color: #fff;
  text-align: center;
  background: #e64980;
  border-radius: 999px;
}

.pm-recommend-main {
  flex: 1;
  min-width: 0;
}

.pm-recommend-code {
  font-size: 12px;
  font-weight: 600;
}

.pm-recommend-reason {
  margin-top: 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 10px;
  color: #868e96;
  white-space: nowrap;
}

.pm-recommend-score {
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 700;
  color: #e64980;
}

.pm-recommend-tip {
  margin-top: 8px;
  font-size: 11px;
  color: #adb5bd;
  text-align: center;
}

/* ---- 最近查看浮层 ---- */
.pm-recent-card {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 7;
  width: 200px;
  padding: 10px 12px;
  background: rgb(255 255 255 / 97%);
  border: 1px solid rgb(0 0 0 / 8%);
  border-radius: 12px;
  box-shadow: 0 10px 26px rgb(9 42 20 / 16%);
}

.pm-recent-item {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  padding: 6px 4px;
  cursor: pointer;
  border-radius: 6px;
}

.pm-recent-item:hover {
  background: rgb(24 160 88 / 7%);
}

.pm-recent-code {
  font-size: 12px;
  font-weight: 600;
}

.pm-recent-time {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: #adb5bd;
}

.pm-recent-empty {
  padding: 10px 0;
  font-size: 11px;
  color: #adb5bd;
  text-align: center;
}

/* ---- 打印：只留地图 ---- */
.pm-actionbar-close {
  font-size: 11px;
  color: #adb5bd;
  cursor: pointer;
  background: none;
  border: 0;
}

@media print {
  .pm-tree,
  .pm-toolbar,
  .pm-legend-pill,
  .pm-legend-card,
  .pm-adv-card,
  .pm-recommend-card,
  .pm-recent-card,
  .pm-filter-banner,
  .pm-jump,
  .pm-help-card,
  .pm-recent-sections,
  .pm-zoom,
  .pm-actionbar {
    display: none !important;
  }

  .pm-root,
  .pm-main,
  .pm-stage,
  .pm-viewport,
  .map-scaler {
    height: auto !important;
    overflow: visible !important;
    border: 0 !important;
    box-shadow: none !important;
  }
}
</style>
