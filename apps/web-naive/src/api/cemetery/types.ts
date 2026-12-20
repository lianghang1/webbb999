export type PlotBuildStatus = 'building' | 'built' | 'unbuilt';

export type PlotSaleStatus =
  | 'idle'
  | 'maintenance'
  | 'none'
  | 'occupied'
  | 'reserved'
  | 'sold';

export type PlotTypeCategory =
  | 'art'
  | 'flower'
  | 'lawn'
  | 'niche'
  | 'tomb'
  | 'tree'
  | 'wall';

export interface CemeteryPark {
  address: string;
  code: string;
  contact: string;
  createTime: string;
  id: string;
  name: string;
  phone: string;
  remark?: string;
  status: 0 | 1;
}

export interface CemeterySection {
  code: string;
  createTime: string;
  id: string;
  name: string;
  /** 排的方向：h 横向排（排沿水平方向延伸，默认）/ v 竖向排 */
  orient?: PlotOrient;
  /** 编号分隔符：前编号与后编号之间，'' = 不分隔；缺省 '-' */
  numberSep?: string;
  parentId: null | string;
  parkId: string;
  remark?: string;
  sort: number;
}

export interface CemeteryPlotType {
  category: PlotTypeCategory;
  createTime: string;
  id: string;
  name: string;
  remark?: string;
}

export interface CemeteryPlot {
  area?: number;
  buildStatus: PlotBuildStatus;
  code: string;
  /** 物理列（自左向右，从 1 起） */
  col: number;
  /** 后编号：第几位；缺省回退到物理列 */
  colNo?: number;
  createTime: string;
  cryptCount: number;
  id: string;
  /** 完整编号 = 前编号（排号）+ 分隔符 + 后编号（号），如 1-1；旧数据缺省时现算 */
  no?: string;
  parkId: string;
  price?: number;
  /** 物理行（自上而下，从 1 起） */
  row: number;
  /** 前编号：第几排；缺省回退到物理行 */
  rowNo?: number;
  /** 不规则布局坐标：相对墓区中心的局部 X（米），有值时按坐标渲染 */
  posX?: number;
  /** 不规则布局坐标：相对墓区中心的局部 Y（米） */
  posY?: number;
  /** 朝向角度（度），0 = 朝正方向 */
  rotation?: number;
  saleStatus: PlotSaleStatus;
  sectionId: string;
  typeId: string;
}

export interface CemeteryCamera {
  createTime: string;
  feature: string;
  id: string;
  name: string;
  /** null = 园区公共区域 */
  sectionId: null | string;
  offsetX: number;
  offsetZ: number;
  parkId: string;
  status: 'offline' | 'online';
}

export interface CemeteryParkStats {
  building: number;
  built: number;
  idle: number;
  maintenance: number;
  occupied: number;
  parkId: string;
  reserved: number;
  sold: number;
  totalSlots: number;
  unbuilt: number;
}

/** 排的方向：h 横向排 / v 竖向排 */
export type PlotOrient = 'h' | 'v';

/** 编号起始角（第 1 排第 1 号所在的角）：bl 左下 / br 右下 / tl 左上 / tr 右上 */
export type PlotNumberStart = 'bl' | 'br' | 'tl' | 'tr';

/** 格位编号规则（排列方式 + 编号 + 调号） */
export interface PlotNumberRule {
  /** 全区连续编号；false = 每排的后编号从起始号重新编 */
  continuous: boolean;
  orient: PlotOrient;
  /** 跳过含指定数字的号，如 [4] → 4、14、24、34、40~49… */
  skipDigits: number[];
  /** 额外跳过的指定号 */
  skipNumbers: number[];
  /** 调号规则是否也作用于前编号（排号） */
  skipRows: boolean;
  /** Z 型（蛇形）：相邻两排的编号方向相反 */
  snake: boolean;
  start: PlotNumberStart;
  /** 后编号（号）起始 */
  startNo: number;
  /** 前编号（排号）起始 */
  startRowNo: number;
}

/** 编号结果中的一个格位：物理坐标 + 业务编号 */
export interface NumberedPlotCell {
  col: number;
  /** 后编号（号） */
  colNo: number;
  row: number;
  /** 前编号（排号） */
  rowNo: number;
  /** 本格之前（同排内）被跳过的号 */
  skippedBefore: number[];
}

export interface PlotNumberingResult {
  /** 顺序即编号顺序 */
  cells: NumberedPlotCell[];
  /** 每排位数 */
  groupLen: number;
  /** 排数 */
  groupCount: number;
  /** 最大后编号 */
  lastNo: number;
  /** 最后一个前编号 */
  lastRowNo: number;
  /** 被跳过的后编号总数 */
  skippedCount: number;
}

export interface GeneratePlotsParams {
  area?: number;
  cells: NumberedPlotCell[];
  cols: number;
  cryptCount?: number;
  orient?: PlotOrient;
  /** 编号分隔符，写入墓区 */
  numberSep?: string;
  parkId: string;
  price?: number;
  rows: number;
  typeId: string;
}
