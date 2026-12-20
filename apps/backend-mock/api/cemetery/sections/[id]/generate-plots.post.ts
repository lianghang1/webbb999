import type { GeneratedPlotCell } from '~/utils/cemetery-store';

import { eventHandler, getRouterParam, readBody } from 'h3';
import {
  generatePlots,
  plotSectionHasPlots,
  sectionHasChildren,
} from '~/utils/cemetery-store';
import { verifyAccessToken } from '~/utils/jwt-utils';
import {
  unAuthorizedResponse,
  useResponseError,
  useResponseSuccess,
} from '~/utils/response';

/** 取正整数；非数字返回 NaN（随后会被校验拦下） */
function toInt(value: unknown): number {
  if (typeof value === 'number') {
    return Math.trunc(value);
  }
  if (typeof value === 'string') {
    return Number.parseInt(value, 10);
  }
  return Number.NaN;
}

/**
 * 校验前端编号引擎给出的格位清单：
 * 必须是 1~rows × 1~cols 内的整数坐标、业务编号为正整数、物理位置不重复。
 */
function normalizeCells(
  raw: unknown,
  rows: number,
  cols: number,
): GeneratedPlotCell[] | null {
  if (!Array.isArray(raw) || raw.length === 0) {
    return null;
  }
  const seen = new Set<string>();
  const cells: GeneratedPlotCell[] = [];
  for (const item of raw) {
    const cell = (item ?? {}) as Record<string, unknown>;
    const row = toInt(cell.row);
    const col = toInt(cell.col);
    const rowNo = toInt(cell.rowNo);
    const colNo = toInt(cell.colNo);
    const valid = [row, col, rowNo, colNo].every(
      (n) => Number.isInteger(n) && n >= 1,
    );
    if (!valid || row > rows || col > cols) {
      return null;
    }
    const key = `${row}-${col}`;
    if (seen.has(key)) {
      return null;
    }
    seen.add(key);
    cells.push({ col, colNo, row, rowNo });
  }
  return cells;
}

export default eventHandler(async (event) => {
  const userinfo = verifyAccessToken(event);
  if (!userinfo) {
    return unAuthorizedResponse(event);
  }
  const id = getRouterParam(event, 'id');
  const body = await readBody(event);
  if (!id || !body) {
    return useResponseError('参数缺失');
  }
  const rows = Number.parseInt(`${body.rows}`, 10);
  const cols = Number.parseInt(`${body.cols}`, 10);
  if (!rows || !cols || rows < 1 || cols < 1 || rows > 50 || cols > 50) {
    return useResponseError('排数与每排位数须在 1~50 之间');
  }
  if (!body.typeId) {
    return useResponseError('请选择规划墓型');
  }
  if (sectionHasChildren(id)) {
    return useResponseError('该墓区存在下级墓区，只能在最末级墓区规划格位');
  }
  if (plotSectionHasPlots(id)) {
    return useResponseError('该墓区已规划过格位，不可重复规划');
  }
  const cells = normalizeCells(body.cells, rows, cols);
  if (!cells) {
    return useResponseError('编号结果无效，请刷新页面后重试');
  }
  const parsedCrypt = Number.parseInt(`${body.cryptCount}`, 10);
  const created = generatePlots({
    parkId: String(body.parkId),
    sectionId: id,
    typeId: String(body.typeId),
    cells,
    orient: body.orient === 'v' ? 'v' : 'h',
    // 分隔符最多 2 个字符；'' 表示不分隔，所以不能用 || 兜底
    numberSep:
      typeof body.numberSep === 'string'
        ? body.numberSep.trim().slice(0, 2)
        : undefined,
    cryptCount: [1, 2, 4].includes(parsedCrypt) ? parsedCrypt : 1,
    area:
      body.area === undefined || body.area === null
        ? undefined
        : Number(body.area),
    price:
      body.price === undefined || body.price === null
        ? undefined
        : Number(body.price),
  });
  if (!created) {
    return useResponseError('墓区不存在');
  }
  return useResponseSuccess({ count: created.length });
});
