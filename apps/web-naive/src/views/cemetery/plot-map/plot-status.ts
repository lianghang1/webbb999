import type { CemeteryPlot } from '#/api/cemetery/types';

/** 格位「建造×流转」组合的展示色与文案（2D/3D/图例共用，全站唯一色源） */
export interface CellColor {
  bg: string;
  border: string;
  /** 碑身填充色（地图瓷片图形用），与 bg 同族的中饱和色 */
  fill: string;
  label: string;
  text: string;
}

export const BUILD_CELL: Record<string, CellColor> = {
  unbuilt: {
    bg: '#f5f5f5',
    border: '#d9d9d9',
    fill: '#adb5bd',
    label: '未建',
    text: '#8c8c8c',
  },
  building: {
    bg: '#fadb14',
    border: '#fadb14',
    fill: '#fcc419',
    label: '在建',
    text: '#613400',
  },
};

export const SALE_CELL: Record<string, CellColor> = {
  idle: {
    bg: '#52c41a',
    border: '#52c41a',
    fill: '#51cf66',
    label: '可售',
    text: '#fff',
  },
  maintenance: {
    bg: '#f5222d',
    border: '#f5222d',
    fill: '#ff6b6b',
    label: '维护中',
    text: '#fff',
  },
  occupied: {
    bg: '#722ed1',
    border: '#722ed1',
    fill: '#9775fa',
    label: '已安葬',
    text: '#fff',
  },
  reserved: {
    bg: '#fa8c16',
    border: '#fa8c16',
    fill: '#ffa94d',
    label: '已预订',
    text: '#fff',
  },
  sold: {
    bg: '#1677ff',
    border: '#1677ff',
    fill: '#4dabf7',
    label: '已售未安葬',
    text: '#fff',
  },
};

export const LEGEND_KEYS = [
  'unbuilt',
  'building',
  'idle',
  'reserved',
  'sold',
  'occupied',
  'maintenance',
] as const;

/** 建造×流转 组合出的展示键 */
export function cellKey(plot: CemeteryPlot): string {
  if (plot.buildStatus === 'unbuilt') {
    return 'unbuilt';
  }
  if (plot.buildStatus === 'building') {
    return 'building';
  }
  return plot.saleStatus === 'none' ? 'idle' : plot.saleStatus;
}

export function cellColor(plot: CemeteryPlot): CellColor {
  const key = cellKey(plot);
  return (
    BUILD_CELL[key] ??
    SALE_CELL[key] ?? {
      bg: '#f5f5f5',
      border: '#d9d9d9',
      fill: '#adb5bd',
      label: key,
      text: '#8c8c8c',
    }
  );
}

const STATUS_TAG_TYPE: Record<
  string,
  'default' | 'error' | 'info' | 'success' | 'warning'
> = {
  building: 'warning',
  idle: 'success',
  maintenance: 'error',
  occupied: 'error',
  reserved: 'warning',
  sold: 'info',
  unbuilt: 'default',
};

export function statusTagType(plot: CemeteryPlot) {
  return STATUS_TAG_TYPE[cellKey(plot)] ?? 'default';
}

export function statusLabelOf(plot: CemeteryPlot): string {
  return cellColor(plot).label;
}

// ---------------------------------------------------------------- 价格展示

/** 价格 → 万元缩写：56800 → 5.68万；9800 → ¥9800 */
export function priceWan(price?: number): null | string {
  if (price === undefined || price === null) {
    return null;
  }
  if (price >= 100_000_000) {
    return `${(price / 100_000_000).toFixed(2).replace(/\.?0+$/, '')}亿`;
  }
  if (price >= 10_000) {
    const wan = price / 10_000;
    const text =
      wan >= 100
        ? Math.round(wan).toString()
        : wan.toFixed(2).replace(/\.?0+$/, '');
    return `${text}万`;
  }
  return `¥${price}`;
}

export type PriceTier = 'high' | 'low' | 'mid';

/** 价格档位（角标用）：金 ≥8万 / 银 4~8万 / 铜 <4万 */
export const PRICE_TIER: Record<PriceTier, { color: string; label: string }> = {
  high: { color: '#ffd54a', label: '金档 ≥8万' },
  low: { color: '#e8a15d', label: '铜档 <4万' },
  mid: { color: '#c9d3de', label: '银档 4~8万' },
};

export function priceTier(price?: number): null | PriceTier {
  if (price === undefined || price === null) {
    return null;
  }
  if (price >= 80_000) {
    return 'high';
  }
  if (price >= 40_000) {
    return 'mid';
  }
  return 'low';
}

// ---------------------------------------------------------------- 轻动作映射

/** 格位在当前状态下的一步主操作（hover 卡 / 迷你动作条用） */
export function mainActionOf(
  plot: CemeteryPlot,
): null | { key: string; label: string } {
  if (plot.buildStatus !== 'built') {
    return null;
  }
  switch (plot.saleStatus) {
    case 'idle': {
      return { key: 'create-sale', label: '登记预订' };
    }
    case 'reserved': {
      return { key: 'sign', label: '去签约' };
    }
    case 'sold': {
      return { key: 'bury', label: '登记安葬' };
    }
    case 'occupied': {
      return { key: 'repair', label: '报修售后' };
    }
    case 'maintenance': {
      return { key: 'release', label: '解除维护' };
    }
    default: {
      return null;
    }
  }
}

// ---------------------------------------------------------------- 朝向 / 穴数分组

/** 朝向分组（供筛选与推荐）：按 rotation 度数归入东南西北 */
export function orientationOf(
  rotation?: number,
): '东' | '北' | '南' | '西' | null {
  if (rotation === undefined || rotation === null) {
    return null;
  }
  const deg = ((rotation % 360) + 360) % 360;
  if (deg >= 315 || deg < 45) return '北';
  if (deg >= 45 && deg < 135) return '东';
  if (deg >= 135 && deg < 225) return '南';
  return '西';
}

/** 穴数分组：1 = 单穴，2 = 双穴，其余 = 多穴 */
export function cryptGroupOf(cryptCount = 1): '单穴' | '双穴' | '多穴' {
  if (cryptCount === 1) return '单穴';
  if (cryptCount === 2) return '双穴';
  return '多穴';
}
