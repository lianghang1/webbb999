import type {
  CemeteryPlot,
  NumberedPlotCell,
  PlotNumberingResult,
  PlotNumberRule,
  PlotNumberStart,
  PlotOrient,
} from '#/api/cemetery/types';

/**
 * 格位编号引擎：给墓区的 rows × cols 网格分配「排号-号」。
 *
 * 物理坐标 row/col 固定为图面位置（row 自上而下、col 自左而右），
 * 业务编号 rowNo/colNo 由排列规则决定，两者分开存储。
 * 预览与生成共用这一个函数，保证所见即所得。
 */

/** 默认规则：横向排、顺排、每排从 1 号起、左上起编、跳过含 4 的号 */
export const DEFAULT_PLOT_NUMBER_RULE: PlotNumberRule = {
  continuous: false,
  orient: 'h',
  skipDigits: [4],
  skipNumbers: [],
  snake: false,
  start: 'tl',
  startNo: 1,
};

export function isSkippedNo(
  no: number,
  rule: Pick<PlotNumberRule, 'skipDigits' | 'skipNumbers'>,
): boolean {
  if (rule.skipNumbers?.includes(no)) {
    return true;
  }
  const text = String(no);
  return (rule.skipDigits ?? []).some((digit) => text.includes(String(digit)));
}

/** 列出 [from, to] 内会被跳过的号（界面提示用） */
export function listSkippedNos(
  rule: Pick<PlotNumberRule, 'skipDigits' | 'skipNumbers'>,
  from: number,
  to: number,
): number[] {
  const result: number[] = [];
  for (let no = from; no <= to; no++) {
    if (isSkippedNo(no, rule)) {
      result.push(no);
    }
  }
  return result;
}

/** 把跳过的号压缩成区间文案：[4,14,24] → "4、14、24"；[40..49] → "40~49" */
export function formatSkippedNos(nos: number[], maxItems = 8): string {
  const sorted = [...new Set(nos)].toSorted((a, b) => a - b);
  const at = (index: number) => sorted[index] ?? 0;
  const parts: string[] = [];
  let i = 0;
  while (i < sorted.length && parts.length < maxItems) {
    let j = i;
    while (j + 1 < sorted.length && at(j + 1) === at(j) + 1) {
      j++;
    }
    const from = at(i);
    const to = at(j);
    if (j - i >= 2) {
      parts.push(`${from}~${to}`);
    } else if (j > i) {
      parts.push(`${from}、${to}`);
    } else {
      parts.push(`${from}`);
    }
    i = j + 1;
  }
  return i < sorted.length ? `${parts.join('、')}…` : parts.join('、');
}

/**
 * 按规则给网格编号。
 *
 * - orient：排沿水平方向（h）还是竖直方向（v）延伸
 * - start：第 1 排第 1 号所在的角，决定排序方向与第 1 排的号方向
 * - snake：Z 型，偶数排的号方向与奇数排相反
 * - continuous：false 每排从起始号重编；true 全区沿用同一个号序列
 * - 跳号不占位：被跳过的号直接略过，格位数量不变
 */
export function layoutPlotNumbers(
  rows: number,
  cols: number,
  rule: PlotNumberRule,
): PlotNumberingResult {
  const horizontal = rule.orient !== 'v';
  const groupCount = Math.max(1, horizontal ? rows : cols);
  const groupLen = Math.max(1, horizontal ? cols : rows);
  const start: PlotNumberStart = rule.start ?? 'tl';
  const leftStart = start === 'bl' || start === 'tl';
  const topStart = start === 'tl' || start === 'tr';
  // 排号沿物理轴增长的方向；第 1 排内号增长的方向
  const groupsForward = horizontal ? topStart : leftStart;
  const nosForward = horizontal ? leftStart : topStart;
  const startNo = Math.max(1, Math.floor(rule.startNo || 1));

  const cells: NumberedPlotCell[] = [];
  let no = startNo;
  let skippedCount = 0;
  for (let group = 0; group < groupCount; group++) {
    if (!rule.continuous) {
      no = startNo;
    }
    const forward = rule.snake && group % 2 === 1 ? !nosForward : nosForward;
    for (let k = 0; k < groupLen; k++) {
      const skippedBefore: number[] = [];
      while (isSkippedNo(no, rule)) {
        skippedBefore.push(no);
        skippedCount++;
        no++;
      }
      // 排所在的物理线，以及沿排方向第 k 个位置的物理线
      const groupLine = groupsForward
        ? group + 1
        : (horizontal ? rows : cols) - group;
      const posLine = forward ? k + 1 : groupLen - k;
      cells.push({
        col: horizontal ? posLine : groupLine,
        colNo: no,
        row: horizontal ? groupLine : posLine,
        rowNo: group + 1,
        skippedBefore,
      });
      no++;
    }
  }

  let lastNo = startNo;
  for (const cell of cells) {
    lastNo = Math.max(lastNo, cell.colNo);
  }
  return {
    cells,
    groupCount,
    groupLen,
    lastNo,
    skippedCount,
  };
}

/** 排号（旧数据没有编号字段时回退到物理行） */
export function plotRowNo(plot: Pick<CemeteryPlot, 'row' | 'rowNo'>): number {
  return plot.rowNo ?? plot.row;
}

/** 号（旧数据没有编号字段时回退到物理列） */
export function plotNo(plot: Pick<CemeteryPlot, 'col' | 'colNo'>): number {
  return plot.colNo ?? plot.col;
}

/** 墓区排的方向（缺省横向） */
export function sectionOrient(
  section: null | undefined | { orient?: PlotOrient },
): PlotOrient {
  return section?.orient === 'v' ? 'v' : 'h';
}
