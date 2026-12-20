import { describe, expect, it } from 'vitest';

import {
  DEFAULT_PLOT_NUMBER_RULE,
  formatPlotNo,
  formatSkippedNos,
  isSkippedNo,
  layoutPlotNumbers,
  listSkippedNos,
  parsePlotNo,
  plotNo,
  plotNumber,
  plotRowNo,
  sectionNumberSep,
  sectionOrient,
} from '../plot-numbering';

/** 取某个物理位置上的号；没有格位返回 undefined */
function noAt(
  result: ReturnType<typeof layoutPlotNumbers>,
  row: number,
  col: number,
): number | undefined {
  return result.cells.find((c) => c.row === row && c.col === col)?.colNo;
}

function rule(overrides: Partial<typeof DEFAULT_PLOT_NUMBER_RULE> = {}) {
  return { ...DEFAULT_PLOT_NUMBER_RULE, skipDigits: [], ...overrides };
}

describe('layoutPlotNumbers', () => {
  it('横向顺排：每排从左到右、每排从 1 号起', () => {
    const r = layoutPlotNumbers(2, 3, rule());
    expect(r.cells).toHaveLength(6);
    expect([noAt(r, 1, 1), noAt(r, 1, 2), noAt(r, 1, 3)]).toEqual([1, 2, 3]);
    expect([noAt(r, 2, 1), noAt(r, 2, 2), noAt(r, 2, 3)]).toEqual([1, 2, 3]);
    expect(r.cells.every((c) => c.row === c.rowNo)).toBe(true);
  });

  it('横向 Z 型：偶数排的号方向相反', () => {
    const r = layoutPlotNumbers(2, 4, rule({ snake: true }));
    expect([noAt(r, 1, 1), noAt(r, 1, 4)]).toEqual([1, 4]);
    // 第 2 排从右往左：最右侧是 1 号
    expect([noAt(r, 2, 1), noAt(r, 2, 4)]).toEqual([4, 1]);
    expect(r.cells).toHaveLength(8);
  });

  it('竖向顺排：排是竖列，号自上而下', () => {
    const r = layoutPlotNumbers(2, 3, rule({ orient: 'v' }));
    // 排 1 = 最左列
    expect([noAt(r, 1, 1), noAt(r, 2, 1)]).toEqual([1, 2]);
    expect([noAt(r, 1, 3), noAt(r, 2, 3)]).toEqual([1, 2]);
    const col3 = r.cells.filter((c) => c.col === 3);
    expect(col3.every((c) => c.rowNo === 3)).toBe(true);
  });

  it('竖向 Z 型：偶数排自下而上', () => {
    const r = layoutPlotNumbers(3, 2, rule({ orient: 'v', snake: true }));
    expect([noAt(r, 1, 1), noAt(r, 3, 1)]).toEqual([1, 3]);
    expect([noAt(r, 1, 2), noAt(r, 3, 2)]).toEqual([3, 1]);
  });

  it('全区连续编号：排与排之间不重置', () => {
    const r = layoutPlotNumbers(2, 3, rule({ continuous: true }));
    expect([
      noAt(r, 1, 1),
      noAt(r, 1, 3),
      noAt(r, 2, 1),
      noAt(r, 2, 3),
    ]).toEqual([1, 3, 4, 6]);
    expect(r.lastNo).toBe(6);
  });

  it('起始角右下：排 1 在最下、第 1 排从右往左', () => {
    const r = layoutPlotNumbers(3, 3, rule({ start: 'br' }));
    expect(r.cells.find((c) => c.rowNo === 1)?.row).toBe(3);
    expect([noAt(r, 3, 1), noAt(r, 3, 3)]).toEqual([3, 1]);
    expect(r.cells.find((c) => c.rowNo === 3)?.row).toBe(1);
  });

  it('起始角左下（竖向）：排 1 在最左、号自下而上', () => {
    const r = layoutPlotNumbers(2, 2, rule({ orient: 'v', start: 'bl' }));
    expect(r.cells.find((c) => c.rowNo === 1)?.col).toBe(1);
    expect([noAt(r, 1, 1), noAt(r, 2, 1)]).toEqual([2, 1]);
  });

  it('调号：跳过含 4 的号，格位数量不变且记录被跳过的号', () => {
    const r = layoutPlotNumbers(1, 6, { ...DEFAULT_PLOT_NUMBER_RULE });
    expect(r.cells.map((c) => c.colNo)).toEqual([1, 2, 3, 5, 6, 7]);
    expect(r.cells[3]?.skippedBefore).toEqual([4]);
    expect(r.skippedCount).toBe(1);
    expect(r.lastNo).toBe(7);
  });

  it('调号：40~49 整段跳过', () => {
    const r = layoutPlotNumbers(1, 3, {
      ...DEFAULT_PLOT_NUMBER_RULE,
      startNo: 39,
    });
    expect(r.cells.map((c) => c.colNo)).toEqual([39, 50, 51]);
    expect(r.cells[1]?.skippedBefore).toEqual([
      40, 41, 42, 43, 44, 45, 46, 47, 48, 49,
    ]);
  });

  it('调号：指定跳过的号 + 连续编号时跨排保留跳号信息', () => {
    const r = layoutPlotNumbers(2, 2, {
      continuous: true,
      orient: 'h',
      skipDigits: [],
      skipNumbers: [3, 7],
      skipRows: false,
      snake: false,
      start: 'tl',
      startNo: 1,
      startRowNo: 1,
    });
    expect(r.cells.map((c) => c.colNo)).toEqual([1, 2, 4, 5]);
    // 3 号在第 1 排末尾之后被跳过，记在第 2 排第 1 格上
    expect(r.cells[2]?.skippedBefore).toEqual([3]);
  });

  it('前编号起始：排号从前编号起始号往后递增', () => {
    const r = layoutPlotNumbers(3, 2, rule({ startRowNo: 5 }));
    expect([...new Set(r.cells.map((c) => c.rowNo))]).toEqual([5, 6, 7]);
    expect(r.lastRowNo).toBe(7);
  });

  it('前编号也跳号：排号同样略过被调的号', () => {
    const r = layoutPlotNumbers(
      3,
      2,
      rule({ skipDigits: [4], skipRows: true, startRowNo: 3 }),
    );
    // 排号 3、5、6：4 被跳过
    expect([...new Set(r.cells.map((c) => c.rowNo))]).toEqual([3, 5, 6]);
    expect(r.lastRowNo).toBe(6);
    // 默认不勾选时排号不受调号影响
    const plain = layoutPlotNumbers(
      3,
      2,
      rule({ skipDigits: [4], startRowNo: 3 }),
    );
    expect([...new Set(plain.cells.map((c) => c.rowNo))]).toEqual([3, 4, 5]);
  });

  it('规模为 0 时至少生成 1 个格位，不会死循环', () => {
    const r = layoutPlotNumbers(0, 0, rule());
    expect(r.cells).toHaveLength(1);
  });
});

