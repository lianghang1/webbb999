import type { CemeteryPlotType, PlotTypeCategory } from './types';

import { requestClient } from '#/api/request';

export namespace PlotTypeApi {
  export interface AddParams {
    category: PlotTypeCategory;
    name: string;
    remark?: string;
  }

  export type UpdateParams = Partial<AddParams>;
}

export async function getPlotTypeListApi() {
  return requestClient.get<CemeteryPlotType[]>(
    '/mock/cemetery/plot-types/list',
  );
}

export async function createPlotTypeApi(data: PlotTypeApi.AddParams) {
  return requestClient.post<CemeteryPlotType>(
    '/mock/cemetery/plot-types',
    data,
  );
}

export async function updatePlotTypeApi(
  id: string,
  data: PlotTypeApi.UpdateParams,
) {
  return requestClient.put<CemeteryPlotType>(
    `/mock/cemetery/plot-types/${id}`,
    data,
  );
}

export async function deletePlotTypeApi(id: string) {
  return requestClient.delete(`/mock/cemetery/plot-types/${id}`);
}
