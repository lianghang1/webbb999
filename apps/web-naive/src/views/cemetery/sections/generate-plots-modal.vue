<script lang="ts" setup>
import type {
  CemeteryPlotType,
  CemeterySection,
  NumberedPlotCell,
  PlotNumberRule,
  PlotNumberStart,
  PlotOrient,
} from '#/api/cemetery/types';

import { computed, ref, watch } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import { NInputNumber, NRadioButton, NRadioGroup, NSelect } from 'naive-ui';

import { message } from '#/adapter/naive';
import { generatePlotsApi, getPlotTypeListApi } from '#/api';
import { useCemeteryStore } from '#/store';

import {
  DEFAULT_PLOT_NUMBER_RULE,
  formatSkippedNos,
  layoutPlotNumbers,
  listSkippedNos,
} from '../shared/plot-numbering';
import NumberChips from './number-chips.vue';

/**
 * 规划格位：左侧选排列方式与调号规则，右侧实时预览每个格位的「排-号」。
 * 预览与提交共用同一个编号引擎，生成结果与预览完全一致。
 */
defineOptions({ name: 'GeneratePlotsModal' });

interface ModalData {
  onSuccess?: () => Promise<void> | void;
  section: CemeterySection;
}

type GridPos = Record<string, string>;
interface GridLabel {
  key: string;
  pos: GridPos;
  rowNo: number;
  type: 'label';
}
interface GridCell {
  cell?: NumberedPlotCell;
  key: string;
  pos: GridPos;
  type: 'cell';
}
type GridItem = GridCell | GridLabel;

/** 预览最多显示的排数 / 每排位数，超出部分只取靠起始角一侧 */
const PREVIEW_LINES = 8;
const PREVIEW_POS = 10;

/** 预览超过这么多行就压矮格子（竖向排位数多、或排数多时），保证一屏放得下 */
const DENSE_ROW_THRESHOLD = 7;

const START_OPTIONS: Array<{ label: string; value: PlotNumberStart }> = [
  { label: '左上', value: 'tl' },
  { label: '右上', value: 'tr' },
  { label: '左下', value: 'bl' },
  { label: '右下', value: 'br' },
];
const CRYPT_OPTIONS = [
  { label: '单穴', value: 1 },
  { label: '双穴（合葬）', value: 2 },
  { label: '多穴（家族墓，4穴）', value: 4 },
];

const store = useCemeteryStore();

// ---------------------------------------------------------------- 参数

const rows = ref<null | number>(6);
const cols = ref<null | number>(10);
const orient = ref<PlotOrient>('h');
const snake = ref(false);
const continuous = ref(false);
const start = ref<PlotNumberStart>('tl');
const startNo = ref<null | number>(1);
const skipDigits = ref<number[]>([4]);
const skipNumbers = ref<number[]>([]);
const typeId = ref<null | string>(null);
const cryptCount = ref(1);
const area = ref<null | number>(null);
const price = ref<null | number>(null);
const plotTypes = ref<CemeteryPlotType[]>([]);

const typeOptions = computed(() =>
  plotTypes.value.map((item) => ({ label: item.name, value: item.id })),
);

function resetForm() {
  rows.value = 6;
  cols.value = 10;
  orient.value = 'h';
  snake.value = false;
  continuous.value = false;
  start.value = 'tl';
  startNo.value = 1;
  skipDigits.value = [...(DEFAULT_PLOT_NUMBER_RULE.skipDigits ?? [])];
  skipNumbers.value = [];
  typeId.value = null;
  cryptCount.value = 1;
  area.value = null;
  price.value = null;
}

// ---------------------------------------------------------------- 编号与预览

const numberRule = computed<PlotNumberRule>(() => ({
  continuous: continuous.value,
  orient: orient.value,
  skipDigits: skipDigits.value,
  skipNumbers: skipNumbers.value,
  snake: snake.value,
  start: start.value,
  startNo: startNo.value ?? 1,
}));

/**
 * 物理网格：输入始终按字面理解——排数 = 有几条排，每排位数 = 一条排里几位。
 * 竖向排时「排」沿竖直方向延伸，所以排数落在水平轴（列）上。
 */