describe('isSkippedNo / listSkippedNos / formatSkippedNos', () => {
  it('含 4 的号与指定号都会被跳过', () => {
    const r = { skipDigits: [4], skipNumbers: [13] };
    expect(isSkippedNo(14, r)).toBe(true);
    expect(isSkippedNo(41, r)).toBe(true);
    expect(isSkippedNo(13, r)).toBe(true);
    expect(isSkippedNo(15, r)).toBe(false);
    expect(listSkippedNos(r, 1, 16)).toEqual([4, 13, 14]);
  });

  it('区间文案', () => {
    expect(formatSkippedNos([4, 14, 24])).toBe('4、14、24');
    expect(formatSkippedNos([40, 41, 42, 43])).toBe('40~43');
    expect(formatSkippedNos([4, 5, 40, 41, 42])).toBe('4、5、40~42');
    expect(formatSkippedNos([1, 3, 5, 7, 9], 2)).toBe('1、3…');
  });
});

describe('业务编号回退', () => {
  it('没有编号字段时回退到物理坐标', () => {
    expect(plotRowNo({ row: 3 })).toBe(3);
    expect(plotRowNo({ row: 3, rowNo: 1 })).toBe(1);
    expect(plotNo({ col: 8 })).toBe(8);
    expect(plotNo({ col: 8, colNo: 12 })).toBe(12);
  });

  it('墓区排的方向缺省为横向', () => {
    expect(sectionOrient(undefined)).toBe('h');
    expect(sectionOrient({})).toBe('h');
    expect(sectionOrient({ orient: 'v' })).toBe('v');
  });
});

describe('完整编号：前编号 + 分隔符 + 后编号', () => {
  it('分隔符把前编号和后编号连起来，空串表示不分隔', () => {
    expect(formatPlotNo(1, 2)).toBe('1-2');
    expect(formatPlotNo(1, 2, '.')).toBe('1.2');
    expect(formatPlotNo(1, 2, '')).toBe('12');
  });

  it('墓区分隔符缺省为 -，空串原样保留', () => {
    expect(sectionNumberSep(undefined)).toBe('-');
    expect(sectionNumberSep({})).toBe('-');
    expect(sectionNumberSep({ numberSep: '' })).toBe('');
    expect(sectionNumberSep({ numberSep: '.' })).toBe('.');
  });

  it('格位编号优先用已存的 no，旧数据按排号-号现算', () => {
    expect(plotNumber({ col: 5, no: '1.5', row: 1 })).toBe('1.5');
    expect(plotNumber({ col: 5, row: 1 })).toBe('1-5');
    expect(plotNumber({ col: 5, colNo: 7, row: 1, rowNo: 3 })).toBe('3-7');
  });

  it('解析编号：纯数字当排号，前后编号之间认任意分隔符', () => {
    expect(parsePlotNo('12')).toEqual({ rowNo: 12 });
    expect(parsePlotNo(' 12 - 8 ')).toEqual({ no: 8, rowNo: 12 });
    expect(parsePlotNo('12.8')).toEqual({ no: 8, rowNo: 12 });
    expect(parsePlotNo('A-1')).toBeNull();
    expect(parsePlotNo('')).toBeNull();
  });
});
