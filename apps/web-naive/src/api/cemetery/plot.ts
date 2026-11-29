import type { CemeteryParkStats, CemeteryPlot, PlotBuildStatus } from './types';

import { requestClient } from '#/api/request';

export interface PlotListParams {
  buildStatus?: PlotBuildStatus;
  parkId?: string;
  saleStatus?: string;
  sectionId?: string;
}

export async function getPlotListApi(params: PlotListParams) {
  return requestClient.get<CemeteryPlot[]>('/mock/cemetery/plots/list', {
    params,
  });
}

export async function getPlotDetailApi(id: string) {
  return requestClient.get<CemeteryPlot>(`/mock/cemetery/plots/${id}`);
}

/** 建造状态切换：未建 → 在建 → 已建成 */
export async function updatePlotBuildStatusApi(
  id: string,
  buildStatus: PlotBuildStatus,
) {
  return requestClient.post<CemeteryPlot>(
    `/mock/cemetery/plots/${id}/build-status`,
    { buildStatus },
  );
}

export async function getParkStatsApi(parkId: string) {
  return requestClient.get<CemeteryParkStats>('/mock/cemetery/stats', {
    params: { parkId },
  });
}

/** 解除维护（维护中 → 可售） */
export async function releasePlotMaintenanceApi(id: string) {
  return requestClient.post<CemeteryPlot>(
    `/mock/cemetery/plots/${id}/sale-status`,
    {
      saleStatus: 'idle',
    },
  );
}