const physicalRows = computed(() =>
  orient.value === 'v' ? (cols.value ?? 1) : (rows.value ?? 1),
);
const physicalCols = computed(() =>
  orient.value === 'v' ? (rows.value ?? 1) : (cols.value ?? 1),
);

const numbering = computed(() =>
  layoutPlotNumbers(physicalRows.value, physicalCols.value, numberRule.value),
);

const totalCount = computed(() => numbering.value.cells.length);

/** 本次规划会跳过的号（按区间压缩展示） */
const skipSummary = computed(() => {
  const rule = numberRule.value;
  const nos = listSkippedNos(rule, rule.startNo, numbering.value.lastNo);
  return nos.length === 0 ? '无' : formatSkippedNos(nos, 6);
});

/** 当前排列方式的一句话解释（只解释最容易误解的「编号范围」） */
const arrangeHint = computed(() =>
  continuous.value
    ? '全区连续：后排接着前排的号继续编'
    : '每排重编：每排都从起始号开始',
);

/** 自某个方向起取 count 条物理线（1 起），返回升序索引 */
function lineWindow(total: number, count: number, forward: boolean) {
  const first = forward ? 1 : Math.max(1, total - count + 1);
  const list: number[] = [];
  for (let i = 0; i < Math.min(count, total); i++) {
    list.push(first + i);
  }
  return list;
}

/**
 * 预览网格：排所在轴取前 PREVIEW_LINES 条线，沿排方向取前 PREVIEW_POS 个位置。
 * 返回按「行优先」排好的格子与排标签，用 gridColumn/gridRow 精确落位。
 */
const grid = computed(() => {
  const totalRows = physicalRows.value;
  const totalCols = physicalCols.value;
  const horizontal = orient.value !== 'v';
  const leftStart = start.value === 'bl' || start.value === 'tl';
  const topStart = start.value === 'tl' || start.value === 'tr';
  const lineTotal = horizontal ? totalRows : totalCols;
  const posTotal = horizontal ? totalCols : totalRows;
  const linesForward = horizontal ? topStart : leftStart;
  const posForward = horizontal ? leftStart : topStart;
  const lines = lineWindow(lineTotal, PREVIEW_LINES, linesForward);
  const positions = lineWindow(posTotal, PREVIEW_POS, posForward);
  const rowIdx = horizontal ? lines : positions;
  const colIdx = horizontal ? positions : lines;

  const posFirst = positions[0] ?? 1;
  const cellAt = (row: number, col: number) =>
    numbering.value.cells.find((c) => c.row === row && c.col === col);

  const items: GridItem[] = [];
  const addCells = (rowOffset: number, colOffset: number) => {
    for (const [ri, row] of rowIdx.entries()) {
      for (const [ci, col] of colIdx.entries()) {
        items.push({
          cell: cellAt(row, col),
          key: `c-${row}-${col}`,
          pos: {
            gridColumn: `${ci + colOffset}`,
            gridRow: `${ri + rowOffset}`,
          },
          type: 'cell',
        });
      }
    }
  };
  if (horizontal) {
    // 排标签固定在第 1 排起始号所在的一侧
    if (leftStart) {
      for (const [ri, row] of rowIdx.entries()) {
        const first = cellAt(row, posFirst);
        items.push({
          key: `l-${row}`,
          pos: { gridColumn: '1', gridRow: `${ri + 1}` },
          rowNo: first?.rowNo ?? ri + 1,
          type: 'label',
        });
      }
      addCells(1, 2);
    } else {
      addCells(1, 1);
      for (const [ri, row] of rowIdx.entries()) {
        const first = cellAt(row, posFirst);
        items.push({
          key: `l-${row}`,
          pos: { gridColumn: `${colIdx.length + 1}`, gridRow: `${ri + 1}` },
          rowNo: first?.rowNo ?? ri + 1,
          type: 'label',
        });
      }
    }
  } else if (topStart) {
    for (const [ci, col] of colIdx.entries()) {
      const first = cellAt(posFirst, col);
      items.push({
        key: `l-${col}`,
        pos: { gridColumn: `${ci + 1}`, gridRow: '1' },
        rowNo: first?.rowNo ?? ci + 1,
        type: 'label',
      });
    }
    addCells(2, 1);
  } else {
    addCells(1, 1);
    for (const [ci, col] of colIdx.entries()) {
      const first = cellAt(posFirst, col);
      items.push({
        key: `l-${col}`,
        pos: { gridColumn: `${ci + 1}`, gridRow: `${rowIdx.length + 1}` },
        rowNo: first?.rowNo ?? ci + 1,
        type: 'label',
      });
    }
  }

  const labelLine = horizontal ? 0 : 1;
  const labelPos = horizontal ? 1 : 0;
  return {
    dense: rowIdx.length > DENSE_ROW_THRESHOLD,
    horizontal,
    items,
    lines,
    lineTotal,
    posTotal,
    posUsed: positions.length,
    style: {
      'grid-template-columns': `repeat(${colIdx.length + labelPos}, max-content)`,
      'grid-template-rows': `repeat(${rowIdx.length + labelLine}, max-content)`,
    },
    truncated: lines.length < lineTotal || positions.length < posTotal,
  };
});

