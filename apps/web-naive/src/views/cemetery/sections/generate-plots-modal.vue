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

import {
  NCheckbox,
  NInputNumber,
  NRadioButton,
  NRadioGroup,
  NSelect,
} from 'naive-ui';

import { message } from '#/adapter/naive';
import { generatePlotsApi, getPlotTypeListApi } from '#/api';
import { useCemeteryStore } from '#/store';

import {
  DEFAULT_PLOT_NUMBER_RULE,
  DEFAULT_PLOT_NUMBER_SEP,
  formatPlotNo,
  formatSkippedNos,
  layoutPlotNumbers,
  listSkippedNos,
} from '../shared/plot-numbering';
import NumberChips from './number-chips.vue';

/**
 * 规划格位：左侧选排列方式、编号与调号规则，右侧实时预览每个格位的完整编号。
 * 编号 = 前编号（第几排）+ 分隔符 + 后编号（第几位），如 1-1、1-2。
 * 预览与提交共用同一个编号引擎，生成结果与预览完全一致。
 */
defineOptions({ name: 'GeneratePlotsModal' });

interface ModalData {
  onSuccess?: () => Promise<void> | void;
  section: CemeterySection;
}

type GridPos = Record<string, string>;
interface GridLabel {
  /** 是否第 1 排（前编号等于起始号的那一排） */
  first: boolean;
  key: string;
  pos: GridPos;
  rowNo: number;
  type: 'label';
}
interface GridCell {
  cell?: NumberedPlotCell;
  key: string;
  /** 完整编号超过 5 个字符（如连续编到上千）时收小字号 */
  long: boolean;
  pos: GridPos;
  /** 完整编号 */
  text: string;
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
/** 编号分隔符的常用选项；'' = 不分隔 */
const SEP_OPTIONS: Array<{ label: string; value: string }> = [
  { label: '-', value: '-' },
  { label: '·', value: '·' },
  { label: '.', value: '.' },
  { label: '无', value: '' },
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
const sep = ref(DEFAULT_PLOT_NUMBER_SEP);
const startRowNo = ref<null | number>(1);
const startNo = ref<null | number>(1);
const skipRows = ref(false);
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
  sep.value = DEFAULT_PLOT_NUMBER_SEP;
  startRowNo.value = 1;
  startNo.value = 1;
  skipRows.value = false;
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
  skipRows: skipRows.value,
  snake: snake.value,
  start: start.value,
  startNo: startNo.value ?? 1,
  startRowNo: startRowNo.value ?? 1,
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

/** 调号会跳过的号（按区间压缩展示）；「前编号也跳号」时合并成一个去重列表，免得撑破一行 */
const skipSummary = computed(() => {
  const rule = numberRule.value;
  const nos = listSkippedNos(rule, rule.startNo, numbering.value.lastNo);
  if (skipRows.value) {
    nos.push(
      ...listSkippedNos(rule, rule.startRowNo, numbering.value.lastRowNo),
    );
  }
  return nos.length === 0 ? '无' : formatSkippedNos(nos, 6);
});

/** 编号示例：第 1 排的前两格 */
const noSample = computed(() =>
  numbering.value.cells
    .slice(0, 2)
    .map((cell) => formatPlotNo(cell.rowNo, cell.colNo, sep.value))
    .join('、'),
);

/** 末号 = 编号顺序上最后一个格位的完整编号 */
const lastNoText = computed(() => {
  const last = numbering.value.cells.at(-1);
  return last ? formatPlotNo(last.rowNo, last.colNo, sep.value) : '';
});

/** 当前排列方式的一句话解释（只解释最容易误解的「编号范围」） */
const arrangeHint = computed(() =>
  continuous.value
    ? '全区连续：后排接着前排的后编号继续编'
    : '每排重编：每排的后编号都从起始号开始',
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

  const firstRowNo = numberRule.value.startRowNo;
  const items: GridItem[] = [];
  const addCells = (rowOffset: number, colOffset: number) => {
    for (const [ri, row] of rowIdx.entries()) {
      for (const [ci, col] of colIdx.entries()) {
        const cell = cellAt(row, col);
        const text = cell
          ? formatPlotNo(cell.rowNo, cell.colNo, sep.value)
          : '';
        items.push({
          cell,
          key: `c-${row}-${col}`,
          long: text.length > 5,
          pos: {
            gridColumn: `${ci + colOffset}`,
            gridRow: `${ri + rowOffset}`,
          },
          text,
          type: 'cell',
        });
      }
    }
  };
  /** 排标签：取该排起始号一侧第一格的前编号 */
  const labelItem = (
    line: number,
    first: NumberedPlotCell | undefined,
    pos: GridPos,
  ): GridLabel => ({
    first: first?.rowNo === firstRowNo,
    key: `l-${line}`,
    pos,
    rowNo: first?.rowNo ?? firstRowNo,
    type: 'label',
  });
  if (horizontal) {
    // 排标签固定在第 1 排起始号所在的一侧
    if (leftStart) {
      for (const [ri, row] of rowIdx.entries()) {
        items.push(
          labelItem(row, cellAt(row, posFirst), {
            gridColumn: '1',
            gridRow: `${ri + 1}`,
          }),
        );
      }
      addCells(1, 2);
    } else {
      addCells(1, 1);
      for (const [ri, row] of rowIdx.entries()) {
        items.push(
          labelItem(row, cellAt(row, posFirst), {
            gridColumn: `${colIdx.length + 1}`,
            gridRow: `${ri + 1}`,
          }),
        );
      }
    }
  } else if (topStart) {
    for (const [ci, col] of colIdx.entries()) {
      items.push(
        labelItem(col, cellAt(posFirst, col), {
          gridColumn: `${ci + 1}`,
          gridRow: '1',
        }),
      );
    }
    addCells(2, 1);
  } else {
    addCells(1, 1);
    for (const [ci, col] of colIdx.entries()) {
      items.push(
        labelItem(col, cellAt(posFirst, col), {
          gridColumn: `${ci + 1}`,
          gridRow: `${rowIdx.length + 1}`,
        }),
      );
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
      numberSep: sep.value,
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
          <div class="gp-title">排列</div>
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
              <div class="gp-seg">
                <button
                  v-for="opt in START_OPTIONS"
                  :key="opt.value"
                  class="gp-seg-btn"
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

        <!-- 编号 = 前编号（第几排）+ 分隔符 + 后编号（第几位），三个控件按编号顺序排 -->
        <section class="gp-group">
          <div class="gp-title">编号</div>
          <div class="gp-row3">
            <div class="gp-field">
              <span>前编号起始</span>
              <NInputNumber
                v-model:value="startRowNo"
                :min="1"
                :precision="0"
                size="small"
              />
            </div>
            <div class="gp-field">
              <span>分隔符</span>
              <div class="gp-seg">
                <button
                  v-for="opt in SEP_OPTIONS"
                  :key="opt.label"
                  class="gp-seg-btn"
                  :class="{ active: sep === opt.value }"
                  :title="
                    opt.value === ''
                      ? '前后编号直接相连'
                      : `编号形如 1${opt.value}1`
                  "
                  type="button"
                  @click="sep = opt.value"
                >
                  {{ opt.label }}
                </button>
              </div>
            </div>
            <div class="gp-field">
              <span>后编号起始</span>
              <NInputNumber
                v-model:value="startNo"
                :min="1"
                :precision="0"
                size="small"
              />
            </div>
          </div>
          <p class="gp-hint">
            前编号 = 第几排，后编号 = 第几位，如 {{ noSample }}
          </p>
        </section>

        <section class="gp-group">
          <div class="gp-title">调号</div>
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
          <div class="gp-skip-line">
            <NCheckbox v-model:checked="skipRows" size="small">
              前编号也跳号
            </NCheckbox>
            <span class="gp-skip-sum">
              将跳过 <b>{{ skipSummary }}</b>
            </span>
          </div>
        </section>
      </div>

      <div class="gp-preview">
        <div class="gp-preview-head">
          <b>编号预览</b>
          <span class="gp-stat">
            共 <b>{{ totalCount }}</b> 位 · {{ numbering.groupCount }} 排 ×
            {{ numbering.groupLen }} 位 · 跳过
            <b>{{ numbering.skippedCount }}</b> 个号 · 末号
            <b>{{ lastNoText }}</b>
          </span>
          <span v-if="grid.truncated" class="gp-note">
            仅预览靠起始角一侧的 {{ grid.lines.length }} 排 ×
            {{ grid.posUsed }} 位
          </span>
          <span class="gp-note">
            <span class="gp-skip-demo">跳 4</span>
            表示该位置之前跳过了 4 号；跳过的号不占格位，编号顺延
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
                :class="{ 'gp-rowtag--first': item.first }"
                :style="item.pos"
              >
                {{ item.rowNo }}排
              </div>
              <div
                v-else
                class="gp-cell"
                :class="{ 'gp-cell--long': item.long }"
                :style="item.pos"
              >
                <span v-if="item.cell?.skippedBefore.length" class="gp-skip">
                  跳 {{ formatSkippedNos(item.cell.skippedBefore, 2) }}
                </span>
                <b>{{ item.text }}</b>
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
  gap: 10px;
  padding-right: 18px;
  border-right: 1px dashed rgb(0 0 0 / 10%);
}

.gp-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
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

/* 编号一行三格：前编号 | 分隔符 | 后编号，按编号本身的顺序排 */
.gp-row3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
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

.gp-seg {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 3px;
}

.gp-seg-btn {
  height: 28px;
  padding: 0;
  font-size: 12px;
  font-weight: 600;
  color: #343a40;
  cursor: pointer;
  background: #f1f3f5;
  border: 1px solid transparent;
  border-radius: 6px;
  transition: all 0.15s ease;
}

.gp-seg-btn:hover {
  background: #e9ecef;
}

.gp-seg-btn.active {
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

/* 调号说明行：开关 + 将跳过的号，放不下时自动换行 */
.gp-skip-line {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
  align-items: center;
  min-height: 22px;
  font-size: 12px;
  color: #868e96;
}

.gp-skip-sum b {
  font-weight: 600;
  color: #e8590c;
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

/* 完整编号较长（如 1-1234）时收小，保证不出格 */
.gp-cell--long b {
  font-size: 11px;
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

.gp-preview-body--dense .gp-cell--long b {
  font-size: 10px;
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
