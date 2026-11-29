import { eventHandler, getRouterParam, readBody } from 'h3';
import { findPlotById, updatePlotSaleStatus } from '~/utils/cemetery-store';
import { verifyAccessToken } from '~/utils/jwt-utils';
import {
  unAuthorizedResponse,
  useResponseError,
  useResponseSuccess,
} from '~/utils/response';

/** 调整格位流转状态（当前仅用于：维护中 → 解除维护回可售） */
export default eventHandler(async (event) => {
  const userinfo = verifyAccessToken(event);
  if (!userinfo) return unAuthorizedResponse(event);
  const id = getRouterParam(event, 'id');
  if (!id) {
    return useResponseError('参数缺失');
  }
  const body = await readBody(event).catch(() => undefined);
  const saleStatus = body?.saleStatus;
  if (saleStatus !== 'idle') {
    return useResponseError('仅支持将维护中格位解除维护（回到可售）');
  }
  const plot = findPlotById(id);
  if (!plot) {
    return useResponseError('格位不存在');
  }
  if (plot.saleStatus !== 'maintenance') {
    return useResponseError('该格位不在维护中状态');
  }
  const updated = updatePlotSaleStatus(id, 'idle');
  return useResponseSuccess(updated);
});