// ---------------------------------------------------------------- 弹窗

const [Modal, modalApi] = useVbenModal<ModalData>({
  class: 'w-[1000px] max-w-[94vw]',
  fullscreenButton: false,
  onCancel() {
    modalApi.close();
  },
  onConfirm: submit,
  async onOpenChange(isOpen) {
    if (!isOpen) {
      return;
    }
    const data = modalApi.getData();
    modalApi.setState({ title: `规划格位 · ${data?.section?.name ?? ''}` });
    resetForm();
    plotTypes.value = await getPlotTypeListApi();
  },
});

watch(
  totalCount,
  (count) => {
    modalApi.setState({ confirmText: `生成 ${count} 个格位` });
  },
  { immediate: true },
);

async function submit() {
  const data = modalApi.getData();
  if (!data?.section?.id) {
    return;
  }
  if (!rows.value || !cols.value) {
    message.warning('请填写排数与每排位数');
    return;
  }
  if (!typeId.value) {
    message.warning('请选择规划墓型');
    return;
  }
  modalApi.setState({ loading: true });
  try {
    const result = await generatePlotsApi(data.section.id, {
      area: area.value ?? undefined,
      cells: numbering.value.cells,
      cols: physicalCols.value,
      cryptCount: cryptCount.value,
      orient: orient.value,
      parkId: store.currentParkId,
      price: price.value ?? undefined,
      rows: physicalRows.value,
      typeId: typeId.value,
    });
    message.success(`已规划 ${result?.count ?? 0} 个格位`);
    modalApi.close();
    await data?.onSuccess?.();
  } finally {
    modalApi.setState({ loading: false });
  }
}
</script>

