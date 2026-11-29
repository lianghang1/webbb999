import type { CemeteryPlot } from '#/api/cemetery/types';

import { reactive } from 'vue';

export interface DrawerActions {
  onBury: (plot: CemeteryPlot) => void;
  onCreateSale: (plot: CemeteryPlot) => void;
  onPay: (sale: { id: string; orderNo: string; paidAmount: number }) => void;
  onRelease: (plot: CemeteryPlot) => Promise<void> | void;
  onRepair: (plot: CemeteryPlot) => void;
  onSign: (sale: { id: string; orderNo: string; plotCode?: string }) => void;
}

export interface PlotDrawerData {
  onSuccess?: () => Promise<void> | void;
  plot: CemeteryPlot;
  plotTypeName?: string;
  /** 按状态直发的业务动作（由父级打开对应业务弹窗） */
  actions?: DrawerActions;
}

/**
 * 档案抽屉共享状态：地图页写入、抽屉组件响应式消费。
 * 抽屉为非阻断模式（无遮罩），打开时点击其他格位可直接切换查看对象。
 */
export const plotDrawerState = reactive<{ data: null | PlotDrawerData }>({
  data: null,
});