<template>
  <Modal>
    <div class="gp">
      <div class="gp-params">
        <section class="gp-group">
          <div class="gp-title">规模</div>
          <div class="gp-row2">
            <div class="gp-inline">
              <span>排数</span>
              <NInputNumber
                v-model:value="rows"
                :max="50"
                :min="1"
                :precision="0"
                size="small"
              />
            </div>
            <div class="gp-inline">
              <span>每排位数</span>
              <NInputNumber
                v-model:value="cols"
                :max="50"
                :min="1"
                :precision="0"
                size="small"
              />
            </div>
          </div>
        </section>

        <section class="gp-group">
          <div class="gp-title">排列方式</div>
          <div class="gp-row2">
            <div class="gp-field">
              <span>排的方向</span>
              <NRadioGroup v-model:value="orient" size="small">
                <NRadioButton value="h">横向排</NRadioButton>
                <NRadioButton value="v">竖向排</NRadioButton>
              </NRadioGroup>
            </div>
            <div class="gp-field">
              <span>编号走向</span>
              <NRadioGroup v-model:value="snake" size="small">
                <NRadioButton :value="false">顺排</NRadioButton>
                <NRadioButton :value="true">Z 型</NRadioButton>
              </NRadioGroup>
            </div>
          </div>
          <div class="gp-row2">
            <div class="gp-field">
              <span>编号范围</span>
              <NRadioGroup v-model:value="continuous" size="small">
                <NRadioButton :value="false">每排重编</NRadioButton>
                <NRadioButton :value="true">全区连续</NRadioButton>
              </NRadioGroup>
            </div>
            <div class="gp-field">
              <span>起始角</span>
              <div class="gp-start-grid">
                <button
                  v-for="opt in START_OPTIONS"
                  :key="opt.value"
                  class="gp-start-btn"
                  :class="{ active: start === opt.value }"
                  title="第 1 排第 1 号所在的位置"
                  type="button"
                  @click="start = opt.value"
                >
                  {{ opt.label }}
                </button>
              </div>
            </div>
          </div>
          <p class="gp-hint">{{ arrangeHint }}</p>
        </section>

        <section class="gp-group">
          <div class="gp-title">调号</div>
          <div class="gp-row2">
            <div class="gp-inline">
              <span>起始号</span>
              <NInputNumber
                v-model:value="startNo"
                :min="1"
                :precision="0"
                size="small"
              />
            </div>
            <div class="gp-field gp-field--total">
              <span>将跳过</span>
              <b>{{ skipSummary }}</b>
            </div>
          </div>
          <div class="gp-row2">
            <div class="gp-field">
              <span>跳过含…的号</span>
              <NumberChips v-model:values="skipDigits" prefix="含 " />
            </div>
            <div class="gp-field">
              <span>另跳过指定号</span>
              <NumberChips
                v-model:values="skipNumbers"
                placeholder="如 44、104，回车"
              />
            </div>
          </div>
          <p class="gp-hint">跳过的号不占格位，编号顺延到下一个可用号。</p>
        </section>
      </div>

      <div class="gp-preview">
        <div class="gp-preview-head">
          <b>编号预览</b>
          <span class="gp-stat">
            共 <b>{{ totalCount }}</b> 位 · {{ numbering.groupCount }} 排 ×
            {{ numbering.groupLen }} 位 · 跳过
            <b>{{ numbering.skippedCount }}</b> 个号 · 末号
            <b>{{ numbering.lastNo }}</b>
          </span>
          <span v-if="grid.truncated" class="gp-note">
            仅预览靠起始角一侧的 {{ grid.lines.length }} 排 ×
            {{ grid.posUsed }} 位
          </span>
          <span class="gp-note">
            <span class="gp-skip-demo">跳 4</span>
            表示该位置之前跳过了 4 号
          </span>
        </div>
        <div
          class="gp-preview-body"
          :class="{ 'gp-preview-body--dense': grid.dense }"
        >
          <div class="gp-grid" :style="grid.style">
            <template v-for="item in grid.items" :key="item.key">
              <div
                v-if="item.type === 'label'"
                class="gp-rowtag"
                :class="{ 'gp-rowtag--first': item.rowNo === 1 }"
                :style="item.pos"
              >
                {{ item.rowNo }}排
              </div>
              <div v-else class="gp-cell" :style="item.pos">
                <span v-if="item.cell?.skippedBefore.length" class="gp-skip">
                  跳 {{ formatSkippedNos(item.cell.skippedBefore, 2) }}
                </span>
                <b>{{ item.cell?.colNo }}</b>
              </div>
            </template>
          </div>
        </div>

        <!-- 规格：预览下方单行 -->
        <div class="gp-spec">
          <div class="gp-inline">
            <span>规划墓型 <i class="gp-req">*</i></span>
            <NSelect
              v-model:value="typeId"
              :options="typeOptions"
              placeholder="请选择规划墓型"
              size="small"
            />
          </div>
          <div class="gp-inline">
            <span>穴数</span>
            <NSelect
              v-model:value="cryptCount"
              :options="CRYPT_OPTIONS"
              size="small"
            />
          </div>
          <div class="gp-inline">
            <span>面积</span>
            <NInputNumber
              v-model:value="area"
              :min="0"
              :show-button="false"
              :step="0.1"
              size="small"
              suffix="㎡"
            />
          </div>
          <div class="gp-inline">
            <span>参考价</span>
            <NInputNumber
              v-model:value="price"
              :min="0"
              :show-button="false"
              :step="100"
              size="small"
              suffix="元"
            />
          </div>
        </div>
      </div>
    </div>
  </Modal>
</template>

<style scoped>
.gp {
  display: grid;

  /* 左栏两列各需 176px：「每排重编 / 全区连续」按钮组宽 171px，窄了会压到「起始角」 */
  grid-template-columns: 380px minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

@media (width <= 860px) {
  .gp {
    grid-template-columns: 1fr;
  }

  .gp-params {
    padding-right: 0;
    border-right: none;
  }
}

.gp-params {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-right: 18px;
  border-right: 1px dashed rgb(0 0 0 / 10%);
}

.gp-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gp-title {
  padding-left: 8px;
  font-size: 12px;
  font-weight: 700;
  color: #495057;
  border-left: 3px solid #40c057;
}

.gp-row2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.gp-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  font-size: 12px;
  color: #868e96;
}

.gp-field--total b {
  display: flex;
  align-items: center;
  min-height: 30px;
  font-size: 12px;
  font-weight: 600;
  color: #e8590c;
}

.gp-inline {
  display: flex;
  gap: 6px;
  align-items: center;
  min-width: 0;
  font-size: 12px;
  color: #868e96;
}

.gp-inline > span {
  flex-shrink: 0;
}

/* 行内的数字输入框占满标签之外的剩余宽度 */
.gp-inline :deep(.n-input-number),
.gp-inline :deep(.n-select) {
  flex: 1;
  min-width: 0;
}

.gp-spec {
  display: grid;
  grid-template-columns: 2fr 1.3fr 1fr 1.3fr;
  gap: 10px;
  padding: 6px 12px;
  background: #f8f9fa;
  border: 1px solid rgb(0 0 0 / 6%);
  border-radius: 10px;
}

.gp-start-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 3px;
}

.gp-start-btn {
  height: 28px;
  padding: 0;
  font-size: 11px;
  color: #495057;
  cursor: pointer;
  background: #f1f3f5;
  border: 1px solid transparent;
  border-radius: 6px;
  transition: all 0.15s ease;
}

.gp-start-btn:hover {
  background: #e9ecef;
}

.gp-start-btn.active {
  font-weight: 700;
  color: #1971c2;
  background: rgb(25 113 194 / 12%);
  border-color: #1971c2;
}

.gp-req {
  font-style: normal;
  color: #e03131;
}

.gp-hint,
.gp-note {
  margin: 0;
  font-size: 11px;
  line-height: 1.6;
  color: #adb5bd;
}

.gp-preview {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.gp-preview-head {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  align-items: baseline;
  font-size: 14px;
}

.gp-stat {
  font-size: 12px;
  color: #868e96;
}

.gp-stat b {
  font-variant-numeric: tabular-nums;
  color: #212529;
}

.gp-preview-body {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 250px;
  padding: 18px 12px;
  overflow: auto;
  background: #fbfcfd;
  border: 1px solid rgb(0 0 0 / 6%);
  border-radius: 10px;
}

.gp-grid {
  display: grid;
  gap: 4px;
}

.gp-rowtag {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 42px;
  padding: 0 6px;
  font-size: 11px;
  color: #495057;
  background: #e9ecef;
  border-radius: 6px;
}

.gp-rowtag--first {
  font-weight: 700;
  color: #1971c2;
  background: rgb(25 113 194 / 14%);
}

.gp-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 46px;
  height: 40px;
  background: #f1f8f3;
  border: 1px solid #bfe3cc;
  border-radius: 6px;
}

.gp-cell b {
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  line-height: 16px;
  color: #14532d;
}

.gp-skip {
  padding: 0 4px;
  font-size: 9px;
  line-height: 11px;
  color: #e8590c;
  white-space: nowrap;
  background: #fff4e6;
  border-radius: 999px;
}

/* 行数较多时压矮格子，让预览、说明与规格栏在一屏内可见 */
.gp-preview-body--dense {
  min-height: 0;
  padding: 6px 10px;
}

.gp-preview-body--dense .gp-grid {
  gap: 3px;
}

.gp-preview-body--dense .gp-cell {
  height: 28px;
}

.gp-preview-body--dense .gp-cell b {
  font-size: 12px;
  line-height: 13px;
}

.gp-preview-body--dense .gp-skip {
  padding: 0 3px;
  font-size: 8px;
  line-height: 9px;
}

.gp-skip-demo {
  padding: 0 5px;
  font-size: 10px;
  color: #e8590c;
  white-space: nowrap;
  background: #fff4e6;
  border-radius: 999px;
}
</style>
